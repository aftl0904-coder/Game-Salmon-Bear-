/**
 * art-wire-6: Manus art-props-3 (auto cutscenes, mall décor, warehouse, honey/coin, pits).
 * Visual swap only — collision / gameplay numbers unchanged.
 */
import Phaser from 'phaser'

const BASE = '/art/art-props-3'

export const AW6 = {
  bgCoast: { key: 'aw6-bg-coast', url: `${BASE}/A1-coast-backplate.png` },
  bgNightSea: { key: 'aw6-bg-night-sea', url: `${BASE}/A2-night-sea-backplate.png` },
  bgRainRoad: { key: 'aw6-bg-rain-road', url: `${BASE}/A3-rain-road-backplate.png` },
  bgResearch: { key: 'aw6-bg-research', url: `${BASE}/A4-research-exterior-backplate.png` },
  taxi: { key: 'aw6-taxi', url: `${BASE}/A-taxi.png` },
  ferry: { key: 'aw6-ferry', url: `${BASE}/A-ferry.png` },
  umbrella: { key: 'aw6-umbrella', url: `${BASE}/A-umbrella.png` },
  searchCone: { key: 'aw6-search-cone', url: `${BASE}/A-searchlight-cone.png` },
  bench: { key: 'aw6-bench', url: `${BASE}/B-bench.png` },
  plant: { key: 'aw6-plant', url: `${BASE}/B-plant.png` },
  bin: { key: 'aw6-bin', url: `${BASE}/B-bin.png` },
  railing: { key: 'aw6-railing', url: `${BASE}/B-railing.png` },
  plank: { key: 'aw6-plank', url: `${BASE}/B-floating-plank.png` },
  awning: { key: 'aw6-awning', url: `${BASE}/B-awning.png` },
  shelf: { key: 'aw6-wh-shelf', url: `${BASE}/C-warehouse-shelf.png` },
  wall: { key: 'aw6-wh-wall', url: `${BASE}/C-warehouse-wall.png` },
  realHoney: { key: 'aw6-honey-real', url: `${BASE}/D-real-honey.png` },
  fakeHoney: { key: 'aw6-honey-fake', url: `${BASE}/D-fake-honey.png` },
  coinSpin: { key: 'aw6-coin-spin', url: `${BASE}/D-coin-spin.png`, fw: 48, fh: 48 },
  pitWallDirt: { key: 'aw6-pit-wall-dirt', url: `${BASE}/E-pit-wall-dirt.png` },
  pitWallMetal: { key: 'aw6-pit-wall-metal', url: `${BASE}/E-pit-wall-metal.png` },
  pitFloorDirt: { key: 'aw6-pit-floor-dirt', url: `${BASE}/E-pit-bottom-dirt.png` },
  pitFloorMetal: { key: 'aw6-pit-floor-metal', url: `${BASE}/E-pit-bottom-metal.png` },
} as const

/** Display size for Manus honey jars ≈ old 18×22 pickups. */
export const AW6_JAR_DISPLAY = { w: 18, h: 22 } as const
/** Display size for Manus coin frames ≈ old ~24×24 on-road size. */
export const AW6_COIN_DISPLAY = { w: 24, h: 24 } as const

/** Prefer Manus mall décor over low-res c2-prop-* when present. */
export const AW6_MALL_PROP: Record<string, string> = {
  'c2-prop-bench': AW6.bench.key,
  'c2-prop-plant': AW6.plant.key,
  'c2-prop-trash': AW6.bin.key,
  'c2-prop-barrier': AW6.railing.key,
  // Tiny c2 cart placeholder → bin (no Manus cart in art-props-3).
  'c2-prop-cart': AW6.bin.key,
}

export function preloadPropArt6(scene: Phaser.Scene) {
  const load = scene.load
  const img = (spec: { key: string; url: string; fw?: number; fh?: number }) => {
    if (scene.textures.exists(spec.key)) return
    if (spec.fw && spec.fh) load.spritesheet(spec.key, spec.url, { frameWidth: spec.fw, frameHeight: spec.fh })
    else load.image(spec.key, spec.url)
  }
  for (const spec of Object.values(AW6)) img(spec)
}

function nearestDraw(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh)
}

/** After load: bake jars to old 18×22; remake coin-spin anim onto Manus sheet. */
export function bindArtProps6Pickups(scene: Phaser.Scene) {
  const aliasStillScaled = (from: string, to: string, dw: number, dh: number) => {
    if (!scene.textures.exists(from)) return
    const src = scene.textures.get(from).getSourceImage() as CanvasImageSource
    const w = (src as { width: number }).width | 0
    const h = (src as { height: number }).height | 0
    if (w < 2 || h < 2) return
    const canvas = document.createElement('canvas')
    canvas.width = dw
    canvas.height = dh
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, dw, dh)
    nearestDraw(ctx, src, 0, 0, w, h, 0, 0, dw, dh)
    if (scene.textures.exists(to)) scene.textures.remove(to)
    scene.textures.addCanvas(to, canvas)
    scene.textures.get(to).setFilter(Phaser.Textures.FilterMode.NEAREST)
  }
  aliasStillScaled(AW6.realHoney.key, 'cs-jar-real', AW6_JAR_DISPLAY.w, AW6_JAR_DISPLAY.h)
  aliasStillScaled(AW6.fakeHoney.key, 'cs-jar-fake', AW6_JAR_DISPLAY.w, AW6_JAR_DISPLAY.h)

  // Bake opaque warehouse wall (source has ~25% clear pixels that leaked purple sky).
  if (scene.textures.exists(AW6.wall.key)) {
    const src = scene.textures.get(AW6.wall.key).getSourceImage() as CanvasImageSource
    const w = (src as { width: number }).width | 0
    const h = (src as { height: number }).height | 0
    if (w >= 2 && h >= 2) {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#1a2430'
      ctx.fillRect(0, 0, w, h)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(src, 0, 0)
      if (scene.textures.exists(AW6.wall.key)) scene.textures.remove(AW6.wall.key)
      scene.textures.addCanvas(AW6.wall.key, canvas)
      scene.textures.get(AW6.wall.key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
  }

  // Cool steel tint bake for metal pit tiles (source art reads too red/dirt).
  for (const key of [AW6.pitFloorMetal.key, AW6.pitWallMetal.key]) {
    if (!scene.textures.exists(key)) continue
    const src = scene.textures.get(key).getSourceImage() as CanvasImageSource
    const w = (src as { width: number }).width | 0
    const h = (src as { height: number }).height | 0
    if (w < 2 || h < 2) continue
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#2a3540'
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(src, 0, 0)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = 'rgba(160,180,200,0.45)'
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
    scene.textures.remove(key)
    scene.textures.addCanvas(key, canvas)
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
  }

  const coinKey = AW6.coinSpin.key
  if (!scene.textures.exists(coinKey)) return
  const frames = 4
  const remake = (key: string) => {
    if (scene.anims.exists(key)) scene.anims.remove(key)
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(coinKey, { start: 0, end: frames - 1 }),
      frameRate: 12,
      repeat: -1,
    })
  }
  remake('fxa-coin-spin')
  remake('fxa-coin-spin-loop')
}

/** Keep coin world hitbox ~old radius 14 after setDisplaySize on larger Manus frames. */
export function applyAw6CoinDisplay(spr: Phaser.Physics.Arcade.Sprite) {
  if (!spr.texture || spr.texture.key !== AW6.coinSpin.key) return
  spr.setDisplaySize(AW6_COIN_DISPLAY.w, AW6_COIN_DISPLAY.h)
  const body = spr.body as Phaser.Physics.Arcade.Body | null
  if (!body) return
  const r = 14 / Math.max(0.01, spr.scaleX)
  body.setCircle(r, (spr.width - r * 2) / 2, (spr.height - r * 2) / 2)
}

/** Map c2 prop key → Manus aw6 key when loaded. */
export function aw6MallPropKey(scene: Phaser.Scene, c2key: string): string {
  const alt = AW6_MALL_PROP[c2key]
  if (alt && scene.textures.exists(alt)) return alt
  return c2key
}

/** Factory / tower / mall themes use metal pit tiles; outdoor / dirt stages use dirt. */
export function pitThemeIsMetal(flags: {
  mall: boolean
  exhibit: boolean
  lab: boolean
  vault: boolean
  rainTower: boolean
  tower: boolean
  depot: boolean
}): boolean {
  return flags.mall || flags.exhibit || flags.lab || flags.vault || flags.rainTower || flags.tower || flags.depot
}
