import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { groundTopBelow, terrainPits, terrainSolids } from './engine/terrain'
import { enablePixelSprite } from './pixelSnap'
import { LANE_FLOOR_Y } from './engine/lanes'
import { GAME_W, GAME_H } from './display'

/** stage1-deco-1 — ST-01 only. Parallax hills/treeline, roadside props, FG grass, leaves/motes. */

export const STAGE1_DECO_DIR = '/art/stage1-deco'

const SIDE_KINDS = [
  'side-signpost',
  'side-fence',
  'side-lantern',
  'side-beehive',
  'ground-rock',
  'ground-mushrooms',
  'ground-stump',
  'ground-log',
  'forest-tree',
] as const

const FG_KINDS = [
  'fg-grass-1',
  'fg-grass-2',
  'fg-fern',
  'fg-flowers-pink',
  'fg-flowers-yellow',
  'fg-flowers-blue',
] as const

/** Logical display heights (640×360). */
const DISPLAY_H: Record<string, number> = {
  's1d-far-hills': 96,
  's1d-mid-treeline': 110,
  'forest-tree': 120,
  'side-signpost': 40,
  'side-fence': 36,
  'side-lantern': 40,
  'side-beehive': 44,
  'ground-rock': 20,
  'ground-mushrooms': 20,
  'ground-stump': 28,
  'ground-log': 22,
  'fg-grass-1': 24,
  'fg-grass-2': 24,
  'fg-fern': 24,
  'fg-flowers-pink': 22,
  'fg-flowers-yellow': 22,
  'fg-flowers-blue': 22,
  'falling-leaf': 14,
  'light-mote': 10,
}

type SheetSpec = { key: string; url: string; fw: number; fh: number; frames: number; anim: string; fps: number }

const SHEETS: SheetSpec[] = [
  {
    key: 's1d-falling-leaf',
    url: `${STAGE1_DECO_DIR}/falling-leaf-4f.png`,
    fw: 152,
    fh: 157,
    frames: 4,
    anim: 's1d-leaf-fall',
    fps: 6,
  },
  {
    key: 's1d-light-mote',
    url: `${STAGE1_DECO_DIR}/light-mote-4f.png`,
    fw: 170,
    fh: 171,
    frames: 4,
    anim: 's1d-mote-glow',
    fps: 5,
  },
]

export function preloadStage1Deco(scene: Phaser.Scene) {
  scene.load.image('s1d-far-hills', `${STAGE1_DECO_DIR}/far-hills.png`)
  scene.load.image('s1d-mid-treeline', `${STAGE1_DECO_DIR}/mid-treeline.png`)
  for (const k of SIDE_KINDS) scene.load.image(`s1d-${k}`, `${STAGE1_DECO_DIR}/${k}.png`)
  for (const k of FG_KINDS) scene.load.image(`s1d-${k}`, `${STAGE1_DECO_DIR}/${k}.png`)
  for (const s of SHEETS) {
    scene.load.spritesheet(s.key, s.url, { frameWidth: s.fw, frameHeight: s.fh })
  }
}

function fitKey(scene: Phaser.Scene, srcKey: string, runtimeKey: string, targetH: number) {
  if (!scene.textures.exists(srcKey)) return
  const img = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement
  const scale = targetH / Math.max(1, img.height)
  const tw = Math.max(1, Math.round(img.width * scale))
  const th = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img, 0, 0, tw, th)
  if (scene.textures.exists(runtimeKey)) scene.textures.remove(runtimeKey)
  const tex = scene.textures.addCanvas(runtimeKey, canvas)
  tex?.setFilter(Phaser.Textures.FilterMode.NEAREST)
}

function fitSheet(scene: Phaser.Scene, s: SheetSpec, targetH: number) {
  if (!scene.textures.exists(s.key)) return
  const src = scene.textures.get(s.key).getSourceImage() as HTMLImageElement
  const scale = targetH / s.fh
  const tw = Math.max(1, Math.round(s.fw * scale))
  const th = Math.max(1, Math.round(s.fh * scale))
  const sheet = document.createElement('canvas')
  sheet.width = tw * s.frames
  sheet.height = th
  const ctx = sheet.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  for (let i = 0; i < s.frames; i++) {
    const fr = scene.textures.getFrame(s.key, i)
    if (!fr) continue
    ctx.drawImage(src, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, i * tw, 0, tw, th)
  }
  const runtime = `${s.key}-fit`
  if (scene.textures.exists(runtime)) scene.textures.remove(runtime)
  const tex = scene.textures.addCanvas(runtime, sheet)
  if (!tex) return
  for (let i = 0; i < s.frames; i++) {
    const name = String(i)
    if (tex.has(name)) tex.remove(name)
    tex.add(name, 0, i * tw, 0, tw, th)
  }
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
  if (scene.anims.exists(s.anim)) scene.anims.remove(s.anim)
  scene.anims.create({
    key: s.anim,
    frames: scene.anims.generateFrameNumbers(runtime, { start: 0, end: s.frames - 1 }),
    frameRate: s.fps,
    repeat: -1,
  })
}

/** After load: bake display-sized nearest textures + leaf/mote anims. */
export function applyStage1Deco(scene: Phaser.Scene) {
  fitKey(scene, 's1d-far-hills', 's1d-far-hills-fit', DISPLAY_H['s1d-far-hills']!)
  fitKey(scene, 's1d-mid-treeline', 's1d-mid-treeline-fit', DISPLAY_H['s1d-mid-treeline']!)
  for (const k of SIDE_KINDS) fitKey(scene, `s1d-${k}`, k, DISPLAY_H[k] ?? 32)
  for (const k of FG_KINDS) fitKey(scene, `s1d-${k}`, k, DISPLAY_H[k] ?? 24)
  for (const s of SHEETS) {
    const th = s.key.includes('leaf') ? DISPLAY_H['falling-leaf']! : DISPLAY_H['light-mote']!
    fitSheet(scene, s, th)
  }
}

type AvoidZone = { x0: number; x1: number }

function collectAvoidZones(
  checkpoints: number[],
  tipXs: number[],
  cartXs: number[],
): AvoidZone[] {
  const zones: AvoidZone[] = []
  const pad = 120
  for (const p of terrainPits()) zones.push({ x0: p.x0 - pad, x1: p.x1 + pad })
  for (const s of terrainSolids()) {
    if (!s.oneWay) continue
    // Platform edges
    zones.push({ x0: s.x0 - pad, x1: s.x0 + pad })
    zones.push({ x0: s.x1 - pad, x1: s.x1 + pad })
  }
  for (const x of checkpoints) zones.push({ x0: x - pad, x1: x + pad })
  for (const x of tipXs) zones.push({ x0: x - pad, x1: x + pad })
  for (const x of cartXs) zones.push({ x0: x - pad, x1: x + pad })
  return zones
}

function inAvoid(x: number, zones: AvoidZone[]) {
  return zones.some((z) => x >= z.x0 && x <= z.x1)
}

/** Mulberry32 — fixed seed for stable roadside placement. */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Stage1DecoHandle = {
  tick: (scrollX: number, dt: number) => void
  destroy: () => void
}

/**
 * Mount ST-01 deco. Call after terrain is set. Keeps sky/wallpaper; adds layers in front of sky, behind actors.
 */
export function mountStage1Deco(
  scene: Phaser.Scene,
  opts: {
    worldW: number
    checkpoints: number[]
    tipXs: number[]
    cartXs: number[]
  },
): Stage1DecoHandle | null {
  if (!scene.textures.exists('s1d-far-hills-fit') && !scene.textures.exists('s1d-far-hills')) return null

  const farKey = scene.textures.exists('s1d-far-hills-fit') ? 's1d-far-hills-fit' : 's1d-far-hills'
  const midKey = scene.textures.exists('s1d-mid-treeline-fit') ? 's1d-mid-treeline-fit' : 's1d-mid-treeline'
  const floor = LANE_FLOOR_Y

  // Far hills: parallax 0.15, bottom on horizon (floor).
  const farH = scene.textures.get(farKey).get().height
  const far = scene.add
    .tileSprite(0, floor, GAME_W, farH, farKey)
    .setOrigin(0, 1)
    .setScrollFactor(0)
    .setDepth(DEPTH.MOUNT_FAR)
  enablePixelSprite(far as unknown as Phaser.GameObjects.Image)

  // Mid treeline: parallax 0.35, in front of far hills, behind ground props.
  const midH = scene.textures.get(midKey).get().height
  const mid = scene.add
    .tileSprite(0, floor + 2, GAME_W, midH, midKey)
    .setOrigin(0, 1)
    .setScrollFactor(0)
    .setDepth(DEPTH.MOUNT_NEAR)
  enablePixelSprite(mid as unknown as Phaser.GameObjects.Image)

  const avoid = collectAvoidZones(opts.checkpoints, opts.tipXs, opts.cartXs)
  const rand = mulberry32(0x51de01) // fixed seed
  const roadside: Phaser.GameObjects.Image[] = []

  // Roadside every 300–500px (seeded).
  let x = 180
  let kindIdx = 0
  while (x < opts.worldW - 120) {
    const gap = 300 + Math.floor(rand() * 201)
    x += gap
    if (inAvoid(x, avoid)) continue
    const kind = SIDE_KINDS[kindIdx++ % SIDE_KINDS.length]!
    if (!scene.textures.exists(kind)) continue
    const top = groundTopBelow(x, floor - 60, 6) ?? floor
    // Skip if no solid ground (pit).
    if (terrainPits().some((p) => x > p.x0 - 8 && x < p.x1 + 8)) continue
    const img = scene.add.image(x, top + 2, kind).setOrigin(0.5, 1).setDepth(DEPTH.PROP - 3)
    if (rand() < 0.35) img.setFlipX(true)
    enablePixelSprite(img)
    roadside.push(img)
  }

  // Foreground: only bottom ~30px of the *viewport*, scrollFactor 1.15, opaque.
  // Cap height ≤ ~1/3 hero so feet stay readable.
  const fg: Phaser.GameObjects.Image[] = []
  let fx = 40
  let fi = 0
  while (fx < opts.worldW - 40) {
    const gap = 200 + Math.floor(rand() * 201)
    fx += gap
    const kind = FG_KINDS[fi++ % FG_KINDS.length]!
    if (!scene.textures.exists(kind)) continue
    if (terrainPits().some((p) => fx > p.x0 && fx < p.x1)) continue
    const img = scene.add
      .image(fx, GAME_H - 1, kind)
      .setOrigin(0.5, 1)
      .setScrollFactor(1.15, 0)
      .setDepth(DEPTH.PROP_FG)
      .setAlpha(1)
    if (img.displayHeight > 26) img.setScale(26 / img.displayHeight)
    enablePixelSprite(img)
    fg.push(img)
  }

  // Air FX: max 6 leaves, 8 motes — in front of hills, behind UI.
  const leaves: Phaser.GameObjects.Sprite[] = []
  const motes: Phaser.GameObjects.Sprite[] = []
  const leafKey = scene.textures.exists('s1d-falling-leaf-fit') ? 's1d-falling-leaf-fit' : 's1d-falling-leaf'
  const moteKey = scene.textures.exists('s1d-light-mote-fit') ? 's1d-light-mote-fit' : 's1d-light-mote'
  const leafAnim = 's1d-leaf-fall'
  const moteAnim = 's1d-mote-glow'
  const airDepth = DEPTH.WORLD_ENTITY + 30

  const spawnLeaf = () => {
    if (leaves.length >= 6 || !scene.textures.exists(leafKey)) return
    const spr = scene.add
      .sprite(Phaser.Math.Between(-20, GAME_W + 20), Phaser.Math.Between(-10, 80), leafKey, 0)
      .setScrollFactor(0)
      .setDepth(airDepth)
      .setAlpha(0.85)
    if (scene.anims.exists(leafAnim)) spr.play(leafAnim)
    spr.setData('vx', Phaser.Math.FloatBetween(8, 22))
    spr.setData('vy', Phaser.Math.FloatBetween(12, 28))
    spr.setData('phase', Math.random() * Math.PI * 2)
    enablePixelSprite(spr)
    leaves.push(spr)
  }
  const spawnMote = () => {
    if (motes.length >= 8 || !scene.textures.exists(moteKey)) return
    const spr = scene.add
      .sprite(Phaser.Math.Between(40, GAME_W - 40), Phaser.Math.Between(40, floor - 40), moteKey, 0)
      .setScrollFactor(0)
      .setDepth(airDepth)
      .setAlpha(0.55)
      .setBlendMode(Phaser.BlendModes.ADD)
    if (scene.anims.exists(moteAnim)) spr.play(moteAnim)
    spr.setData('vx', Phaser.Math.FloatBetween(-6, 6))
    spr.setData('vy', Phaser.Math.FloatBetween(-4, 4))
    spr.setData('phase', Math.random() * Math.PI * 2)
    enablePixelSprite(spr)
    motes.push(spr)
  }
  for (let i = 0; i < 4; i++) spawnLeaf()
  for (let i = 0; i < 5; i++) spawnMote()

  let leafTimer = 0
  let moteTimer = 0

  return {
    tick(scrollX: number, dt: number) {
      far.tilePositionX = Math.round(scrollX * 0.15)
      mid.tilePositionX = Math.round(scrollX * 0.35)
      const sec = dt / 1000
      leafTimer += dt
      moteTimer += dt
      if (leafTimer > 900) {
        leafTimer = 0
        spawnLeaf()
      }
      if (moteTimer > 700) {
        moteTimer = 0
        spawnMote()
      }
      for (let i = leaves.length - 1; i >= 0; i--) {
        const L = leaves[i]!
        const phase = (L.getData('phase') as number) || 0
        L.x += ((L.getData('vx') as number) || 12) * sec
        L.y += ((L.getData('vy') as number) || 18) * sec
        L.x += Math.sin(scene.time.now * 0.002 + phase) * 0.35
        if (L.y > GAME_H + 20 || L.x > GAME_W + 40) {
          L.destroy()
          leaves.splice(i, 1)
        }
      }
      for (let i = motes.length - 1; i >= 0; i--) {
        const M = motes[i]!
        const phase = (M.getData('phase') as number) || 0
        M.x += ((M.getData('vx') as number) || 0) * sec + Math.sin(scene.time.now * 0.0015 + phase) * 0.2
        M.y += ((M.getData('vy') as number) || 0) * sec + Math.cos(scene.time.now * 0.0012 + phase) * 0.15
        if (M.x < -30 || M.x > GAME_W + 30 || M.y < -20 || M.y > GAME_H + 20) {
          M.destroy()
          motes.splice(i, 1)
        }
      }
    },
    destroy() {
      far.destroy()
      mid.destroy()
      for (const o of roadside) o.destroy()
      for (const o of fg) o.destroy()
      for (const o of leaves) o.destroy()
      for (const o of motes) o.destroy()
    },
  }
}
