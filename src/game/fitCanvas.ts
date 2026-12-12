/**
 * Prefer integer CSS scale; when that wastes too much viewport, fall back to
 * smooth scale (slightly soft, never mixed pixel sizes).
 */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  GW: number,
  GH: number,
): { scale: number; useInt: boolean; w: number; h: number } {
  const vw = window.visualViewport?.width ?? window.innerWidth
  const vh = window.visualViewport?.height ?? window.innerHeight
  const s = Math.min(vw / GW, vh / GH)
  const i = Math.floor(s)
  const useInt = i >= 1 && i / s >= 0.8
  const scale = useInt ? i : s
  const w = Math.round(GW * scale)
  const h = Math.round(GH * scale)
  Object.assign(canvas.style, {
    position: 'absolute',
    width: `${w}px`,
    height: `${h}px`,
    left: `${Math.round((vw - w) / 2)}px`,
    top: `${Math.round((vh - h) / 2)}px`,
    imageRendering: useInt ? 'pixelated' : 'auto',
  })
  document.body.dataset.scaleZoom = String(scale)
  document.body.dataset.scaleFractional = useInt ? '0' : '1'
  ;(
    window as unknown as {
      __SAKE_SCALE__: { zoom: number; fractional: boolean; cssW: number; cssH: number }
    }
  ).__SAKE_SCALE__ = { zoom: scale, fractional: !useInt, cssW: w, cssH: h }
  return { scale, useInt, w, h }
}

export function installFit(
  game: {
    canvas: HTMLCanvasElement
    scale?: { displaySize?: { setSize?: (w: number, h: number) => void }; refresh?: () => void }
  },
  GW: number,
  GH: number,
): () => void {
  const run = () => {
    const { w, h } = fitCanvas(game.canvas, GW, GH)
    // Keep Phaser displaySize in sync with CSS letterbox (Scale.NONE).
    try {
      game.scale?.displaySize?.setSize?.(w, h)
      game.scale?.refresh?.()
    } catch {
      /* older Phaser */
    }
  }
  run()
  window.addEventListener('resize', run)
  window.addEventListener('orientationchange', () => setTimeout(run, 200))
  window.visualViewport?.addEventListener('resize', run)
  return run
}

type ScaleLike = {
  width?: number
  height?: number
  gameSize?: { width?: number; height?: number }
  displaySize?: { width?: number; height?: number }
}

type SceneLike = {
  game: { canvas: HTMLCanvasElement; scale?: ScaleLike }
  scale?: ScaleLike
}

/**
 * ## 最終點計（fix-play-4 / party／圖解／gacha 共用）
 *
 * 每次呼叫即時讀：
 *   1. `canvas.getBoundingClientRect()`（CSS 顯示框，含 letterbox）
 *   2. `scene.scale ?? game.scale`（gameSize／displaySize；唔用 cache／DPR 假設）
 *
 * 優先次序：
 *   A. `touchstart`／TouchEvent → `changedTouches[0].clientX/Y`
 *   B. `pointerdown`／MouseEvent／PointerEvent → `clientX/Y`
 *   C. 無 DOM event（純 Phaser ptr）→ `ptr.x/y ÷ live gameSize × gameW/H`
 *
 * 公式（A/B）：
 *   gx = (clientX - rect.left) / rect.width  * gameW
 *   gy = (clientY - rect.top)  / rect.height * gameH
 *
 * 公式（C）：
 *   gx = ptr.x / gameSize.width  * gameW
 *   gy = ptr.y / gameSize.height * gameH
 *   （Scale.NONE + HD：gameSize 通常係 CANVAS 1280×720，gameW/H 係 640×360）
 *
 * 唔依賴 devicePixelRatio、唔讀 body dataset／__SAKE_SCALE__ cache。
 */
export function pointerToGame(
  scene: SceneLike,
  ptr: { x: number; y: number; event?: Event | null },
  gameW: number,
  gameH: number,
): { x: number; y: number } {
  const canvas = scene.game.canvas
  const rect = canvas.getBoundingClientRect()
  const scale = scene.scale ?? scene.game.scale
  const ev = ptr.event as MouseEvent | TouchEvent | PointerEvent | undefined

  // A) touchstart / TouchEvent — changedTouches[0]
  if (ev && 'changedTouches' in ev && ev.changedTouches && ev.changedTouches.length > 0) {
    const t = ev.changedTouches[0]!
    return {
      x: ((t.clientX - rect.left) / Math.max(1, rect.width)) * gameW,
      y: ((t.clientY - rect.top) / Math.max(1, rect.height)) * gameH,
    }
  }

  // B) pointerdown / mouse / pointer — clientX/Y
  if (ev && 'clientX' in ev && typeof ev.clientX === 'number' && Number.isFinite(ev.clientX)) {
    return {
      x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * gameW,
      y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * gameH,
    }
  }

  // C) Phaser ptr only — live gameSize (not cached displaySize, not canvas buffer alone)
  const gw = Math.max(
    1,
    scale?.gameSize?.width ?? scale?.width ?? canvas.width ?? gameW,
  )
  const gh = Math.max(
    1,
    scale?.gameSize?.height ?? scale?.height ?? canvas.height ?? gameH,
  )
  return {
    x: (ptr.x / gw) * gameW,
    y: (ptr.y / gh) * gameH,
  }
}

/** Axis-aligned hit in game space (center + half extents). */
export function hitTestGame(
  gx: number,
  gy: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
): boolean {
  return Math.abs(gx - cx) <= halfW && Math.abs(gy - cy) <= halfH
}

/** Global input freeze after a tutorial button fires (party→howto handoff). */
let inputCoolUntil = 0

export function freezeGamePointer(ms = 250): void {
  inputCoolUntil = Math.max(inputCoolUntil, performance.now() + ms)
}

export function gamePointerFrozen(): boolean {
  return performance.now() < inputCoolUntil
}

/**
 * Bind DOM `touchstart` + `pointerdown` and Phaser `pointerdown`, all via
 * `pointerToGame`. One physical gesture → at most one `onGame` that returns true:
 * shared `gestureHandled` flag + immediate unbind + preventDefault so the same
 * tap cannot also hit the next page's 略過.
 *
 * `onGame` must return true when a button was hit (consumed).
 */
export function bindGamePointer(
  scene: SceneLike & {
    input: {
      on: (ev: string, fn: (ptr: Phaser.Input.Pointer) => void) => void
      off: (ev: string, fn: (ptr: Phaser.Input.Pointer) => void) => void
    }
  },
  gameW: number,
  gameH: number,
  onGame: (gx: number, gy: number, ev?: Event | null) => boolean,
): () => void {
  const canvas = scene.game.canvas
  let live = true
  let gestureHandled = false

  const finishGesture = () => {
    gestureHandled = false
  }

  const unbind = () => {
    if (!live) return
    live = false
    canvas.removeEventListener('pointerdown', onDom)
    canvas.removeEventListener('touchstart', onDom)
    canvas.removeEventListener('pointerup', finishGesture)
    canvas.removeEventListener('touchend', finishGesture)
    canvas.removeEventListener('touchcancel', finishGesture)
    scene.input.off('pointerdown', onPtr)
  }

  const handle = (ev: Event | null | undefined, gx: number, gy: number) => {
    if (!live || gestureHandled || gamePointerFrozen()) return
    const consumed = onGame(gx, gy, ev ?? null)
    if (!consumed) return
    gestureHandled = true
    try {
      ev?.preventDefault?.()
      ev?.stopPropagation?.()
      ;(ev as Event & { stopImmediatePropagation?: () => void })?.stopImmediatePropagation?.()
    } catch {
      /* */
    }
    // Drop all further listeners for this card immediately (one-shot page).
    unbind()
    freezeGamePointer(250)
  }

  const onDom = (ev: Event) => {
    const { x, y } = pointerToGame(scene, { x: 0, y: 0, event: ev }, gameW, gameH)
    handle(ev, x, y)
  }
  const onPtr = (ptr: Phaser.Input.Pointer) => {
    // Prefer DOM path when the native event already ran this gesture.
    if (gestureHandled || !live || gamePointerFrozen()) return
    const { x, y } = pointerToGame(scene, ptr, gameW, gameH)
    handle((ptr.event as Event | null) ?? null, x, y)
  }

  canvas.addEventListener('pointerdown', onDom)
  canvas.addEventListener('touchstart', onDom, { passive: false })
  canvas.addEventListener('pointerup', finishGesture)
  canvas.addEventListener('touchend', finishGesture)
  canvas.addEventListener('touchcancel', finishGesture)
  scene.input.on('pointerdown', onPtr)
  return unbind
}
