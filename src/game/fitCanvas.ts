/**
 * Prefer integer CSS scale; when that wastes too much viewport, fall back to
 * smooth scale (slightly soft, never mixed pixel sizes).
 *
 * fix-play-5: NEVER sync Phaser scale.displaySize / refresh() here.
 * That broke cutscene taps, hold-jump, and minigame pads on real Android Chrome.
 * CSS letterbox alone is enough; tutorial hit-tests use live getBoundingClientRect.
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
  game: { canvas: HTMLCanvasElement },
  GW: number,
  GH: number,
): () => void {
  // CSS-only fit — do not touch Phaser ScaleManager.
  const run = () => fitCanvas(game.canvas, GW, GH)
  run()
  window.addEventListener('resize', run)
  window.addEventListener('orientationchange', () => setTimeout(run, 200))
  window.visualViewport?.addEventListener('resize', run)
  return run
}

type SceneLike = {
  game: { canvas: HTMLCanvasElement }
}

/**
 * Map a DOM / Phaser pointer into GAME_W×GAME_H space using the live CSS
 * letterbox rect. Prefer TouchEvent / PointerEvent client coords; fall back to
 * Phaser ptr.x/y ÷ canvas buffer size.
 *
 * Does not read or mutate Phaser scale.displaySize.
 */
export function pointerToGame(
  scene: SceneLike,
  ptr: { x: number; y: number; event?: Event | null },
  gameW: number,
  gameH: number,
): { x: number; y: number } {
  const canvas = scene.game.canvas
  const rect = canvas.getBoundingClientRect()
  const ev = ptr.event as MouseEvent | TouchEvent | PointerEvent | undefined

  if (ev && 'changedTouches' in ev && ev.changedTouches && ev.changedTouches.length > 0) {
    const t = ev.changedTouches[0]!
    return {
      x: ((t.clientX - rect.left) / Math.max(1, rect.width)) * gameW,
      y: ((t.clientY - rect.top) / Math.max(1, rect.height)) * gameH,
    }
  }

  if (ev && 'clientX' in ev && typeof ev.clientX === 'number' && Number.isFinite(ev.clientX)) {
    return {
      x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * gameW,
      y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * gameH,
    }
  }

  // Phaser-only: ptr is in canvas buffer pixels (CANVAS_W×CANVAS_H under HD).
  const bw = Math.max(1, canvas.width || gameW)
  const bh = Math.max(1, canvas.height || gameH)
  return {
    x: (ptr.x / bw) * gameW,
    y: (ptr.y / bh) * gameH,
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

/** Tutorial-only input freeze (party→howto handoff). Does not touch Phaser input. */
let inputCoolUntil = 0

export function freezeGamePointer(ms = 250): void {
  inputCoolUntil = Math.max(inputCoolUntil, performance.now() + ms)
}

export function gamePointerFrozen(): boolean {
  return performance.now() < inputCoolUntil
}

/**
 * Tutorial-scoped pointer binding.
 *
 * - DOM `pointerdown` + `touchstart` only (no Phaser `input.on`) so combat pads /
 *   cutscene / flag pads keep their own Phaser hit areas untouched.
 * - Misses do nothing (no preventDefault) — other scenes keep working.
 * - Hits: preventDefault once, shared handled flag, immediate unbind (one-shot page).
 * - Never stopImmediatePropagation / never mutate Phaser ScaleManager.
 *
 * `onGame` must return true when a tutorial button consumed the gesture.
 */
export function bindGamePointer(
  scene: SceneLike,
  gameW: number,
  gameH: number,
  onGame: (gx: number, gy: number, ev?: Event | null) => boolean,
): () => void {
  const canvas = scene.game.canvas
  let live = true
  let gestureHandled = false

  const unbind = () => {
    if (!live) return
    live = false
    canvas.removeEventListener('pointerdown', onDom)
    canvas.removeEventListener('touchstart', onDom)
  }

  const handle = (ev: Event | null | undefined, gx: number, gy: number) => {
    if (!live || gestureHandled || gamePointerFrozen()) return
    const consumed = onGame(gx, gy, ev ?? null)
    if (!consumed) return
    gestureHandled = true
    try {
      ev?.preventDefault?.()
    } catch {
      /* */
    }
    unbind()
    freezeGamePointer(250)
  }

  const onDom = (ev: Event) => {
    const { x, y } = pointerToGame(scene, { x: 0, y: 0, event: ev }, gameW, gameH)
    handle(ev, x, y)
  }

  // Bubble phase — do not capture/stop other listeners.
  canvas.addEventListener('pointerdown', onDom)
  canvas.addEventListener('touchstart', onDom, { passive: false })

  return unbind
}
