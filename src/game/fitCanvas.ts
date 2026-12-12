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
    // fix-play-4: Scale.NONE + CSS letterbox left Phaser reading CSS px as buffer px,
    // so phone taps missed scrollFactor-0 UI (party tutorial ▶開始). Keep displaySize in sync.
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

/**
 * Shared HD/CSS → game-space pointer map (fix-play-4 party／圖解／gacha).
 * Prefer DOM client coords (Scale.NONE + CSS letterbox). Fallback: Phaser ptr
 * is in the HD canvas buffer (CANVAS_W×CANVAS_H), not GAME_W×GAME_H.
 */
export function pointerToGame(
  scene: { game: { canvas: HTMLCanvasElement } },
  ptr: { x: number; y: number; event?: Event | null },
  gameW: number,
  gameH: number,
): { x: number; y: number } {
  const canvas = scene.game.canvas
  const rect = canvas.getBoundingClientRect()
  const ev = ptr.event as MouseEvent | TouchEvent | undefined
  if (ev && 'clientX' in ev && typeof ev.clientX === 'number') {
    return {
      x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * gameW,
      y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * gameH,
    }
  }
  if (ev && 'changedTouches' in ev && ev.changedTouches?.[0]) {
    const t = ev.changedTouches[0]!
    return {
      x: ((t.clientX - rect.left) / Math.max(1, rect.width)) * gameW,
      y: ((t.clientY - rect.top) / Math.max(1, rect.height)) * gameH,
    }
  }
  // No DOM event (synthetic / some touch paths): ptr is buffer-space (e.g. 1280×720).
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
