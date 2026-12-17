/**
 * art-wire-4: Manus minigame sheets (art-flag-1 / art-mini-1).
 * Load helpers only — gameplay numbers stay untouched.
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'

export type SheetSpec = { key: string; url: string; fw: number; fh: number }

/** Flag race (art-flag-1). */
export const FLAG_ART = {
  bg: { key: 'aw4-flag-bg', url: '/art/minigames/art-flag-1/forest-stage.png' },
  mama: {
    key: 'aw4-flag-mama',
    url: '/art/minigames/art-flag-1/coffee-mama.png',
    fw: 256,
    fh: 320,
  },
  lunbo: { key: 'aw4-flag-lunbo', url: '/art/minigames/art-flag-1/lunbo.png', fw: 256, fh: 352 },
  kibobo: { key: 'aw4-flag-kibobo', url: '/art/minigames/art-flag-1/kibobo.png', fw: 256, fh: 352 },
} as const

/** Mama frames: 待機 / 張口 / 舉紅 / 舉藍 / 紅藍同舉 */
export function flagMamaFrame(red: boolean, blue: boolean, shouting: boolean): number {
  if (red && blue) return 4
  if (red) return 2
  if (blue) return 3
  return shouting ? 1 : 0
}

/** Player frames: 雙低 / 紅起藍低 / 紅低藍起 / 雙起 / 開心 / 尷尬.
 * fix-play-7: never let mood frames hide independent flag state. */
export function flagPlayerFrame(red: boolean, blue: boolean, _mood: 'none' | 'ok' | 'bad' = 'none'): number {
  if (red && blue) return 3
  if (red) return 1
  if (blue) return 2
  return 0
}

export const QUIZ_ART = {
  bg: { key: 'aw4-quiz-bg', url: '/art/minigames/art-mini-1/quiz/quiz-stage.png' },
  host: { key: 'aw4-quiz-host', url: '/art/minigames/art-mini-1/quiz/host.png', fw: 256, fh: 320 },
  judgeH: {
    key: 'aw4-quiz-judge-huihui',
    url: '/art/minigames/art-mini-1/quiz/judge-huihui.png',
    fw: 256,
    fh: 320,
  },
  judgeG: {
    key: 'aw4-quiz-judge-guard',
    url: '/art/minigames/art-mini-1/quiz/judge-guard.png',
    fw: 256,
    fh: 320,
  },
  judgeD: {
    key: 'aw4-quiz-judge-denim',
    url: '/art/minigames/art-mini-1/quiz/judge-denim.png',
    fw: 256,
    fh: 320,
  },
  deskL: {
    key: 'aw4-quiz-desk-lunbo',
    url: '/art/minigames/art-mini-1/quiz/desk-lunbo.png',
    fw: 256,
    fh: 256,
  },
  deskK: {
    key: 'aw4-quiz-desk-kibobo',
    url: '/art/minigames/art-mini-1/quiz/desk-kibobo.png',
    fw: 256,
    fh: 256,
  },
} as const

/** Legacy Manus mountain bg when mini2 bike art is missing. */
const BIKE_BG_FALLBACK = {
  key: 'aw4-bike-bg',
  url: '/art/minigames/art-mini-1/bike/bike-mountain.png',
} as const

export const BIKE_ART = {
  /** bike-climb-1: mini2 uphill road; mountain via bgFallback if load fails. */
  bg: { key: 'm2-bike-bg', url: '/art/mini2/bike-bg.jpg' },
  bgFallback: BIKE_BG_FALLBACK,
  lunbo: {
    key: 'aw4-bike-lunbo',
    url: '/art/minigames/art-mini-1/bike/bike-lunbo.png',
    fw: 320,
    fh: 240,
  },
  kibobo: {
    key: 'aw4-bike-kibobo',
    url: '/art/minigames/art-mini-1/bike/bike-kibobo.png',
    fw: 320,
    fh: 240,
  },
  pupu: { key: 'aw4-bike-pupu', url: '/art/minigames/art-mini-1/bike/bike-pupu.png', fw: 320, fh: 240 },
} as const

export const WAFFLE_ART = {
  iron: {
    key: 'aw4-waffle-iron',
    url: '/art/minigames/art-mini-1/waffle/waffle-iron.png',
    fw: 256,
    fh: 256,
  },
  bottle: {
    key: 'aw4-waffle-bottle',
    url: '/art/minigames/art-mini-1/waffle/batter-bottle.png',
    fw: 256,
    fh: 256,
  },
  done: { key: 'aw4-waffle-done', url: '/art/minigames/art-mini-1/waffle/waffle-done.png' },
  uncle: {
    key: 'aw4-waffle-uncle',
    url: '/art/minigames/art-mini-1/waffle/waffle-uncle.png',
    fw: 256,
    fh: 320,
  },
} as const

export const PHOTO_ART = {
  bg: { key: 'aw4-photo-bg', url: '/art/minigames/art-mini-1/photo/photo-background.png' },
  lunbo: {
    key: 'aw4-photo-lunbo',
    url: '/art/minigames/art-mini-1/photo/photo-lunbo.png',
    fw: 256,
    fh: 352,
  },
  kibobo: {
    key: 'aw4-photo-kibobo',
    url: '/art/minigames/art-mini-1/photo/photo-kibobo.png',
    fw: 256,
    fh: 352,
  },
  pupu: {
    key: 'aw4-photo-pupu',
    url: '/art/minigames/art-mini-1/photo/photo-pupu.png',
    fw: 256,
    fh: 352,
  },
} as const

export const SASHIMI_ART = {
  board: { key: 'aw4-sashimi-board', url: '/art/minigames/art-mini-1/sashimi/cutting-board.png' },
  knife: { key: 'aw4-sashimi-knife', url: '/art/minigames/art-mini-1/sashimi/knife.png' },
  swim: {
    key: 'aw4-sashimi-swim',
    url: '/art/minigames/art-mini-1/sashimi/salmon-swim.png',
    fw: 256,
    fh: 128,
  },
  halves: { key: 'aw4-sashimi-halves', url: '/art/minigames/art-mini-1/sashimi/salmon-halves.png' },
  slice: { key: 'aw4-sashimi-slice', url: '/art/minigames/art-mini-1/sashimi/sashimi-slice.png' },
  chef: {
    key: 'aw4-sashimi-chef',
    url: '/art/minigames/art-mini-1/sashimi/sashimi-chef.png',
    fw: 256,
    fh: 320,
  },
} as const

/** mini-art-2 — public/art/mini2 overlays (visual only). */
export const MINI2_ART = {
  pourBg: { key: 'm2-pour-bg', url: '/art/mini2/pour-bg.jpg' },
  pourMould: { key: 'm2-pour-mould', url: '/art/mini2/pour-mould.png' },
  pourBottle: { key: 'm2-pour-bottle', url: '/art/mini2/pour-bottle.png' },
  pourDone: { key: 'm2-pour-done', url: '/art/mini2/pour-waffle-done.png' },
  coffeeBg: { key: 'm2-coffee-bg', url: '/art/mini2/coffee-bg.jpg' },
  coffeeCup: { key: 'm2-coffee-cup', url: '/art/mini2/coffee-cup.png' },
  coffeeSpoon: { key: 'm2-coffee-spoon', url: '/art/mini2/coffee-spoon.png' },
  tiltBg: { key: 'm2-tilt-bg', url: '/art/mini2/tilt-bg.jpg' },
  tiltBoard: { key: 'm2-tilt-board', url: '/art/mini2/tilt-board.png' },
  tiltBall: { key: 'm2-tilt-ball', url: '/art/mini2/tilt-ball.png' },
  tiltGoal: { key: 'm2-tilt-goal', url: '/art/mini2/tilt-goal.png' },
  clawBg: { key: 'm2-claw-bg', url: '/art/mini2/claw-bg.jpg' },
  clawMachine: { key: 'm2-claw-machine', url: '/art/mini2/claw-machine.png' },
  clawHead: { key: 'm2-claw-head', url: '/art/mini2/claw-head.png' },
  clawPrizeBear: { key: 'm2-claw-prize-bear', url: '/art/mini2/claw-prize-bear.png' },
  clawPrizeFish: { key: 'm2-claw-prize-fish', url: '/art/mini2/claw-prize-fish.png' },
  clawPrizeHoney: { key: 'm2-claw-prize-honey', url: '/art/mini2/claw-prize-honey.png' },
  clawPrizePile: { key: 'm2-claw-prize-pile', url: '/art/mini2/claw-prize-pile.png' },
  fireBg: { key: 'm2-fire-bg', url: '/art/mini2/fire-bg.jpg' },
  fireStove: { key: 'm2-fire-stove', url: '/art/mini2/fire-stove.png' },
  fireWok: { key: 'm2-fire-wok', url: '/art/mini2/fire-wok.png' },
  memoryBg: { key: 'm2-memory-bg', url: '/art/mini2/memory-bg.jpg' },
  cardBack: { key: 'm2-card-back', url: '/art/mini2/card-back.png' },
  cardFront: { key: 'm2-card-front', url: '/art/mini2/card-front.png' },
} as const

export function preloadMini2Art(scene: Phaser.Scene) {
  for (const spec of Object.values(MINI2_ART)) {
    if (!scene.textures.exists(spec.key)) scene.load.image(spec.key, spec.url)
  }
}

/** Pixel-art nearest on all mini2 textures after Boot load. */
export function applyMini2Nearest(scene: Phaser.Scene) {
  for (const spec of Object.values(MINI2_ART)) {
    if (scene.textures.exists(spec.key)) {
      scene.textures.get(spec.key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
  }
}

/** CSS-like object-fit: cover for minigame BGs. */
export function addMgBgCover(
  scene: Phaser.Scene,
  key: string,
  url: string,
  depth = 0,
): Phaser.GameObjects.Image {
  ensureMgImage(scene, key, url)
  const blank = ensureBlank(scene)
  const ready = scene.textures.exists(key)
  const img = scene.add
    .image(GAME_W / 2, GAME_H / 2, ready ? key : blank)
    .setDepth(depth)
    .setScrollFactor(0)
  const apply = () => {
    if (!img.active || !scene.textures.exists(key)) return
    const src = scene.textures.get(key).getSourceImage() as HTMLImageElement
    const tw = Math.max(1, src.width || 1)
    const th = Math.max(1, src.height || 1)
    const scale = Math.max(GAME_W / tw, GAME_H / th)
    img.setTexture(key).setScale(scale).setVisible(true)
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
  }
  if (ready) apply()
  else {
    img.setVisible(false)
    scene.load.once(`filecomplete-image-${key}`, apply)
    scene.load.once(Phaser.Loader.Events.COMPLETE, apply)
  }
  return img
}

export function ensureMgImage(scene: Phaser.Scene, key: string, url: string) {
  if (scene.textures.exists(key)) return
  scene.load.image(key, url)
  scene.load.start()
}

export function ensureMgSheet(scene: Phaser.Scene, key: string, url: string, fw: number, fh: number) {
  if (scene.textures.exists(key)) return
  scene.load.spritesheet(key, url, { frameWidth: fw, frameHeight: fh })
  scene.load.start()
}

/** Full-bleed minigame background fitted to 640×360. */
export function addMgBg(
  scene: Phaser.Scene,
  key: string,
  url: string,
  depth = 0,
): Phaser.GameObjects.Image {
  ensureMgImage(scene, key, url)
  const blank = ensureBlank(scene)
  const ready = scene.textures.exists(key)
  const img = scene.add
    .image(GAME_W / 2, GAME_H / 2, ready ? key : blank)
    .setDisplaySize(GAME_W, GAME_H)
    .setDepth(depth)
    .setScrollFactor(0)
  if (!ready) {
    img.setVisible(false)
    const onDone = () => {
      if (!img.active) return
      if (scene.textures.exists(key)) {
        img.setTexture(key).setDisplaySize(GAME_W, GAME_H).setVisible(true)
      }
    }
    scene.load.once(`filecomplete-image-${key}`, onDone)
    scene.load.once(Phaser.Loader.Events.COMPLETE, onDone)
  }
  return img
}

/**
 * art-wire-8: full-bleed BG under minigame objects; soften the dim curtain to 0.25
 * once the texture is available so the art shows through (fallback keeps original dim).
 */
export function wireMgBackdrop(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  key: string,
  url: string,
): Phaser.GameObjects.Image {
  const bg = addMgBg(scene, key, url, 0)
  const dim = root.list[0] as Phaser.GameObjects.Rectangle | undefined
  const soften = () => {
    if (!scene.textures.exists(key)) return
    if (dim && typeof dim.setFillStyle === 'function') dim.setFillStyle(0x0c0806, 0.25)
  }
  soften()
  scene.load.once(`filecomplete-image-${key}`, soften)
  scene.load.once(Phaser.Loader.Events.COMPLETE, soften)
  // Insert just above the dim rectangle (index 0), under title/game objects.
  root.addAt(bg, Math.min(1, root.list.length))
  return bg
}

/** Bike-climb parallax size: wider than the view so left-drift never shows a black edge. */
export const BIKE_BG_ASPECT = 720 / 1280
export const BIKE_BG_DISPLAY_W = GAME_W * 1.4
export const BIKE_BG_DISPLAY_H = BIKE_BG_DISPLAY_W * BIKE_BG_ASPECT
export const BIKE_BG_MAX_DRIFT = BIKE_BG_DISPLAY_W - GAME_W

/** Apply wide bottom-left layout used by primary + mountain fallback. */
export function layoutBikeClimbBg(img: Phaser.GameObjects.Image, opts?: { keepX?: boolean }) {
  const x = opts?.keepX ? img.x : 0
  img
    .setDisplaySize(BIKE_BG_DISPLAY_W, BIKE_BG_DISPLAY_H)
    .setOrigin(0, 1)
    .setPosition(x, GAME_H)
    .setVisible(true)
}

/** Bike-climb background: mini2 JPG first, Manus mountain if load fails. */
export function addBikeClimbBg(scene: Phaser.Scene, depth = 0): Phaser.GameObjects.Image {
  const primary = BIKE_ART.bg
  const fb = BIKE_ART.bgFallback
  ensureMgImage(scene, primary.key, primary.url)
  const blank = ensureBlank(scene)
  const ready = scene.textures.exists(primary.key)
  const img = scene.add
    .image(0, GAME_H, ready ? primary.key : blank)
    .setDepth(depth)
    .setScrollFactor(0)
  layoutBikeClimbBg(img)
  if (ready) {
    scene.textures.get(primary.key).setFilter(Phaser.Textures.FilterMode.LINEAR)
  } else {
    img.setVisible(false)
  }
  const applyPrimary = () => {
    if (!img.active || !scene.textures.exists(primary.key)) return
    img.setTexture(primary.key)
    layoutBikeClimbBg(img, { keepX: true })
    scene.textures.get(primary.key).setFilter(Phaser.Textures.FilterMode.LINEAR)
  }
  const useFallback = () => {
    if (scene.textures.exists(primary.key)) return
    if (!scene.textures.exists(fb.key)) ensureMgImage(scene, fb.key, fb.url)
    const applyFb = () => {
      if (!img.active || !scene.textures.exists(fb.key)) return
      img.setTexture(fb.key)
      layoutBikeClimbBg(img, { keepX: true })
    }
    if (scene.textures.exists(fb.key)) applyFb()
    else {
      scene.load.once(`filecomplete-image-${fb.key}`, applyFb)
      scene.load.once(Phaser.Loader.Events.COMPLETE, applyFb)
    }
  }
  scene.load.once(`filecomplete-image-${primary.key}`, applyPrimary)
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    if (scene.textures.exists(primary.key)) applyPrimary()
    else useFallback()
  })
  scene.load.once(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: { key?: string }) => {
    if (file.key === primary.key) useFallback()
  })
  return img
}

function ensureBlank(scene: Phaser.Scene): string {
  if (!scene.textures.exists('__aw4_blank')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false)
    g.fillStyle(0x000000, 0).fillRect(0, 0, 2, 2)
    g.generateTexture('__aw4_blank', 2, 2)
    g.destroy()
  }
  return '__aw4_blank'
}

/**
 * Sprite from a sheet; display height drives width by frame aspect.
 * Falls back to invisible blank until load completes.
 */
export function addMgSheetSprite(
  scene: Phaser.Scene,
  key: string,
  url: string,
  fw: number,
  fh: number,
  x: number,
  y: number,
  displayH: number,
  frame = 0,
): Phaser.GameObjects.Image {
  ensureMgSheet(scene, key, url, fw, fh)
  const blank = ensureBlank(scene)
  const ready = scene.textures.exists(key)
  const aspect = fw / fh
  const dw = displayH * aspect
  const img = scene.add
    .image(x, y, ready ? key : blank, ready ? frame : undefined)
    .setDisplaySize(dw, displayH)
    .setOrigin(0.5, 1)
    .setScrollFactor(0)
  if (!ready) {
    img.setVisible(false)
    const onDone = () => {
      if (!img.active) return
      if (scene.textures.exists(key)) {
        img.setTexture(key, frame).setDisplaySize(dw, displayH).setVisible(true)
      }
    }
    scene.load.once(`filecomplete-spritesheet-${key}`, onDone)
    scene.load.once(Phaser.Loader.Events.COMPLETE, onDone)
  }
  return img
}

export function setSheetFrame(img: Phaser.GameObjects.Image, frame: number, displayH?: number) {
  if (!img.texture || img.texture.key.startsWith('__')) return
  try {
    img.setFrame(frame)
    // setFrame can reset size from the native frame — re-assert display height.
    if (displayH && displayH > 0) {
      const fr = img.frame
      const aspect = (fr?.realWidth || fr?.width || 1) / (fr?.realHeight || fr?.height || 1)
      img.setDisplaySize(displayH * aspect, displayH)
    }
  } catch {
    /* frame out of range while loading */
  }
}

/**
 * fix-play-9d: strip painted hand-flags / poles from a bearer sheet so discrete
 * flag-red / flag-blue are the only flags on screen (no double set).
 * Flood-fill from saturated red/blue seeds in the side zones (keeps hoodie/skin).
 */
export function ensureBareFlagSheet(
  scene: Phaser.Scene,
  srcKey: string,
  fw: number,
  fh: number,
): string {
  // bump suffix when strip rules change so stale canvas sheets are not reused
  const bareKey = `${srcKey}-bare-v2`
  if (scene.textures.exists(bareKey)) return bareKey
  if (!scene.textures.exists(srcKey)) return srcKey
  const src = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const totalW = (src as HTMLImageElement).width || fw
  const frames = Math.max(1, Math.round(totalW / fw))
  const canvas = document.createElement('canvas')
  canvas.width = fw * frames
  canvas.height = fh
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(src as CanvasImageSource, 0, 0)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  const idx = (x: number, y: number, x0: number) => ((y * canvas.width + (x0 + x)) << 2)

  const isFlagish = (r: number, g: number, b: number, a: number, y: number) => {
    if (a < 80) return false
    // Never eat orange hoodie / skin / white shirt.
    if (r > 190 && g > 70 && g < 180 && b < 100 && r - g > 30) return false // hoodie
    if (r > 160 && g > 110 && b > 80 && Math.abs(r - g) < 70) return false // skin
    if (r > 200 && g > 200 && b > 200) return false // shirt / laces
    // Saturated flag cloth only (not warm jersey tones).
    const blue = b > 150 && r < 100 && g < 140 && b - r > 60
    const red = r > 220 && g < 90 && b < 90 && r - g > 120
    // Dark poles only mid/lower side — never flood into hair.
    const dark = y >= 200 && Math.max(r, g, b) < 90
    return blue || red || dark
  }

  for (let fi = 0; fi < frames; fi++) {
    const x0 = fi * fw
    const seeds: Array<[number, number]> = []
    for (let y = 100; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        if (x >= 110 && x <= 145) continue
        const i = idx(x, y, x0)
        const r = d[i]!
        const g = d[i + 1]!
        const b = d[i + 2]!
        const a = d[i + 3]!
        if (a < 200) continue
        if ((b > 160 && r < 80 && g < 120) || (r > 220 && g < 80 && b < 80)) {
          seeds.push([x, y])
        }
      }
    }
    // Cap seed count for perf.
    const step = Math.max(1, Math.floor(seeds.length / 48))
    const q: Array<[number, number]> = []
    const seen = new Uint8Array(fw * fh)
    for (let s = 0; s < seeds.length; s += step) {
      const [sx, sy] = seeds[s]!
      const si = sy * fw + sx
      if (seen[si]) continue
      seen[si] = 1
      q.push([sx, sy])
    }
    while (q.length) {
      const [x, y] = q.pop()!
      const i = idx(x, y, x0)
      d[i + 3] = 0
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= fw || ny >= fh) continue
        // Hard torso core keep-out.
        if (nx >= 100 && nx <= 155 && ny >= 90 && ny <= 260) continue
        const si = ny * fw + nx
        if (seen[si]) continue
        const ni = idx(nx, ny, x0)
        if (!isFlagish(d[ni]!, d[ni + 1]!, d[ni + 2]!, d[ni + 3]!, ny)) continue
        seen[si] = 1
        q.push([nx, ny])
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  if (scene.textures.exists(bareKey)) scene.textures.remove(bareKey)
  const tex = scene.textures.addCanvas(bareKey, canvas)
  if (!tex) return srcKey
  // Numeric frame indices so setTexture(key, 0) / setFrame(n) resolve correctly.
  // (String-only frames left the GO on __BASE = full strip → character looked tiny.)
  for (let i = 0; i < frames; i++) {
    const name = String(i)
    if (tex.has(name)) tex.remove(name)
    // Phaser accepts numeric frame names via add(); keep string remove for safety.
    tex.add(name, 0, i * fw, 0, fw, fh)
  }
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
  return bareKey
}

export function addMgImageFit(
  scene: Phaser.Scene,
  key: string,
  url: string,
  x: number,
  y: number,
  displayH: number,
  originY = 1,
): Phaser.GameObjects.Image {
  ensureMgImage(scene, key, url)
  const blank = ensureBlank(scene)
  const ready = scene.textures.exists(key)
  const img = scene.add
    .image(x, y, ready ? key : blank)
    .setOrigin(0.5, originY)
    .setScrollFactor(0)
  const apply = () => {
    if (!img.active || !scene.textures.exists(key)) return
    const tex = scene.textures.get(key).getSourceImage() as HTMLImageElement
    const aspect = (tex.width || 1) / (tex.height || 1)
    img.setTexture(key).setDisplaySize(displayH * aspect, displayH).setVisible(true)
  }
  if (ready) apply()
  else {
    img.setVisible(false)
    scene.load.once(`filecomplete-image-${key}`, apply)
    scene.load.once(Phaser.Loader.Events.COMPLETE, apply)
  }
  return img
}

/** art-wire-8 follow-up: semi-transparent rounded pill behind seg/hint text (layout unchanged). */
export function paintTextPill(g: Phaser.GameObjects.Graphics, text: Phaser.GameObjects.Text, pad = 6) {
  g.clear()
  if (!text.visible || !text.active || !text.text) return
  const w = text.width
  const h = text.height
  if (w <= 0 || h <= 0) return
  const left = text.x - w * text.originX - pad
  const top = text.y - h * text.originY - pad
  g.fillStyle(0x000000, 0.45)
  g.fillRoundedRect(left, top, w + pad * 2, h + pad * 2, 6)
}

/** Insert a pill graphic behind `text` inside `root`; refreshes on every setText. */
export function attachTextPill(
  scene: Phaser.Scene,
  text: Phaser.GameObjects.Text,
  root: Phaser.GameObjects.Container,
  pad = 6,
): Phaser.GameObjects.Graphics {
  const bg = scene.add.graphics()
  const i = root.list.indexOf(text)
  if (i >= 0) root.addAt(bg, i)
  else root.add(bg)
  const refresh = () => paintTextPill(bg, text, pad)
  const prev = text.setText.bind(text)
  text.setText = ((value: string | string[]) => {
    const out = prev(value)
    refresh()
    return out
  }) as typeof text.setText
  const prevY = text.setY.bind(text)
  text.setY = ((y: number) => {
    const out = prevY(y)
    refresh()
    return out
  }) as typeof text.setY
  const prevPos = text.setPosition.bind(text)
  text.setPosition = ((x: number, y?: number) => {
    const out = prevPos(x, y as number)
    refresh()
    return out
  }) as typeof text.setPosition
  refresh()
  return bg
}
