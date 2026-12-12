import type Phaser from 'phaser'
import { FRIENDS, type FriendId } from './friends'

/**
 * loading-layout-1 — transitional loading poster:
 * friends from friends-hd cheer/wave (not loading-heads), 72px gold badges on dual arcs;
 * cast (倫／琪／噗) equal size bottom row with 噗噗 centre.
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

/** Friend badge diameter @640×360 (ticket). */
export const FRIEND_BADGE_D = 72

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

/** Picnic friends — friends-hd sheets (cheer/wave), baked into 72px badges. */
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

  // Extract cell → trim alpha → keep head+shoulders (~58% from top of content).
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
  // Light fill
  ctx.beginPath()
  ctx.arc(r, r, r - 1, 0, Math.PI * 2)
  ctx.fillStyle = '#fff4e0'
  ctx.fill()

  // Clip head into circle (inset for stroke)
  ctx.save()
  ctx.beginPath()
  ctx.arc(r, r, r - 3, 0, Math.PI * 2)
  ctx.clip()
  const pad = 6
  const fit = d - pad * 2
  const scale = Math.min(fit / headW, fit / headH)
  const dw = headW * scale
  const dh = headH * scale
  ctx.drawImage(cell, hx, hy, headW, headH, (d - dw) / 2, (d - dh) / 2 + 2, dw, dh)
  ctx.restore()

  // 2px gold border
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
 * Dual-arc friend badges (upper 6 / lower 5) around honey jar; cast bottom row.
 * No mutual overlap; keep clear of edges and cast chins.
 */
export function layoutLoadingPoster(
  specs: ReadonlyArray<{ id: string; size: number }>,
  W = 640,
  H = 360,
): Array<{ id: string; x: number; y: number; size: number; angle: number }> {
  const byId = new Map(specs.map((s) => [s.id, s]))
  const out: Array<{ id: string; x: number; y: number; size: number; angle: number }> = []

  // Cast — same height, 噗噗 centre; chin above bottom (size/2 margin).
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

  // Friends — fixed order for arcs (11): upper 6 / lower 5.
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
  const upperIds = friendIds.slice(0, 6)
  const lowerIds = friendIds.slice(6)
  const castTop = castY - castSize / 2
  const badgeR = FRIEND_BADGE_D / 2
  const minGap = FRIEND_BADGE_D + 6

  // Upper arc (6): left wing 3 + right wing 3 — clear jar / title column (~260–380).
  const upperXs = [50, 130, 210, 430, 510, 590]
  upperIds.forEach((id, i) => {
    const s = byId.get(id)
    if (!s) return
    const x = upperXs[i]!
    // Bow up toward outer sides slightly; inner (near jar) a touch lower.
    const wingT = i < 3 ? i / 2 : (5 - i) / 2
    const y = 108 + 10 * (1 - wingT)
    out.push({
      id,
      x: clamp(x, badgeR + 2, W - badgeR - 2),
      y: Math.max(y, badgeR + 58),
      size: s.size,
      angle: 0,
    })
  })

  // Lower arc (5): continuous bow under progress, above cast.
  const lowerMaxY = castTop - badgeR - 8
  const lower = bowArc(lowerIds.length, 70, W - 70, Math.min(206, lowerMaxY - 14), 14, 'down')
  lowerIds.forEach((id, i) => {
    const s = byId.get(id)
    if (!s) return
    const p = lower[i]!
    out.push({
      id,
      x: clamp(p.x, badgeR + 2, W - badgeR - 2),
      y: Math.min(p.y, lowerMaxY),
      size: s.size,
      angle: 0,
    })
  })

  separate(
    out.filter((p) => !['lunbo', 'kibobo', 'pupu'].includes(p.id)),
    minGap,
    W,
    H,
    badgeR,
  )

  for (const s of specs) {
    if (out.some((p) => p.id === s.id)) continue
    out.push({ id: s.id, x: 320, y: 180, size: s.size, angle: 0 })
  }
  return out
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

/** Horizontal bow: equal x spacing; `up` peaks toward smaller y (over jar). */
function bowArc(
  n: number,
  x0: number,
  x1: number,
  baseY: number,
  amp: number,
  dir: 'up' | 'down',
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = []
  if (n <= 0) return pts
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const x = x0 + (x1 - x0) * t
    const bow = Math.sin(Math.PI * t)
    const y = dir === 'up' ? baseY - amp * bow : baseY + amp * bow
    pts.push({ x, y })
  }
  return pts
}

function separate(
  pts: Array<{ x: number; y: number; size: number }>,
  minDist: number,
  W: number,
  H: number,
  margin: number,
) {
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i]!
        const b = pts[j]!
        let dx = b.x - a.x
        let dy = b.y - a.y
        let d = Math.hypot(dx, dy) || 0.001
        if (d >= minDist) continue
        const push = (minDist - d) / 2
        dx /= d
        dy /= d
        a.x = clamp(a.x - dx * push, margin + 2, W - margin - 2)
        a.y = clamp(a.y - dy * push, margin + 58, H - margin - 2)
        b.x = clamp(b.x + dx * push, margin + 2, W - margin - 2)
        b.y = clamp(b.y + dy * push, margin + 58, H - margin - 2)
      }
    }
  }
}
