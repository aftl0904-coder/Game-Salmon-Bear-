import type Phaser from 'phaser'
import { FRIENDS, type FriendId } from './friends'

/**
 * loading-layout-1 — transitional loading poster:
 * friends-hd cheer/wave badges (60px) on left/right grids;
 * clear centre for honey jar + progress; cast bottom row unchanged.
 */

export type LoadingHeadSpec = {
  id: string
  name: string
  /** BootScene texture key */
  src: string
  /** public URL */
  url: string
  size: number
  /** Crop mode for bake */
  crop: 'portrait-cell' | 'top' | 'full' | 'friend-hd'
  /** friends-hd pose index: 1=cheer(開心), 2=wave(揮手) */
  poseFrame?: 1 | 2
}

/** Prefer 開心 (cheer); wave when clearly more frontal (gnome). */
const FRIEND_POSE: Record<FriendId, 1 | 2> = {
  huihui: 1,
  guard: 1,
  denim: 1,
  brownie: 1,
  snowcat: 1,
  shiba: 1,
  ginger: 1,
  fleecy: 1,
  gnome: 2,
  tigercub: 1,
  kuro: 1,
}

/** Frame size per friends-hd sheet (matches *.json). */
const FRIEND_SHEET: Record<FriendId, { fw: number; fh: number; cols: number }> = {
  brownie: { fw: 448, fh: 448, cols: 4 },
  denim: { fw: 320, fh: 448, cols: 4 },
  fleecy: { fw: 304, fh: 368, cols: 4 },
  ginger: { fw: 336, fh: 368, cols: 4 },
  gnome: { fw: 416, fh: 448, cols: 4 },
  guard: { fw: 320, fh: 512, cols: 4 },
  huihui: { fw: 360, fh: 384, cols: 4 },
  kuro: { fw: 416, fh: 560, cols: 4 },
  shiba: { fw: 344, fh: 368, cols: 4 },
  snowcat: { fw: 448, fh: 440, cols: 4 },
  tigercub: { fw: 360, fh: 384, cols: 4 },
}

/** Friend badge diameter @640×360 (loading-layout-1 rework). */
export const FRIEND_BADGE_D = 60

/** Max vertical bob for friend badges (≤3px; keep gap ≥ diameter when bobbing). */
export const FRIEND_BOB_AMP = 2.5

/** Centre clear zone — jar + progress only (logic 640×360). */
export const LOADING_CLEAR = { x0: 220, x1: 420, y0: 70, y1: 215 } as const

/** Cast heads — equal size, chin clear of bottom edge. */
export const CAST_HEAD_SIZE = 96

/** 倫／琪／噗 — same size; layout puts 噗噗 centre. */
export const LOADING_CAST: ReadonlyArray<LoadingHeadSpec> = [
  {
    id: 'lunbo',
    name: '倫寶',
    src: 'load-port-lunbo',
    url: '/art/portraits/lunbo.png',
    size: CAST_HEAD_SIZE,
    crop: 'portrait-cell',
  },
  {
    id: 'kibobo',
    name: '琪寶寶',
    src: 'load-port-kibobo',
    url: '/art/portraits/kibobo.png',
    size: CAST_HEAD_SIZE,
    crop: 'portrait-cell',
  },
  {
    id: 'pupu',
    name: '噗噗',
    src: 'load-port-pupu',
    url: '/art/portraits/pupu.png',
    size: CAST_HEAD_SIZE,
    crop: 'portrait-cell',
  },
]

/** Picnic friends — friends-hd sheets (cheer/wave), baked into badges. */
export const LOADING_FRIENDS: ReadonlyArray<LoadingHeadSpec> = (Object.keys(FRIENDS) as FriendId[]).map(
  (id) => ({
    id,
    name: FRIENDS[id].name,
    src: `load-friend-${id}`,
    url: `/art/friends-hd/${id}.png`,
    size: FRIEND_BADGE_D,
    crop: 'friend-hd' as const,
    poseFrame: FRIEND_POSE[id],
  }),
)

export const LOADING_BOOT_IMAGES: ReadonlyArray<{ key: string; url: string }> = [
  ...LOADING_CAST.map((c) => ({ key: c.src, url: c.url })),
  ...LOADING_FRIENDS.map((f) => ({ key: f.src, url: f.url })),
  { key: 'load-jar', url: '/art/items/jar-real.png' },
]

function alphaBBox(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } | null {
  const data = ctx.getImageData(0, 0, w, h).data
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! > 12) {
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX) return null
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
}

/**
 * Bake cast portrait / friend badge into outKey.
 * Friend badges: circle mask, 2px gold stroke, light fill, head+shoulders centred.
 */
export function bakeQHead(
  scene: Phaser.Scene,
  srcKey: string,
  outKey: string,
  size: number,
  crop: LoadingHeadSpec['crop'] = 'top',
  poseFrame: 1 | 2 = 1,
) {
  if (!scene.textures.exists(srcKey)) return false
  if (scene.textures.exists(outKey)) scene.textures.remove(outKey)
  const src = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const sw = (src as { width: number }).width | 0
  const sh = (src as { height: number }).height | 0
  if (sw < 4 || sh < 4) return false

  if (crop === 'friend-hd') {
    return bakeFriendBadge(scene, src, outKey, size, poseFrame, srcKey)
  }

  let sx = 0
  let sy = 0
  let cw = sw
  let ch = sh
  if (crop === 'portrait-cell') {
    const cell = Math.min(sw, sh) || sh
    cw = cell
    ch = cell
    sx = 0
    sy = 0
  } else if (crop === 'top') {
    ch = Math.max(8, Math.round(sh * (sh <= 96 ? 0.7 : 0.55)))
    cw = sw
    sx = 0
    sy = 0
  } else {
    const side = Math.min(sw, sh)
    cw = side
    ch = side
    sx = Math.max(0, Math.floor((sw - side) / 2))
    sy = 0
  }

  const th = size
  const tw = Math.max(8, Math.round(size * (cw / ch)))
  const canvas = document.createElement('canvas')
  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.clearRect(0, 0, tw, th)
  ctx.drawImage(src as CanvasImageSource, sx, sy, cw, ch, 0, 0, tw, th)
  scene.textures.addCanvas(outKey, canvas)
  return true
}

function bakeFriendBadge(
  scene: Phaser.Scene,
  src: HTMLImageElement | HTMLCanvasElement,
  outKey: string,
  diameter: number,
  poseFrame: 1 | 2,
  srcKey: string,
) {
  const id = srcKey.replace(/^load-friend-/, '') as FriendId
  const meta = FRIEND_SHEET[id] ?? { fw: 360, fh: 384, cols: 4 }
  const { fw, fh, cols } = meta
  const col = poseFrame % cols
  const row = Math.floor(poseFrame / cols)
  const sx0 = col * fw
  const sy0 = row * fh

  const cell = document.createElement('canvas')
  cell.width = fw
  cell.height = fh
  const cctx = cell.getContext('2d')!
  cctx.clearRect(0, 0, fw, fh)
  cctx.drawImage(src as CanvasImageSource, sx0, sy0, fw, fh, 0, 0, fw, fh)
  const box = alphaBBox(cctx, fw, fh)
  if (!box) return false
  const headH = Math.max(8, Math.round(box.h * 0.58))
  const headW = box.w
  const hx = box.x
  const hy = box.y

  const d = diameter
  const canvas = document.createElement('canvas')
  canvas.width = d
  canvas.height = d
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.clearRect(0, 0, d, d)

  const r = d / 2
  ctx.beginPath()
  ctx.arc(r, r, r - 1, 0, Math.PI * 2)
  ctx.fillStyle = '#fff4e0'
  ctx.fill()

  ctx.save()
  ctx.beginPath()
  ctx.arc(r, r, r - 3, 0, Math.PI * 2)
  ctx.clip()
  const pad = 5
  const fit = d - pad * 2
  const scale = Math.min(fit / headW, fit / headH)
  const dw = headW * scale
  const dh = headH * scale
  ctx.drawImage(cell, hx, hy, headW, headH, (d - dw) / 2, (d - dh) / 2 + 1, dw, dh)
  ctx.restore()

  ctx.beginPath()
  ctx.arc(r, r, r - 1.5, 0, Math.PI * 2)
  ctx.strokeStyle = '#e0b86a'
  ctx.lineWidth = 2
  ctx.stroke()

  scene.textures.addCanvas(outKey, canvas)
  return true
}

export function allLoadingHeadSpecs() {
  return [
    ...LOADING_CAST.map((c) => ({ ...c, out: `qhead-${c.id}` })),
    ...LOADING_FRIENDS.map((f) => ({ ...f, out: `qhead-${f.id}` })),
  ]
}

/**
 * Left 6 = 3×2 grid; right 5 = 3 rows (2+2+1 centred).
 * Clear centre (220–420 × 70–215) kept empty for jar + progress.
 */
export function layoutLoadingPoster(
  specs: ReadonlyArray<{ id: string; size: number }>,
  _W = 640,
  H = 360,
): Array<{ id: string; x: number; y: number; size: number; angle: number }> {
  const byId = new Map(specs.map((s) => [s.id, s]))
  const out: Array<{ id: string; x: number; y: number; size: number; angle: number }> = []

  // Cast — unchanged: same height, 噗噗 centre.
  const castSize = byId.get('pupu')?.size ?? CAST_HEAD_SIZE
  const castY = Math.min(H - castSize / 2 - 4, 318)
  const castOrder: Array<{ id: string; x: number }> = [
    { id: 'lunbo', x: 168 },
    { id: 'pupu', x: 320 },
    { id: 'kibobo', x: 472 },
  ]
  for (const c of castOrder) {
    const s = byId.get(c.id)
    if (!s) continue
    out.push({ id: c.id, x: c.x, y: castY, size: s.size, angle: 0 })
  }

  const friendIds: FriendId[] = [
    'huihui',
    'guard',
    'denim',
    'brownie',
    'snowcat',
    'shiba',
    'ginger',
    'fleecy',
    'gnome',
    'tigercub',
    'kuro',
  ]
  const leftIds = friendIds.slice(0, 6)
  const rightIds = friendIds.slice(6)

  // Left: 3 rows × 2 cols — x 60/130, y 95/160/225
  const leftXs = [60, 130]
  const rowYs = [95, 160, 225]
  leftIds.forEach((id, i) => {
    const s = byId.get(id)
    if (!s) return
    const col = i % 2
    const row = Math.floor(i / 2)
    out.push({ id, x: leftXs[col]!, y: rowYs[row]!, size: FRIEND_BADGE_D, angle: 0 })
  })

  // Right: row0/1 two cols (510/580); row2 one centred (545)
  const rightSlots: Array<{ x: number; y: number }> = [
    { x: 510, y: 95 },
    { x: 580, y: 95 },
    { x: 510, y: 160 },
    { x: 580, y: 160 },
    { x: 545, y: 225 },
  ]
  rightIds.forEach((id, i) => {
    const s = byId.get(id)
    if (!s) return
    const slot = rightSlots[i]!
    out.push({ id, x: slot.x, y: slot.y, size: FRIEND_BADGE_D, angle: 0 })
  })

  for (const s of specs) {
    if (out.some((p) => p.id === s.id)) continue
    out.push({ id: s.id, x: 320, y: 180, size: s.size, angle: 0 })
  }
  return out
}

/** Axis-aligned badge box expanded by bob amp (friends only). */
export function friendBadgeBox(x: number, y: number, size = FRIEND_BADGE_D, amp = FRIEND_BOB_AMP) {
  const r = size / 2
  return { x0: x - r, x1: x + r, y0: y - r - amp, y1: y + r + amp }
}

export function boxHitsClear(
  box: { x0: number; x1: number; y0: number; y1: number },
  clear = LOADING_CLEAR,
) {
  return !(box.x1 <= clear.x0 || box.x0 >= clear.x1 || box.y1 <= clear.y0 || box.y0 >= clear.y1)
}

export function boxesOverlap(
  a: { x0: number; x1: number; y0: number; y1: number },
  b: { x0: number; x1: number; y0: number; y1: number },
) {
  return !(a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1)
}
