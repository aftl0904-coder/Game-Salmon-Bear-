/**
 * loading-light-1 B: honey pot + bees + flowers on the Boot loading poster.
 * Uses public/art/loading/* only — no invented substitute art when missing.
 */
import Phaser from 'phaser'
import { makeLitTexture } from './litSprite'

const HONEY_ART_ALL: ReadonlyArray<{ key: string; file: string; url: string }> = [
  { key: 'load-pot-empty', file: 'pot-empty.png', url: '/art/loading/pot-empty.png' },
  { key: 'load-pot-full', file: 'pot-full.png', url: '/art/loading/pot-full.png' },
  { key: 'load-bee', file: 'bee.png', url: '/art/loading/bee.png' },
  { key: 'load-flower-1', file: 'flower-1.png', url: '/art/loading/flower-1.png' },
  { key: 'load-flower-2', file: 'flower-2.png', url: '/art/loading/flower-2.png' },
  { key: 'load-flower-3', file: 'flower-3.png', url: '/art/loading/flower-3.png' },
  { key: 'load-sparkle', file: 'sparkle.png', url: '/art/loading/sparkle.png' },
  { key: 'load-bg-forest', file: 'bg-forest.jpg', url: '/art/loading/bg-forest.jpg' },
  { key: 'load-bg-forest', file: 'bg-forest.png', url: '/art/loading/bg-forest.png' },
]

declare const __LOADING_HONEY_FILES__: string[]

/** Only art files present on disk (vite injects the list — no 404s / no invented art). */
export const LOADING_HONEY_ART: ReadonlyArray<{ key: string; url: string }> = (() => {
  const present = typeof __LOADING_HONEY_FILES__ !== 'undefined' ? __LOADING_HONEY_FILES__ : []
  const out: { key: string; url: string }[] = []
  const seen = new Set<string>()
  for (const a of HONEY_ART_ALL) {
    if (!present.includes(a.file) || seen.has(a.key)) continue
    seen.add(a.key)
    out.push({ key: a.key, url: a.url })
  }
  return out
})()

const POT_DISP_H = 110
const FLOWER_DISP_H = 50
const BEE_DISP_H = 28
const BEE_COUNT = 3
const SHADOW_TINT = 0x1a0f2a

type FlowerSlot = {
  img: Phaser.GameObjects.Image
  shadow: Phaser.GameObjects.Image
  x: number
  y: number
  phase: number
}

type BeeActor = {
  img: Phaser.GameObjects.Image
  shadow: Phaser.GameObjects.Image
  drop: Phaser.GameObjects.Ellipse | null
  flowerIdx: number
  /** 0 fly→flower, 1 linger, 2 fly→pot, 3 drop */
  stage: number
  t: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  ctrlX: number
  ctrlY: number
  wingFrame: 0 | 1
  wingAcc: number
}

export type LoadingHoney = {
  root: Phaser.GameObjects.Container
  hasPot: boolean
  hasBees: boolean
  potBottomY: number
  /** Displayed progress (eased toward target). */
  displayProgress: number
  targetProgress: number
}

function softShadow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: string,
  w: number,
  h: number,
  alpha: number,
  off = 3,
): Phaser.GameObjects.Image {
  return scene.add
    .image(x + off, y + off, key)
    .setOrigin(0.5, 0.5)
    .setDisplaySize(w, h)
    .setTint(SHADOW_TINT)
    .setAlpha(alpha)
}

function quadBezier(
  t: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
): { x: number; y: number } {
  const u = 1 - t
  return {
    x: u * u * x0 + 2 * u * t * cx + t * t * x1,
    y: u * u * y0 + 2 * u * t * cy + t * t * y1,
  }
}

function ensureBeeSheet(scene: Phaser.Scene, srcKey: string): string | null {
  if (!scene.textures.exists(srcKey)) return null
  const sheetKey = `${srcKey}-sheet`
  if (scene.textures.exists(sheetKey)) return sheetKey
  const src = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const sw = (src as { width: number }).width | 0
  const sh = (src as { height: number }).height | 0
  if (sw < 4 || sh < 4) return null
  // 256×128 → 2 wing frames side by side
  const fw = Math.floor(sw / 2)
  const fh = sh
  scene.textures.addSpriteSheet(sheetKey, src as HTMLImageElement, {
    frameWidth: fw,
    frameHeight: fh,
  })
  return sheetKey
}

function ensureSparkleSheet(scene: Phaser.Scene, srcKey: string): string | null {
  if (!scene.textures.exists(srcKey)) return null
  const sheetKey = `${srcKey}-sheet`
  if (scene.textures.exists(sheetKey)) return sheetKey
  const src = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const sw = (src as { width: number }).width | 0
  const sh = (src as { height: number }).height | 0
  if (sw < 4 || sh < 4) return null
  const fw = Math.floor(sw / 2)
  scene.textures.addSpriteSheet(sheetKey, src as HTMLImageElement, {
    frameWidth: fw,
    frameHeight: sh,
  })
  return sheetKey
}

/**
 * Build pot / flowers / bees when art is present. Returns null only if root
 * could not be created (should not happen); hasPot/hasBees flag missing art.
 */
export function buildLoadingHoney(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
): LoadingHoney {
  const root = scene.add.container(0, 0).setDepth(25)
  const honey: LoadingHoney = {
    root,
    hasPot: false,
    hasBees: false,
    potBottomY: cy + POT_DISP_H / 2,
    displayProgress: 0,
    targetProgress: 0,
  }

  const emptyKey = 'load-pot-empty'
  const fullKey = 'load-pot-full'
  if (scene.textures.exists(emptyKey) && scene.textures.exists(fullKey)) {
    honey.hasPot = true
    const litEmpty = makeLitTexture(scene, emptyKey)
    const litFull = makeLitTexture(scene, fullKey)
    const emptySrc = scene.textures.get(emptyKey).getSourceImage() as { width: number; height: number }
    const aspect = (emptySrc.width || 1) / (emptySrc.height || 1)
    const potH = POT_DISP_H
    const potW = Math.round(potH * aspect)

    const potShadow = softShadow(scene, cx, cy, emptyKey, potW, potH, 0.28, 4)
    const potEmpty = scene.add.image(cx, cy, litEmpty).setOrigin(0.5, 0.5).setDisplaySize(potW, potH)
    const potFull = scene.add.image(cx, cy, litFull).setOrigin(0.5, 0.5).setDisplaySize(potW, potH)

    const maskGfx = scene.add.graphics().setVisible(false)
    const maskPadX = potW * 0.08
    const maskPadY = potH * 0.1
    const maskW = potW - maskPadX * 2
    const maskH = potH - maskPadY * 2
    const maskBottom = cy + potH / 2 - maskPadY
    const maskLeft = cx - maskW / 2
    // Start empty (height 0).
    maskGfx.fillStyle(0xffffff, 1)
    maskGfx.fillRect(maskLeft, maskBottom, maskW, 0)
    potFull.setMask(maskGfx.createGeometryMask())

    root.add([potShadow, potEmpty, potFull, maskGfx])
    ;(honey as LoadingHoney & { _maskGfx: Phaser.GameObjects.Graphics; _mask: {
      left: number
      bottom: number
      w: number
      maxH: number
    } })._maskGfx = maskGfx
    ;(honey as LoadingHoney & { _mask: { left: number; bottom: number; w: number; maxH: number } })._mask = {
      left: maskLeft,
      bottom: maskBottom,
      w: maskW,
      maxH: maskH,
    }
    honey.potBottomY = cy + potH / 2
  }

  // Flowers: left 1, right 2 — stay in clear band, clear of badges/cast/text.
  const flowerKeys = ['load-flower-1', 'load-flower-2', 'load-flower-3'] as const
  const flowerSlots: Array<{ x: number; y: number; key: string }> = [
    { x: cx - 78, y: cy + 8, key: flowerKeys[0] },
    { x: cx + 72, y: cy - 6, key: flowerKeys[1] },
    { x: cx + 88, y: cy + 28, key: flowerKeys[2] },
  ]
  const flowers: FlowerSlot[] = []
  flowerSlots.forEach((slot, i) => {
    if (!scene.textures.exists(slot.key)) return
    const lit = makeLitTexture(scene, slot.key)
    const src = scene.textures.get(slot.key).getSourceImage() as { width: number; height: number }
    const aspect = (src.width || 1) / (src.height || 1)
    const fh = FLOWER_DISP_H
    const fw = Math.round(fh * aspect)
    const shadow = softShadow(scene, slot.x, slot.y, slot.key, fw, fh, 0.25, 3)
    const img = scene.add.image(slot.x, slot.y, lit).setOrigin(0.5, 0.85).setDisplaySize(fw, fh)
    root.add([shadow, img])
    flowers.push({ img, shadow, x: slot.x, y: slot.y, phase: i * 1.7 })
  })
  ;(honey as LoadingHoney & { _flowers: FlowerSlot[] })._flowers = flowers

  const beeSheet = ensureBeeSheet(scene, 'load-bee')
  const sparkleSheet = ensureSparkleSheet(scene, 'load-sparkle')
  const bees: BeeActor[] = []
  if (beeSheet && flowers.length > 0) {
    honey.hasBees = true
    const beeSrc = scene.textures.get(beeSheet).get()
    const aspect = (beeSrc.width || 1) / (beeSrc.height || 1)
    const bh = BEE_DISP_H
    const bw = Math.round(bh * aspect)
    const mouth = { x: cx, y: cy - POT_DISP_H * 0.42 }

    for (let i = 0; i < BEE_COUNT; i++) {
      const fIdx = i % flowers.length
      const start = flowers[fIdx]!
      const img = scene.add
        .image(mouth.x, mouth.y, beeSheet, 0)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(bw, bh)
        .setDepth(29)
      const shadow = softShadow(scene, mouth.x, mouth.y, beeSheet, bw, bh, 0.2, 2)
      shadow.setFrame(0)
      root.add([shadow, img])
      const bee: BeeActor = {
        img,
        shadow,
        drop: null,
        flowerIdx: fIdx,
        stage: 0,
        t: 0,
        fromX: mouth.x,
        fromY: mouth.y,
        toX: start.x,
        toY: start.y - 18,
        ctrlX: (mouth.x + start.x) / 2,
        ctrlY: Math.min(mouth.y, start.y) - 40 - i * 8,
        wingFrame: 0,
        wingAcc: 0,
      }
      // Stagger start so bees don't sync.
      bee.t = -i * 0.55
      bees.push(bee)
    }
    ;(honey as LoadingHoney & { _bees: BeeActor[]; _mouth: { x: number; y: number }; _sparkleSheet: string | null })._bees =
      bees
    ;(honey as LoadingHoney & { _mouth: { x: number; y: number } })._mouth = mouth
    ;(honey as LoadingHoney & { _sparkleSheet: string | null })._sparkleSheet = sparkleSheet
    ;(honey as LoadingHoney & { _beeSize: { w: number; h: number } })._beeSize = { w: bw, h: bh }
  }

  return honey
}

export function setHoneyProgress(honey: LoadingHoney, p: number) {
  honey.targetProgress = Phaser.Math.Clamp(p, 0, 1)
}

function applyMaskHeight(honey: LoadingHoney, p: number) {
  const maskGfx = (honey as LoadingHoney & { _maskGfx?: Phaser.GameObjects.Graphics })._maskGfx
  const mask = (honey as LoadingHoney & { _mask?: { left: number; bottom: number; w: number; maxH: number } })._mask
  if (!maskGfx || !mask) return
  const h = Math.max(0, mask.maxH * p)
  maskGfx.clear()
  maskGfx.fillStyle(0xffffff, 1)
  maskGfx.fillRect(mask.left, mask.bottom - h, mask.w, h)
}

/** Per-frame: ease pot fill + flower sway + bee loops (decorative; never blocks load). */
export function updateLoadingHoney(scene: Phaser.Scene, honey: LoadingHoney, dtSec: number, nowSec: number) {
  // Ease fill toward target (smooth rise).
  const k = 1 - Math.exp(-dtSec * 4.5)
  honey.displayProgress += (honey.targetProgress - honey.displayProgress) * k
  if (Math.abs(honey.targetProgress - honey.displayProgress) < 0.001) {
    honey.displayProgress = honey.targetProgress
  }
  applyMaskHeight(honey, honey.displayProgress)

  const flowers = (honey as LoadingHoney & { _flowers?: FlowerSlot[] })._flowers ?? []
  for (const f of flowers) {
    const ang = Math.sin(nowSec * ((2 * Math.PI) / 2.5) + f.phase) * 3
    f.img.setAngle(ang)
    f.shadow.setAngle(ang)
    f.shadow.x = f.x + 3
    f.shadow.y = f.y + 3
  }

  const bees = (honey as LoadingHoney & { _bees?: BeeActor[] })._bees
  if (!bees?.length) return
  const mouth = (honey as LoadingHoney & { _mouth: { x: number; y: number } })._mouth
  const sparkleSheet = (honey as LoadingHoney & { _sparkleSheet?: string | null })._sparkleSheet ?? null

  for (const bee of bees) {
    bee.wingAcc += dtSec
    if (bee.wingAcc >= 1 / 12) {
      bee.wingAcc = 0
      bee.wingFrame = bee.wingFrame === 0 ? 1 : 0
      bee.img.setFrame(bee.wingFrame)
      bee.shadow.setFrame(bee.wingFrame)
    }

    if (bee.t < 0) {
      bee.t += dtSec
      bee.img.setVisible(false)
      bee.shadow.setVisible(false)
      continue
    }
    bee.img.setVisible(true)
    bee.shadow.setVisible(true)

    if (bee.stage === 0 || bee.stage === 2) {
      const dur = bee.stage === 0 ? 1.35 : 1.55
      bee.t += dtSec
      const u = Phaser.Math.Clamp(bee.t / dur, 0, 1)
      const ease = u * u * (3 - 2 * u)
      const pos = quadBezier(ease, bee.fromX, bee.fromY, bee.ctrlX, bee.ctrlY, bee.toX, bee.toY)
      const bob = Math.sin(nowSec * 6 + bee.flowerIdx) * 2.5
      let x = Phaser.Math.Clamp(pos.x, 24, 616)
      let y = Phaser.Math.Clamp(pos.y + bob, 40, 250)
      bee.img.setPosition(x, y)
      bee.shadow.setPosition(x + 2, y + 2)
      bee.img.setFlipX(bee.toX < bee.fromX)
      if (bee.drop) {
        bee.drop.setPosition(x, y + 10)
      }
      if (u >= 1) {
        bee.t = 0
        if (bee.stage === 0) {
          bee.stage = 1
          // Sparkle at flower tip
          if (sparkleSheet) {
            const sp = scene.add
              .image(bee.toX, bee.toY - 6, sparkleSheet, 0)
              .setDisplaySize(18, 18)
              .setDepth(30)
            honey.root.add(sp)
            scene.tweens.add({
              targets: sp,
              alpha: 0,
              y: bee.toY - 16,
              duration: 380,
              onComplete: () => sp.destroy(),
            })
            scene.time.delayedCall(120, () => {
              if (sp.active) sp.setFrame(1)
            })
          }
        } else {
          bee.stage = 3
        }
      }
    } else if (bee.stage === 1) {
      bee.t += dtSec
      const bob = Math.sin(nowSec * 5) * 1.5
      bee.img.y = bee.toY + bob
      bee.shadow.y = bee.img.y + 2
      if (bee.t >= 0.4) {
        bee.t = 0
        bee.stage = 2
        bee.fromX = bee.img.x
        bee.fromY = bee.img.y
        bee.toX = mouth.x
        bee.toY = mouth.y
        bee.ctrlX = (bee.fromX + mouth.x) / 2 + (bee.flowerIdx % 2 === 0 ? 30 : -30)
        bee.ctrlY = Math.min(bee.fromY, mouth.y) - 36
        // Honey droplet while returning
        bee.drop = scene.add.ellipse(bee.img.x, bee.img.y + 10, 5, 7, 0xf0a820, 0.9).setDepth(28)
        honey.root.add(bee.drop)
      }
    } else if (bee.stage === 3) {
      bee.t += dtSec
      if (bee.drop) {
        const d = bee.drop
        d.y += dtSec * 40
        d.scaleX = Math.max(0.1, 1 - bee.t * 2.2)
        d.scaleY = d.scaleX
        d.alpha = Math.max(0, 1 - bee.t * 2.5)
        if (bee.t >= 0.45) {
          d.destroy()
          bee.drop = null
        }
      }
      if (bee.t >= 0.5) {
        // Next flower
        const next = (bee.flowerIdx + 1 + Math.floor(Math.random() * Math.max(1, flowers.length - 1))) % flowers.length
        bee.flowerIdx = next
        const f = flowers[next]!
        bee.stage = 0
        bee.t = 0
        bee.fromX = mouth.x
        bee.fromY = mouth.y
        bee.toX = f.x
        bee.toY = f.y - 18
        bee.ctrlX = (mouth.x + f.x) / 2 + (next % 2 === 0 ? -28 : 28)
        bee.ctrlY = Math.min(mouth.y, f.y) - 44
        bee.img.setPosition(mouth.x, mouth.y)
        bee.shadow.setPosition(mouth.x + 2, mouth.y + 2)
      }
    }
  }
}

export function destroyLoadingHoney(honey: LoadingHoney | null) {
  if (!honey) return
  honey.root.destroy(true)
}
