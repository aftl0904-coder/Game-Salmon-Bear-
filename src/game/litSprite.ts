/**
 * loading-light-1: Canvas-2D lighting bake for loading poster sprites.
 * Works on Canvas and WebGL renderers (no WebGL filters).
 */
import type Phaser from 'phaser'

/**
 * Bake a lit variant of `srcKey` → `${srcKey}-lit` (reuse if already present).
 * Light from top-left, soft shade bottom-right; pixel-art (no smoothing).
 */
export function makeLitTexture(
  scene: Phaser.Scene,
  srcKey: string,
  frame?: string | number,
): string {
  const outKey = frame === undefined || frame === null ? `${srcKey}-lit` : `${srcKey}-${String(frame)}-lit`
  if (scene.textures.exists(outKey)) return outKey
  if (!scene.textures.exists(srcKey)) return srcKey

  const tex = scene.textures.get(srcKey)
  const fr = frame === undefined || frame === null ? tex.get() : tex.get(frame)
  const srcImg = fr.source?.image as HTMLImageElement | HTMLCanvasElement | undefined
  if (!srcImg) return srcKey

  const w = Math.max(1, fr.cutWidth | 0 || fr.width | 0)
  const h = Math.max(1, fr.cutHeight | 0 || fr.height | 0)
  const sx = fr.cutX | 0
  const sy = fr.cutY | 0

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false

  // a) Original
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(srcImg as CanvasImageSource, sx, sy, w, h, 0, 0, w, h)

  // Snapshot pre-lit pixels for ≤10% mid-luminance clamp.
  const pre = ctx.getImageData(0, 0, w, h)

  // b) Top-left → bottom-right light wash (source-atop keeps silhouette)
  ctx.globalCompositeOperation = 'source-atop'
  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, 'rgba(255,240,200,0.22)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0)')
  grad.addColorStop(1, 'rgba(40,20,60,0.28)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // c) Top-left rim highlight (1px bevel via destination-out)
  const rim = document.createElement('canvas')
  rim.width = w
  rim.height = h
  const rctx = rim.getContext('2d')!
  rctx.imageSmoothingEnabled = false
  rctx.clearRect(0, 0, w, h)
  rctx.drawImage(srcImg as CanvasImageSource, sx, sy, w, h, 0, 0, w, h)
  rctx.globalCompositeOperation = 'destination-out'
  rctx.drawImage(srcImg as CanvasImageSource, sx, sy, w, h, 1, 1, w, h)
  // Colorize remaining rim
  rctx.globalCompositeOperation = 'source-in'
  rctx.fillStyle = 'rgba(255,250,220,0.35)'
  rctx.fillRect(0, 0, w, h)

  ctx.globalCompositeOperation = 'source-atop'
  ctx.drawImage(rim, 0, 0)

  // Keep centre luminance within ≤10% of the original (ticket A.4).
  // Use 0.098 so float noise still reports ≤0.10 in QA.
  clampCentreLuminance(ctx, pre, w, h, 0.098)

  ctx.globalCompositeOperation = 'source-over'
  scene.textures.addCanvas(outKey, canvas)
  return outKey
}

/** If mid-region mean luma drifted > maxPct, lerp RGB back toward pre-lit. */
function clampCentreLuminance(
  ctx: CanvasRenderingContext2D,
  pre: ImageData,
  w: number,
  h: number,
  maxPct: number,
) {
  const post = ctx.getImageData(0, 0, w, h)
  const x0 = Math.floor(w * 0.35)
  const y0 = Math.floor(h * 0.35)
  const x1 = Math.ceil(w * 0.65)
  const y1 = Math.ceil(h * 0.65)
  let sum0 = 0
  let sum1 = 0
  let n = 0
  const luma = (d: Uint8ClampedArray, i: number) =>
    0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4
      if (pre.data[i + 3]! < 16) continue
      sum0 += luma(pre.data, i)
      sum1 += luma(post.data, i)
      n++
    }
  }
  if (!n || sum0 < 1) return
  const pct = Math.abs(sum1 - sum0) / sum0
  if (pct <= maxPct) {
    ctx.putImageData(post, 0, 0)
    return
  }
  // Scale the whole-sprite delta so centre lands at maxPct (preserve light direction).
  const target = sum0 * (sum1 >= sum0 ? 1 + maxPct : 1 - maxPct)
  const t = (target - sum0) / (sum1 - sum0)
  const out = ctx.createImageData(w, h)
  for (let i = 0; i < post.data.length; i += 4) {
    const a = pre.data[i + 3]!
    out.data[i + 3] = post.data[i + 3]!
    if (a < 16) {
      out.data[i] = post.data[i]!
      out.data[i + 1] = post.data[i + 1]!
      out.data[i + 2] = post.data[i + 2]!
      continue
    }
    out.data[i] = Math.round(pre.data[i]! + (post.data[i]! - pre.data[i]!) * t)
    out.data[i + 1] = Math.round(pre.data[i + 1]! + (post.data[i + 1]! - pre.data[i + 1]!) * t)
    out.data[i + 2] = Math.round(pre.data[i + 2]! + (post.data[i + 2]! - pre.data[i + 2]!) * t)
  }
  ctx.putImageData(out, 0, 0)
}

/** Mean luminance (0–255) of opaque centre region — for ≤10% mid-brightness check. */
export function textureCentreLuminance(scene: Phaser.Scene, key: string): number | null {
  if (!scene.textures.exists(key)) return null
  const fr = scene.textures.get(key).get()
  const img = fr.source?.image as HTMLImageElement | HTMLCanvasElement | undefined
  if (!img) return null
  const w = Math.max(1, fr.cutWidth | 0 || fr.width | 0)
  const h = Math.max(1, fr.cutHeight | 0 || fr.height | 0)
  const sx = fr.cutX | 0
  const sy = fr.cutY | 0
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img as CanvasImageSource, sx, sy, w, h, 0, 0, w, h)
  const x0 = Math.floor(w * 0.35)
  const y0 = Math.floor(h * 0.35)
  const x1 = Math.ceil(w * 0.65)
  const y1 = Math.ceil(h * 0.65)
  const data = ctx.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data
  let sum = 0
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 16) continue
    // Rec. 601 luma
    sum += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!
    n++
  }
  return n ? sum / n : null
}
