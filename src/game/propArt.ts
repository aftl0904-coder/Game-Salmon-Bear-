/**
 * art-wire-5: Manus art-props-2 (wired/ seamless tiles + stage/minigame props).
 * Visual swap only — collision / gameplay numbers unchanged.
 */
import Phaser from 'phaser'
import { DEPTH } from './engine/depth'

const BASE = '/art/art-props-2/wired'

export const AW5 = {
  floorMall: { key: 'aw5-floor-mall', url: `${BASE}/floor-mall.png` },
  floorWh: { key: 'aw5-floor-warehouse', url: `${BASE}/floor-warehouse.png` },
  conveyor0: { key: 'aw5-conveyor-0', url: `${BASE}/conveyor-0.png` },
  conveyor1: { key: 'aw5-conveyor-1', url: `${BASE}/conveyor-1.png` },
  water0: { key: 'aw5-water-0', url: `${BASE}/water-0.png` },
  water1: { key: 'aw5-water-1', url: `${BASE}/water-1.png` },
  gateOpen: { key: 'aw5-gate-0', url: `${BASE}/gate-0.png` },
  gateClosed: { key: 'aw5-gate-1', url: `${BASE}/gate-1.png` },
  gateSwitch: { key: 'aw5-gate-switch', url: `${BASE}/gate-switch.png`, fw: 64, fh: 96 },
  mudLarge: { key: 'aw5-mud-large', url: `${BASE}/mud-large.png` },
  mudSmall: { key: 'aw5-mud-small', url: `${BASE}/mud-small.png` },
  escalator: { key: 'aw5-escalator', url: `${BASE}/escalator.png` },
  liftDoor: { key: 'aw5-lift-door', url: `${BASE}/lift-door.png`, fw: 96, fh: 128 },
  bossFan: { key: 'aw5-boss-fan', url: `${BASE}/boss-fan.png`, fw: 128, fh: 128 },
  displayStand: { key: 'aw5-display-stand', url: `${BASE}/display-stand.png` },
  blankPanel: { key: 'aw5-blank-panel', url: `${BASE}/blank-panel.png` },
  animalCage: { key: 'aw5-animal-cage', url: `${BASE}/animal-cage.png`, fw: 96, fh: 112 },
  pipeStraight: { key: 'aw5-pipe-straight', url: `${BASE}/pipe-straight.png` },
  pipeElbow: { key: 'aw5-pipe-elbow', url: `${BASE}/pipe-elbow.png` },
  valve: { key: 'aw5-valve', url: `${BASE}/valve.png`, fw: 96, fh: 96 },
  elevPlat: { key: 'aw5-elevator-platform', url: `${BASE}/elevator-platform.png` },
  claw: { key: 'aw5-claw-machine', url: `${BASE}/claw-machine.png`, fw: 192, fh: 192 },
  tiltBoard: { key: 'aw5-tilt-board', url: `${BASE}/tilt-board.png` },
  tiltBall: { key: 'aw5-tilt-ball', url: `${BASE}/tilt-ball.png` },
  tiltGoal: { key: 'aw5-tilt-goal', url: `${BASE}/tilt-goal.png` },
  tiltWrong: { key: 'aw5-tilt-wrong', url: `${BASE}/tilt-wrong.png` },
  memCage: { key: 'aw5-memory-cage', url: `${BASE}/memory-cage.png`, fw: 96, fh: 96 },
  lantern: { key: 'aw5-night-lantern', url: `${BASE}/night-lantern.png`, fw: 64, fh: 96 },
  shops: [
    { key: 'aw5-shop-fashion', url: `${BASE}/shop-fashion.png` },
    { key: 'aw5-shop-shoe', url: `${BASE}/shop-shoe.png` },
    { key: 'aw5-shop-handbag', url: `${BASE}/shop-handbag.png` },
    { key: 'aw5-shop-toy', url: `${BASE}/shop-toy.png` },
    { key: 'aw5-shop-coffee', url: `${BASE}/shop-coffee.png` },
    { key: 'aw5-shop-plant', url: `${BASE}/shop-plant.png` },
  ],
  memAnimals: {
    rabbit: { key: 'aw5-mem-rabbit', url: `${BASE}/mem-rabbit.png` },
    fawn: { key: 'aw5-mem-fawn', url: `${BASE}/mem-fawn.png` },
    hedgehog: { key: 'aw5-mem-hedgehog', url: `${BASE}/mem-hedgehog.png` },
    squirrel: { key: 'aw5-mem-squirrel', url: `${BASE}/mem-squirrel.png` },
    bird: { key: 'aw5-mem-bird', url: `${BASE}/mem-bird.png` },
    bear: { key: 'aw5-mem-bear', url: `${BASE}/mem-bear.png` },
  },
  /**
   * #204 Manus characters for auto cutscenes — photo / idle sheets (no flags).
   * Keys suffixed `-idle` so we never reuse a cached art-flag-1 spritesheet.
   */
  charLunbo: {
    key: 'aw5-char-lunbo-idle',
    url: '/art/minigames/art-mini-1/photo/photo-lunbo.png',
    fw: 256,
    fh: 352,
  },
  charKibobo: {
    key: 'aw5-char-kibobo-idle',
    url: '/art/minigames/art-mini-1/photo/photo-kibobo.png',
    fw: 256,
    fh: 352,
  },
  charPupu: {
    key: 'aw5-char-pupu-idle',
    url: '/art/minigames/art-mini-1/photo/photo-pupu.png',
    fw: 256,
    fh: 352,
  },
} as const

export function preloadPropArt(scene: Phaser.Scene) {
  const load = scene.load
  const img = (spec: { key: string; url: string; fw?: number; fh?: number }) => {
    if (scene.textures.exists(spec.key)) return
    if (spec.fw && spec.fh) load.spritesheet(spec.key, spec.url, { frameWidth: spec.fw, frameHeight: spec.fh })
    else load.image(spec.key, spec.url)
  }
  img(AW5.floorMall)
  img(AW5.floorWh)
  img(AW5.conveyor0)
  img(AW5.conveyor1)
  img(AW5.water0)
  img(AW5.water1)
  img(AW5.gateOpen)
  img(AW5.gateClosed)
  img(AW5.gateSwitch)
  img(AW5.mudLarge)
  img(AW5.mudSmall)
  img(AW5.escalator)
  img(AW5.liftDoor)
  img(AW5.bossFan)
  img(AW5.displayStand)
  img(AW5.blankPanel)
  img(AW5.animalCage)
  img(AW5.pipeStraight)
  img(AW5.pipeElbow)
  img(AW5.valve)
  img(AW5.elevPlat)
  img(AW5.claw)
  img(AW5.tiltBoard)
  img(AW5.tiltBall)
  img(AW5.tiltGoal)
  img(AW5.tiltWrong)
  img(AW5.memCage)
  img(AW5.lantern)
  for (const s of AW5.shops) img(s)
  for (const s of Object.values(AW5.memAnimals)) img(s)
  img(AW5.charLunbo)
  img(AW5.charKibobo)
  img(AW5.charPupu)
}

/** After load: bind mall/warehouse floor keys to seamless Manus tiles (replace if present). */
export function bindFloorAliases(scene: Phaser.Scene) {
  const alias = (from: string, to: string) => {
    if (!scene.textures.exists(from)) return
    if (scene.textures.exists(to)) scene.textures.remove(to)
    const src = scene.textures.get(from).getSourceImage() as HTMLImageElement | HTMLCanvasElement
    if (!src) return
    const w = (src as HTMLImageElement).width || 64
    const h = (src as HTMLImageElement).height || 80
    const tex = scene.textures.createCanvas(to, w, h)
    if (!tex) return
    const ctx = tex.getContext()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(src as CanvasImageSource, 0, 0)
    tex.refresh()
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
  }
  if (scene.textures.exists(AW5.floorMall.key)) {
    for (const k of ['s6-floor-marble', 's6-floor-cracked', 's6-floor-concrete', 's6-floor-factory']) {
      alias(AW5.floorMall.key, k)
    }
  }
  if (scene.textures.exists(AW5.floorWh.key)) {
    for (const k of ['s7-floor-dock', 's7-floor-hall', 's7-floor-shelf', 's7-floor-auction', 's7-floor-arena']) {
      alias(AW5.floorWh.key, k)
    }
  }
}

export function placePropImage(
  scene: Phaser.Scene,
  key: string,
  x: number,
  y: number,
  opts?: { originX?: number; originY?: number; displayH?: number; depth?: number; frame?: number },
): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(key)) return null
  const img =
    opts?.frame != null && scene.textures.get(key).frameTotal > 1
      ? scene.add.image(x, y, key, opts.frame)
      : scene.add.image(x, y, key)
  img.setOrigin(opts?.originX ?? 0.5, opts?.originY ?? 1)
  if (opts?.displayH) {
    const sc = opts.displayH / Math.max(1, img.height)
    img.setScale(sc)
  }
  img.setDepth(opts?.depth ?? DEPTH.PROP)
  img.setScrollFactor(1)
  return img
}
