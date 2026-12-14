import Phaser from 'phaser'
import hdProps from '../../data/props-hd.json'
import { markHd } from './heroAnims'

/**
 * Hand-pixelled PNGs that replace procedural paints (scripts/art/*.py).
 * Loaded in BootScene as `ovr-<key>`, then copied over the runtime key after
 * the procedural register* passes so every caller keeps using the same key.
 *
 * props-art-1: items2 / props2 / loading/bee — scaled to prior display size
 * (bottom-center aligned, nearest), aspect preserved.
 *
 * H-xx texture map (hazards.json → runtime key):
 *   H-03 swingBlade     → hazard-swing
 *   H-04 fallingObject  → hazard-falling-rock
 *   H-06 movingPlatform → platform-moving (stage movers also use blk-wood → same art)
 *   H-07 crumble        → platform-crumble (3f sheet)
 *   H-09 ceilingCrusher → hazard-crusher
 *   H-02 spikes         → blk-spike
 */
export const ART_OVERRIDES: Record<string, string> = {
  'fx-salmon-shot': '/art/items/salmon-roe.png',
  'fx-fish-bullet': '/art/items/fish-bubble.png',
  'fx-rock': '/art/items/rock.png',
  'pickup-power': '/art/items/power-salmon.png',
  // props-art-1 food / hazards
  'pickup-sushi': '/art/items2/sushi-salmon.png',
  'pickup-sushi-deluxe': '/art/items2/sushi-boat.png',
  'hazard-durian': '/art/items2/hazard-durian.png',
  'hazard-crusher': '/art/items2/hazard-crusher.png',
  // H-03 / H-04 / H-06
  'hazard-swing': '/art/items2/hazard-swing.png',
  'hazard-falling-rock': '/art/items2/hazard-falling-rock.png',
  'platform-moving': '/art/items2/platform-moving.png',
  'blk-wood': '/art/items2/platform-moving.png',
  'blk-spike': '/art/props2/spike-block.png',
  // Weapons
  'prop-sword': '/art/props2/weapon-sword.png',
  'prop-fan': '/art/props2/weapon-fan.png',
  fan3d: '/art/props2/weapon-fan.png',
  'prop-enemy-knife': '/art/props2/enemy-knife.png',
  'prop-enemy-spear': '/art/props2/enemy-spear.png',
  'prop-enemy-club': '/art/props2/enemy-club.png',
  // Breakables / cutscene (unchanged paths)
  'prop-break-lantern': '/art/props/lantern.png',
  'prop-break-pot': '/art/props/honey-pot.png',
  crate3d: '/art/props/crate3d.png',
  chest3d: '/art/props/chest3d.png',
  pot3d: '/art/props/pot3d.png',
  'prop-lantern3d': '/art/props/lantern3d.png',
  'cs-jar-fake': '/art/items/jar-fake.png',
  'cs-jar-real': '/art/items/jar-real.png',
  'cs-note': '/art/items/note.png',
  'cs-picnic': '/art/props/picnic-blanket.png',
  'cs-cart': '/art/props/coffee-cart.png',
  'cs-mama': '/art/props/mama.png',
  'cs-mama-offer': '/art/props/mama-offer.png',
  'cs-keeper2': '/art/props/keeper2.png',
  'cs-keeper3': '/art/props/keeper3.png',
  'cs-keeper4': '/art/props/keeper4.png',
  'cs-keeper5': '/art/props/keeper5.png',
  goal3d: '/art/props/honey-tree.png',
  'prop-tent': '/art/props/camp-tent.png',
  'prop-shrine': '/art/props/camp-shrine.png',
  'deco-stump-a': '/art/props/stump-a.png',
  'deco-stump-b': '/art/props/stump-b.png',
  'deco-rock-a': '/art/props/rock-a.png',
  'deco-rock-b': '/art/props/rock-b.png',
  'deco-rock-c': '/art/props/rock-c.png',
  'deco-mushrooms': '/art/props/mushrooms.png',
  'deco-grass-a': '/art/props/grass-a.png',
  'deco-grass-c': '/art/props/grass-c.png',
  'deco-fern-b': '/art/props/fern-b.png',
  'deco-fence': '/art/props/fence.png',
  'deco-sign-post': '/art/props/sign-post.png',
  'deco-billboard': '/art/props/billboard.png',
  'deco-stone-altar': '/art/props/stone-altar.png',
  'deco-far-trunks': '/art/props/far-trunks.png',
  's2-bark-ground': '/art/props/s2-bark-ground.png',
  's2-bark-platform': '/art/props/s2-bark-platform.png',
  's2-bark-wall': '/art/props/s2-bark-wall.png',
  's2-honeycomb-wall': '/art/props/s2-honeycomb-wall.png',
  's2-mushroom-shelf': '/art/props/s2-mushroom-shelf.png',
  's2-triangle-mark': '/art/props/s2-triangle-mark.png',
  's2-vine-a': '/art/props/s2-vine-a.png',
  's2-vine-b': '/art/props/s2-vine-b.png',
  's2-hive': '/art/props/s2-hive.png',
  's2-hive-broken': '/art/props/s2-hive-broken.png',
  's2-canopy-mid': '/art/props/s2-canopy-mid.png',
  's2-canopy-front': '/art/props/s2-canopy-front.png',
  's2-vine-lattice': '/art/props/s2-vine-lattice.png',
  's3-lantern-on': '/art/props/s3-lantern-on.png',
  's3-lantern-off': '/art/props/s3-lantern-off.png',
  's3-wok-stall': '/art/props/s3-wok-stall.png',
  's3-steam': '/art/props/s3-steam.png',
  's3-sashimi': '/art/props/s3-sashimi.png',
  's3-lobster': '/art/props/s3-lobster.png',
  's3-stall': '/art/props/s3-stall.png',
  's3-stall-broken': '/art/props/s3-stall-broken.png',
  's3-knife': '/art/props/s3-knife.png',
  's3-feather': '/art/props/s3-feather.png',
  's3-market-mid': '/art/props/s3-market-mid.png',
  's3-hotspring-rock': '/art/props/s3-hotspring-rock.png',
  's3-wood-bridge': '/art/props/s3-wood-bridge.png',
  's3-market-ground': '/art/props/s3-market-ground.png',
  's6-dome': '/art/props/s6-dome.png',
  's6-robotarm': '/art/props/s6-robotarm.png',
  's6-debris': '/art/props/s6-debris.png',
  's6-drone': '/art/props/s6-drone.png',
  's6-cage': '/art/props/s6-cage.png',
  's6-shop-a': '/art/props/s6-shop-a.png',
  's6-shop-b': '/art/props/s6-shop-b.png',
  's6-shop-c': '/art/props/s6-shop-c.png',
  's6-factory-wall': '/art/props/s6-factory-wall.png',
  's6-conveyor': '/art/props/s6-conveyor.png',
  's6-boxstack': '/art/props/s6-boxstack.png',
}

/** Logical display sizes for keys that may not exist yet when applying (procedural defaults). */
const FALLBACK_DISPLAY: Record<string, [number, number]> = {
  'pickup-sushi': [18, 22],
  'pickup-sushi-deluxe': [40, 18],
  'hazard-durian': [18, 22],
  'hazard-crusher': [40, 50],
  'hazard-swing': [24, 48],
  'hazard-falling-rock': [22, 22],
  'platform-moving': [64, 8],
  'blk-wood': [16, 8],
  'blk-spike': [16, 24],
  'prop-sword': [72, 18],
  'prop-fan': [24, 28],
  fan3d: [24, 28],
  'prop-enemy-knife': [28, 12],
  'prop-enemy-spear': [28, 12],
  'prop-enemy-club': [36, 14],
  'prop-campfire': [24, 22],
  'prop-owl': [24, 28],
  'fx-ambient-bee': [18, 16],
  'fx-ambient-bird': [22, 12],
  'fx-ambient-butterfly': [22, 16],
  'platform-crumble': [48, 12],
}

/**
 * props-art-1 keys: scale PNG down to prior in-game display size (bottom-center).
 * All other ART_OVERRIDES keep full source resolution + hdProps markHd (ui-kit / prior).
 */
const FIT_TO_DISPLAY = new Set([
  'pickup-sushi',
  'pickup-sushi-deluxe',
  'hazard-durian',
  'hazard-crusher',
  'hazard-swing',
  'hazard-falling-rock',
  'platform-moving',
  'blk-wood',
  'blk-spike',
  'prop-sword',
  'prop-fan',
  'fan3d',
  'prop-enemy-knife',
  'prop-enemy-spear',
  'prop-enemy-club',
])

/**
 * Enemy weapons in props2 are drawn on a diagonal (/). Rotate clockwise so the
 * baked texture matches the old horizontal procedural paints (handle left → tip right).
 */
const ROTATE_CW_DEG: Record<string, number> = {
  'prop-enemy-knife': 40,
  'prop-enemy-spear': 40,
  'prop-enemy-club': 40,
}

/** Campfire strip (props-art-1: 3×187×219 @ ~8fps). */
export const CAMP_FIRE_SHEET = 'ovr-prop-campfire'
export const CAMP_FIRE_ANIM = 'prop-campfire-burn'
export const HONEY_PAW_SHEET = 'fx-honey-paw'

/** H-07 crumble 3-frame strip. */
export const PLATFORM_CRUMBLE_SHEET = 'ovr-platform-crumble'
export const PLATFORM_CRUMBLE_KEY = 'platform-crumble'
export const PLATFORM_CRUMBLE_ANIM = 'platform-crumble-shake'
export const PLATFORM_CRUMBLE_BREAK = 'platform-crumble-break'

export const OWL_BLINK_ANIM = 'prop-owl-blink'

type SheetSpec = {
  ovrKey: string
  url: string
  fw: number
  fh: number
  runtimeKey: string
  animKey: string
  frames: number
  fps: number
  /** Optional static first-frame key for places that use Image not Sprite. */
  staticAlias?: string
  /** If set, create a one-shot anim on the last frame (e.g. crumble break). */
  breakAnimKey?: string
}

const PROP_SHEETS: SheetSpec[] = [
  {
    ovrKey: CAMP_FIRE_SHEET,
    url: '/art/props2/campfire-3f.png',
    fw: 187,
    fh: 219,
    runtimeKey: 'prop-campfire-sheet',
    animKey: CAMP_FIRE_ANIM,
    frames: 3,
    fps: 8,
    staticAlias: 'prop-campfire',
  },
  {
    ovrKey: 'ovr-critter-bird',
    url: '/art/props2/critter-bird-2f.png',
    fw: 264,
    fh: 224,
    runtimeKey: 'fx-ambient-bird',
    animKey: 'fx-ambient-bird-flap',
    frames: 2,
    fps: 8,
  },
  {
    ovrKey: 'ovr-critter-butterfly',
    url: '/art/props2/critter-butterfly-2f.png',
    fw: 282,
    fh: 258,
    runtimeKey: 'fx-ambient-butterfly',
    animKey: 'fx-ambient-butterfly-flap',
    frames: 2,
    fps: 8,
  },
  {
    ovrKey: 'ovr-critter-owl',
    url: '/art/props2/critter-owl-2f.png',
    fw: 269,
    fh: 257,
    runtimeKey: 'prop-owl',
    animKey: OWL_BLINK_ANIM,
    frames: 2,
    fps: 6,
  },
  {
    ovrKey: PLATFORM_CRUMBLE_SHEET,
    url: '/art/items2/platform-crumble-3f.png',
    fw: 250,
    fh: 141,
    runtimeKey: PLATFORM_CRUMBLE_KEY,
    animKey: PLATFORM_CRUMBLE_ANIM,
    frames: 3,
    fps: 6,
    breakAnimKey: PLATFORM_CRUMBLE_BREAK,
  },
]

export function preloadArtOverrides(scene: Phaser.Scene) {
  for (const [key, url] of Object.entries(ART_OVERRIDES)) scene.load.image(`ovr-${key}`, url)
  scene.load.image('ovr-fx-ambient-bee', '/art/loading/bee.png')
  for (const s of PROP_SHEETS) {
    scene.load.spritesheet(s.ovrKey, s.url, { frameWidth: s.fw, frameHeight: s.fh })
  }
  scene.load.spritesheet(HONEY_PAW_SHEET, '/art/fx/honey-paw.png', {
    frameWidth: 16,
    frameHeight: 16,
  })
}

/** Draw `src` into a canvas fitted into targetW×targetH (contain, bottom-center, nearest). */
function fitCanvas(
  img: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(targetW))
  canvas.height = Math.max(1, Math.round(targetH))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const scale = Math.min(canvas.width / sw, canvas.height / sh)
  const dw = Math.max(1, Math.round(sw * scale))
  const dh = Math.max(1, Math.round(sh * scale))
  const dx = Math.round((canvas.width - dw) / 2)
  const dy = canvas.height - dh // bottom align
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
  return canvas
}

/**
 * Rotate source CW then fit into target (bottom-center).
 * Avoids getImageData (GPU ReadPixels stalls during BootScene).
 */
function fitCanvasRotated(
  img: HTMLImageElement | HTMLCanvasElement,
  targetW: number,
  targetH: number,
  rotCwDeg: number,
) {
  const sw = img.width
  const sh = img.height
  const rad = (rotCwDeg * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const rw = Math.max(1, Math.ceil(sw * cos + sh * sin))
  const rh = Math.max(1, Math.ceil(sw * sin + sh * cos))
  const rot = document.createElement('canvas')
  rot.width = rw
  rot.height = rh
  const rctx = rot.getContext('2d')!
  rctx.imageSmoothingEnabled = false
  rctx.translate(rw / 2, rh / 2)
  rctx.rotate(rad)
  rctx.drawImage(img, -sw / 2, -sh / 2)
  // Diagonal art ≈√2 padded; inset ~18% to drop empty corners without pixel scan.
  const inset = Math.floor(Math.min(rw, rh) * 0.18)
  const cw = Math.max(1, rw - inset * 2)
  const ch = Math.max(1, rh - inset * 2)
  return fitCanvas(rot, inset, inset, cw, ch, targetW, targetH)
}

function targetSize(scene: Phaser.Scene, key: string): [number, number] {
  if (scene.textures.exists(key)) {
    const fr = scene.textures.getFrame(key)
    if (fr) return [fr.width || fr.cutWidth, fr.height || fr.cutHeight]
  }
  return FALLBACK_DISPLAY[key] ?? [32, 32]
}

/** Register a canvas as a numbered-frame spritesheet texture. */
function addCanvasSheet(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, fw: number, fh: number, frames: number) {
  if (scene.textures.exists(key)) scene.textures.remove(key)
  const tex = scene.textures.addCanvas(key, canvas)
  if (!tex) return null
  // Replace full-canvas __BASE usage with discrete frames for generateFrameNumbers.
  for (let i = 0; i < frames; i++) {
    const name = String(i)
    if (tex.has(name)) tex.remove(name)
    tex.add(name, 0, i * fw, 0, fw, fh)
  }
  markHd(tex, 1)
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
  return tex
}

export function applyArtOverrides(scene: Phaser.Scene): string[] {
  const done: string[] = []
  for (const key of Object.keys(ART_OVERRIDES)) {
    const src = `ovr-${key}`
    if (!scene.textures.exists(src)) {
      console.error(`[artOverrides] missing ${src}`)
      continue
    }
    const img = scene.textures.get(src).getSourceImage() as HTMLImageElement
    let canvas: HTMLCanvasElement
    if (FIT_TO_DISPLAY.has(key)) {
      const [tw, th] = targetSize(scene, key)
      const rot = ROTATE_CW_DEG[key]
      canvas = rot
        ? fitCanvasRotated(img, tw, th, rot)
        : fitCanvas(img, 0, 0, img.width, img.height, tw, th)
    } else {
      // Prior path: keep source pixels; markHd carries RES scale from props-hd.json.
      canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, 0)
    }
    if (scene.textures.exists(key)) scene.textures.remove(key)
    const tex = scene.textures.addCanvas(key, canvas)
    const name = ART_OVERRIDES[key]!.split('/').pop()!.replace(/\.png$/, '')
    if (tex) {
      markHd(tex, FIT_TO_DISPLAY.has(key) ? 1 : ((hdProps as Record<string, number>)[name] ?? 1))
      tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
    done.push(key)
  }
  // Bee ambient (single frame from loading/bee.png) — fit to prior bee display size.
  if (scene.textures.exists('ovr-fx-ambient-bee')) {
    const img = scene.textures.get('ovr-fx-ambient-bee').getSourceImage() as HTMLImageElement
    const [tw, th] = targetSize(scene, 'fx-ambient-bee')
    const canvas = fitCanvas(img, 0, 0, img.width, img.height, tw, th)
    if (scene.textures.exists('fx-ambient-bee')) scene.textures.remove('fx-ambient-bee')
    const tex = scene.textures.addCanvas('fx-ambient-bee', canvas)
    if (tex) {
      markHd(tex, 1)
      tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
    done.push('fx-ambient-bee')
  }
  done.push(...applyPropSheets(scene))
  applyHoneyPawSheet(scene)
  return done
}

function applyPropSheets(scene: Phaser.Scene): string[] {
  const done: string[] = []
  for (const s of PROP_SHEETS) {
    if (!scene.textures.exists(s.ovrKey)) {
      console.error(`[artOverrides] missing ${s.ovrKey}`)
      continue
    }
    const [tw, th] = targetSize(scene, s.staticAlias ?? s.runtimeKey)
    const sheet = document.createElement('canvas')
    sheet.width = tw * s.frames
    sheet.height = th
    const ctx = sheet.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    const srcImg = scene.textures.get(s.ovrKey).getSourceImage() as HTMLImageElement
    for (let i = 0; i < s.frames; i++) {
      const fr = scene.textures.getFrame(s.ovrKey, i)
      if (!fr) continue
      const cell = fitCanvas(srcImg, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, tw, th)
      ctx.drawImage(cell, i * tw, 0)
    }
    addCanvasSheet(scene, s.runtimeKey, sheet, tw, th, s.frames)

    if (s.staticAlias) {
      const cell = fitCanvas(srcImg, 0, 0, s.fw, s.fh, tw, th)
      if (scene.textures.exists(s.staticAlias)) scene.textures.remove(s.staticAlias)
      const t = scene.textures.addCanvas(s.staticAlias, cell)
      if (t) {
        markHd(t, 1)
        t.setFilter(Phaser.Textures.FilterMode.NEAREST)
      }
      done.push(s.staticAlias)
    }

    if (scene.anims.exists(s.animKey)) scene.anims.remove(s.animKey)
    // Owl: blink is one-shot frame1→0; campfire/critters loop.
    if (s.animKey === OWL_BLINK_ANIM) {
      scene.anims.create({
        key: s.animKey,
        frames: [
          { key: s.runtimeKey, frame: 1 },
          { key: s.runtimeKey, frame: 0 },
        ],
        frameRate: s.fps,
        repeat: 0,
      })
    } else if (s.breakAnimKey) {
      // H-07: shake uses frames 0–1; break snaps to frame 2.
      scene.anims.create({
        key: s.animKey,
        frames: scene.anims.generateFrameNumbers(s.runtimeKey, { start: 0, end: 1 }),
        frameRate: s.fps,
        repeat: -1,
      })
      if (scene.anims.exists(s.breakAnimKey)) scene.anims.remove(s.breakAnimKey)
      scene.anims.create({
        key: s.breakAnimKey,
        frames: [{ key: s.runtimeKey, frame: 2 }],
        frameRate: 1,
        repeat: 0,
      })
    } else {
      scene.anims.create({
        key: s.animKey,
        frames: scene.anims.generateFrameNumbers(s.runtimeKey, { start: 0, end: s.frames - 1 }),
        frameRate: s.fps,
        repeat: -1,
      })
    }
    done.push(s.runtimeKey)
  }
  return done
}

function applyHoneyPawSheet(scene: Phaser.Scene) {
  if (!scene.textures.exists(HONEY_PAW_SHEET)) {
    console.error(`[artOverrides] missing ${HONEY_PAW_SHEET}`)
    return
  }
  scene.textures.get(HONEY_PAW_SHEET).setFilter(Phaser.Textures.FilterMode.NEAREST)
}
