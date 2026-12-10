/**
 * transit-trim / art-wire-6: auto cutscenes (4–6s, skippable).
 * APPEND #3: umbrella / kite / ferry / stealth / coffee-tray — heroes ≈ 1/4 screen.
 * Old playable games stay in transitMinigames.ts for QA / revive.
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput } from './touchInput'
import type { Mini, RoundResult } from './minigames'
import type { TransitId } from './transitMinigames'
import { TRANSIT_META } from './transitMinigames'
import { AW6 } from './propArt6'

function placeAutoBg(scene: Phaser.Scene, root: Phaser.GameObjects.Container, key: string) {
  if (!scene.textures.exists(key)) return null
  const img = scene.add.image(GAME_W / 2, GAME_H / 2, key).setDisplaySize(GAME_W, GAME_H)
  root.add(img)
  // Keep opaque shell fill under the plate (plates have transparent sky), plate above fill.
  root.moveTo(img, 1)
  return img
}

function placeAutoProp(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  key: string,
  x: number,
  y: number,
  displayW: number,
  displayH: number,
  originX = 0.5,
  originY = 1,
) {
  if (!scene.textures.exists(key)) return null
  const img = scene.add.image(x, y, key).setOrigin(originX, originY).setDisplaySize(displayW, displayH)
  root.add(img)
  return img
}

/** Legs that no longer require play — watch (or skip) to continue. */
export const AUTO_TRANSIT_IDS = ['umbrella', 'kite', 'ferry', 'stealth', 'coffee-tray'] as const satisfies readonly TransitId[]

export type AutoTransitId = (typeof AUTO_TRANSIT_IDS)[number]

export function isAutoTransit(id: TransitId): id is AutoTransitId {
  return (AUTO_TRANSIT_IDS as readonly string[]).includes(id)
}

/** One opening line each (≤20 字；C2 唔用顏色字). */
export const AUTO_OPENING: Record<AutoTransitId, string> = {
  umbrella: '落雨落山，傘遮住籃入面嘅熊。',
  kite: '的士經海旁，噗噗喺車窗放風箏。',
  ferry: '小輪過海，遠處燈塔閃。',
  stealth: '燈一移開，我哋就行。',
  'coffee-tray': '端穩托盤，一步步落樓。',
}

/**
 * APPEND #3: visible body ≈ 1/4 screen (~90px @ 360).
 * Manus sheets have ~28% transparent padding, so displayH ≈ 90/0.72 ≈ 125.
 */
const AUTO_HERO_H = 126
const AUTO_PUPU_H = Math.round(AUTO_HERO_H * 0.58) // ~73
/** Ground / path Y for standing cast (above skip bar). */
const AUTO_GROUND_Y = GAME_H - 28

const AUTO_MS = 5200

type AutoHooks = {
  root: Phaser.GameObjects.Container
  g: Phaser.GameObjects.Graphics
  tick: (t: number, dt: number) => void
}

function mountShell(scene: Phaser.Scene, id: AutoTransitId) {
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 260)
  root.add(scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x0c0814, 1).setOrigin(0))
  const title = scene.add
    .text(GAME_W / 2, 22, TRANSIT_META[id].name, {
      fontFamily: FONT_UI,
      fontSize: '16px',
      color: '#ffe08a',
      stroke: '#2a1408',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
  const line = scene.add
    .text(GAME_W / 2, 48, AUTO_OPENING[id], {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#fff6e0',
      stroke: '#1a0e06',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
  const skip = scene.add
    .text(GAME_W - 16, GAME_H - 14, '略過 ▶', {
      fontFamily: FONT_UI,
      fontSize: '12px',
      color: '#c8b090',
      backgroundColor: '#1a1210aa',
      padding: { x: 8, y: 4 },
    })
    .setOrigin(1, 1)
    .setInteractive({ useHandCursor: true })
  const g = scene.add.graphics()
  root.add([g, title, line, skip])
  return { root, g, skip, title, line }
}

function drawHero(g: Phaser.GameObjects.Graphics, x: number, y: number, scale = 1, jersey = 0x3a78c8) {
  const s = scale
  g.fillStyle(0x2a3040, 1)
  g.fillRoundedRect(x - 10 * s, y - 6 * s, 8 * s, 14 * s, 2)
  g.fillRoundedRect(x + 2 * s, y - 6 * s, 8 * s, 14 * s, 2)
  g.fillStyle(jersey, 1).fillRoundedRect(x - 12 * s, y - 28 * s, 24 * s, 24 * s, 4)
  g.fillStyle(0xffe0b8, 1).fillCircle(x, y - 38 * s, 9 * s)
  g.fillStyle(0x2a1810, 1).fillCircle(x - 3 * s, y - 39 * s, 1.4 * s).fillCircle(x + 3 * s, y - 39 * s, 1.4 * s)
}

function drawPupu(g: Phaser.GameObjects.Graphics, x: number, y: number, s = 0.85) {
  g.fillStyle(0xe8a050, 1).fillEllipse(x, y - 10 * s, 28 * s, 22 * s)
  g.fillStyle(0xe8a050, 1).fillCircle(x, y - 26 * s, 12 * s)
  g.fillStyle(0x2a1810, 1).fillCircle(x - 4 * s, y - 27 * s, 1.6 * s).fillCircle(x + 4 * s, y - 27 * s, 1.6 * s)
  g.fillStyle(0xffc080, 1).fillEllipse(x, y - 22 * s, 8 * s, 5 * s)
}

/** Measured transparent padding / frameH for aw5 Manus sheets (frame 0). */
const AW5_FOOT_PAD_RATIO: Record<string, number> = {
  'aw5-char-lunbo': 24 / 352,
  'aw5-char-kibobo': 27 / 352,
  'aw5-char-pupu': 32 / 352,
}
const AW5_HEAD_PAD_RATIO: Record<string, number> = {
  'aw5-char-lunbo': 77 / 352,
  'aw5-char-kibobo': 103 / 352,
  'aw5-char-pupu': 80 / 352,
}

function footPad(key: string, h: number) {
  return Math.round(h * (AW5_FOOT_PAD_RATIO[key] ?? 0))
}

function crownAt(key: string, h: number, groundY: number) {
  const head = Math.round(h * (AW5_HEAD_PAD_RATIO[key] ?? 0))
  return groundY + footPad(key, h) - (h - head)
}

/** art-wire-5 / #204: Manus character sheets instead of stick figures when loaded. */
function placeAutoChar(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  key: string,
  x: number,
  y: number,
  h: number,
  frame = 0,
): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(key)) return null
  const img = scene.add.image(x, y, key, frame).setOrigin(0.5, 1)
  const sc = h / Math.max(1, img.height || 100)
  img.setScale(sc)
  // Frame padding sits below the shoes — nudge so visible feet land on y.
  img.setPosition(x, y + footPad(key, h))
  root.add(img)
  return img
}

function autoUmbrella(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgRainRoad.key)
  let x = 90
  const feetY = AUTO_GROUND_Y
  const heroH = AUTO_HERO_H
  const pupuH = AUTO_PUPU_H
  const hero = placeAutoChar(scene, root, 'aw5-char-lunbo', x, feetY, heroH, 0)
  // APPEND #2: no basket art → Pupu walks beside on the path.
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', x + 52, feetY, pupuH, 0)
  const umbH = 64
  const umbY0 = crownAt('aw5-char-lunbo', heroH, feetY) - 12
  const umb = placeAutoProp(scene, root, AW6.umbrella.key, x, umbY0, 64, umbH, 0.5, 1)
  const tick = (_t: number, dt: number) => {
    x = Math.min(GAME_W - 110, x + 55 * (dt / 1000))
    g.clear()
    if (!bg) {
      g.fillStyle(0x1a2838, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
      g.fillStyle(0x3a5040, 1).fillTriangle(0, 90, GAME_W, 210, GAME_W, GAME_H - 60)
      g.fillStyle(0x2a3a30, 1).fillRect(0, GAME_H - 60, GAME_W, 60)
    }
    g.lineStyle(1, 0xa0c8ff, 0.45)
    for (let i = 0; i < 18; i++) {
      const rx = (i * 37 + x * 0.4) % GAME_W
      const ry = 80 + ((i * 53 + scene.time.now * 0.12) % (GAME_H - 100))
      g.lineBetween(rx, ry, rx - 2, ry + 10)
    }
    const bx = x + 52
    if (hero) hero.setPosition(x, feetY + footPad('aw5-char-lunbo', heroH))
    else drawHero(g, x, feetY - 18, 1.35)
    if (pupu) pupu.setPosition(bx, feetY + footPad('aw5-char-pupu', pupuH))
    else {
      g.fillStyle(0xe0a060, 1).fillCircle(bx, feetY - 18, 14)
      g.fillStyle(0x2a1810, 1).fillCircle(bx - 5, feetY - 21, 1.8).fillCircle(bx + 5, feetY - 21, 1.8)
    }
    const umbY = crownAt('aw5-char-lunbo', heroH, feetY) - 12
    if (umb) umb.setPosition(x, umbY)
    else {
      g.fillStyle(0x4a80c0, 1).fillTriangle(x - 30, umbY - 6, x + 30, umbY - 6, x, umbY - umbH)
      g.lineStyle(3, 0xc8c0b0, 1).lineBetween(x, umbY - 6, x, umbY)
    }
  }
  return { root, g, tick }
}

function autoKite(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgCoast.key)
  let taxiX = -50
  // Bigger taxi so window Pupu sits clearly in the frame, not covered by the roof.
  const taxiW = 210
  const taxiH = 110
  const taxiBottom = AUTO_GROUND_Y
  // Pupu leans from rear window — seat line ≈ mid-cabin.
  const windowY = taxiBottom - Math.round(taxiH * 0.38)
  const pupuH = Math.round(AUTO_HERO_H * 0.78) // ~98 display → ~70 visible in window
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', 48, windowY, pupuH, 0)
  const taxi = placeAutoProp(scene, root, AW6.taxi.key, taxiX, taxiBottom, taxiW, taxiH, 0, 1)
  // Keep taxi in front of body but Pupu head peeks above window — add pupu after taxi then depth.
  if (pupu && taxi) root.moveAbove(pupu, taxi)
  let kite: Phaser.GameObjects.Sprite | null = null
  if (scene.textures.exists('mg-kite')) {
    kite = scene.add.sprite(0, 0, 'mg-kite', 0).setOrigin(0.5, 1).setDisplaySize(36, 40)
    root.add(kite)
    if (!scene.anims.exists('aw6-auto-kite')) {
      scene.anims.create({
        key: 'aw6-auto-kite',
        frames: scene.anims.generateFrameNumbers('mg-kite', { start: 0, end: 1 }),
        frameRate: 5,
        repeat: -1,
      })
    }
    kite.play('aw6-auto-kite')
  }
  const tick = (_t: number, dt: number) => {
    taxiX = Math.min(GAME_W * 0.42, taxiX + 48 * (dt / 1000))
    const t = scene.time.now / 1000
    g.clear()
    if (!bg) {
      g.fillStyle(0x6ab0e0, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
      g.fillStyle(0xe8d8a0, 1).fillRect(0, GAME_H - 100, GAME_W, 40)
      g.fillStyle(0x4a4a50, 1).fillRect(0, GAME_H - 60, GAME_W, 60)
      g.fillStyle(0x88c8f0, 0.5)
      for (let i = 0; i < 6; i++) {
        g.fillEllipse(60 + i * 100, GAME_H - 112 + Math.sin(t * 2 + i) * 3, 70, 12)
      }
    }
    if (taxi) taxi.setPosition(taxiX, taxiBottom)
    else {
      g.fillStyle(0xd0a020, 1).fillRoundedRect(taxiX, taxiBottom - taxiH + 12, taxiW, taxiH - 12, 6)
      g.fillStyle(0x203040, 1).fillRoundedRect(taxiX + 16, taxiBottom - taxiH, 90, 28, 4)
      g.fillStyle(0x1a1a1a, 1).fillCircle(taxiX + 28, taxiBottom, 12).fillCircle(taxiX + taxiW - 28, taxiBottom, 12)
    }
    const pupuX = taxiX + Math.round(taxiW * 0.38)
    if (pupu) pupu.setPosition(pupuX, windowY + footPad('aw5-char-pupu', pupuH))
    else drawPupu(g, pupuX, windowY - 20, 1.1)
    const handX = pupuX + 14
    const handY = windowY - Math.round(pupuH * 0.55)
    const kx = taxiX + taxiW * 0.72 + Math.sin(t * 1.6) * 18
    const ky = windowY - pupuH - 36 - Math.cos(t * 1.4) * 14
    g.lineStyle(1, 0xfff0d0, 0.9).lineBetween(handX, handY, kx, ky)
    if (kite) kite.setPosition(kx, ky)
    else g.fillStyle(0xe04050, 1).fillTriangle(kx, ky, kx - 16, ky + 24, kx + 16, ky + 24)
  }
  return { root, g, tick }
}

function autoFerry(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgNightSea.key)
  let boatX = 36
  // Hull scaled with cast so feet plant on deck without towering over a toy boat.
  const boatH = 104
  const boatW = 250
  const boatBottom = AUTO_GROUND_Y + 4
  const deckY = boatBottom - Math.round(boatH * 0.34)
  const charH = AUTO_HERO_H
  const pupuH = AUTO_PUPU_H
  const boat = placeAutoProp(scene, root, AW6.ferry.key, boatX, boatBottom, boatW, boatH, 0, 1)
  const lunbo = placeAutoChar(scene, root, 'aw5-char-lunbo', 70, deckY, charH, 0)
  const kibobo = placeAutoChar(scene, root, 'aw5-char-kibobo', 95, deckY, charH, 0)
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', 118, deckY, pupuH, 0)
  // Cast above hull art.
  for (const c of [lunbo, kibobo, pupu]) {
    if (c && boat) root.moveAbove(c, boat)
  }
  const tick = (_t: number, dt: number) => {
    boatX = Math.min(GAME_W - boatW - 20, boatX + 40 * (dt / 1000))
    const blink = Math.floor(scene.time.now / 400) % 2 === 0
    g.clear()
    if (!bg) {
      g.fillStyle(0x102038, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
      g.fillStyle(0x1a4060, 1).fillRect(0, GAME_H - 130, GAME_W, 130)
      g.fillStyle(0xc8c0b0, 1).fillRect(GAME_W - 70, 100, 14, 70)
      g.fillStyle(0xe8e0d0, 1).fillTriangle(GAME_W - 78, 100, GAME_W - 48, 100, GAME_W - 63, 86)
      if (blink) {
        g.fillStyle(0xffe080, 0.55).fillTriangle(GAME_W - 63, 92, GAME_W - 180, 140, GAME_W - 160, 160)
      }
    }
    if (boat) boat.setPosition(boatX, boatBottom)
    else {
      g.fillStyle(0xe8e0d8, 1).fillRoundedRect(boatX, boatBottom - boatH, boatW, boatH - 12, 4)
      g.fillStyle(0xc04040, 1).fillRect(boatX + 16, boatBottom - boatH - 16, 64, 20)
      g.fillStyle(0x88c8f0, 0.4).fillEllipse(boatX + boatW / 2, boatBottom + 2, boatW - 10, 16)
    }
    if (lunbo) lunbo.setPosition(boatX + Math.round(boatW * 0.42), deckY + footPad('aw5-char-lunbo', charH))
    else drawHero(g, boatX + 80, deckY - 6, 1.3)
    if (kibobo) kibobo.setPosition(boatX + Math.round(boatW * 0.58), deckY + footPad('aw5-char-kibobo', charH))
    else drawHero(g, boatX + 110, deckY - 6, 1.3, 0xe07098)
    if (pupu) pupu.setPosition(boatX + Math.round(boatW * 0.72), deckY + footPad('aw5-char-pupu', pupuH))
    else drawPupu(g, boatX + 140, deckY - 4, 1.05)
  }
  return { root, g, tick }
}

function autoStealth(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgResearch.key)
  let phase = 0 // 0 hide, 1 wait light, 2 walk in
  let tAcc = 0
  let walk = 150
  const feetY = AUTO_GROUND_Y
  const heroH = AUTO_HERO_H
  // Cover drawn above cast while hiding so it reads as a crate, not a HUD chip.
  const cover = scene.add.graphics()
  root.add(cover)
  const lunbo = placeAutoChar(scene, root, 'aw5-char-lunbo', 84, feetY, heroH, 0)
  const kibobo = placeAutoChar(scene, root, 'aw5-char-kibobo', 130, feetY, heroH, 0)
  const cone = placeAutoProp(scene, root, AW6.searchCone.key, GAME_W * 0.48, 88, 180, 180, 0.5, 0)
  if (cone) cone.setAlpha(0.35)
  const tick = (_t: number, dt: number) => {
    tAcc += dt
    if (phase === 0 && tAcc > 1200) {
      phase = 1
      tAcc = 0
    } else if (phase === 1 && tAcc > 1400) {
      phase = 2
      tAcc = 0
    } else if (phase === 2) {
      walk = Math.min(GAME_W - 130, walk + 50 * (dt / 1000))
    }
    g.clear()
    if (!bg) {
      g.fillStyle(0x101820, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
      g.fillStyle(0x2a3540, 1).fillRect(GAME_W - 160, 90, 140, GAME_H - 150)
      g.fillStyle(0x1a2030, 1).fillRect(GAME_W - 120, GAME_H - 140, 40, 70)
      g.fillStyle(0x3a4550, 1).fillRect(0, GAME_H - 70, GAME_W, 70)
    }
    const ang = phase === 1 ? Math.sin(scene.time.now / 280) * 0.5 : -0.9
    const lx = GAME_W * 0.48
    const ly = 88
    if (cone) {
      cone.setPosition(lx, ly)
      cone.setRotation(ang)
      cone.setAlpha(phase === 1 ? 0.45 : 0.12)
    } else {
      g.fillStyle(0xffe8a0, phase === 1 ? 0.22 : 0.06)
      g.fillTriangle(lx, ly, lx + Math.cos(ang) * 220, ly + 180, lx + Math.cos(ang + 0.35) * 220, ly + 180)
    }
    const hx = phase < 2 ? 160 : walk
    if (lunbo) lunbo.setPosition(hx - 28, feetY + footPad('aw5-char-lunbo', heroH))
    else drawHero(g, hx - 28, feetY - 18, 1.3)
    if (kibobo) kibobo.setPosition(hx + 32, feetY + footPad('aw5-char-kibobo', heroH))
    else drawHero(g, hx + 32, feetY - 18, 1.3, 0xe07098)
    // Low crate — hides legs only so faces stay readable.
    const coverH = Math.round(heroH * 0.32)
    const coverW = 168
    cover.clear()
    cover.fillStyle(0x2a3038, 1).fillRoundedRect(hx - coverW / 2, feetY - coverH, coverW, coverH, 4)
    cover.fillStyle(0x3a4450, 1).fillRect(hx - coverW / 2 + 6, feetY - coverH + 6, coverW - 12, 8)
    cover.lineStyle(2, 0x6a7888, 0.85).strokeRoundedRect(hx - coverW / 2, feetY - coverH, coverW, coverH, 4)
    // Hide: crate in front of legs (heads peek). Walk: crate behind cast.
    const anchor = kibobo || lunbo
    if (anchor) {
      const ai = root.getIndex(anchor)
      if (phase === 2) {
        const li = lunbo ? root.getIndex(lunbo) : ai
        root.moveTo(cover, Math.max(0, Math.min(li, ai) - 1))
      } else {
        root.moveTo(cover, ai + 1)
      }
    }
  }
  return { root, g, tick }
}

function autoCoffee(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  let x = 80
  const heroH = AUTO_HERO_H
  // Walk down a stair band — feet on step tops, not floating on the lobby strip.
  const step0 = 150
  const lunbo = placeAutoChar(scene, root, 'aw5-char-lunbo', x, step0, heroH, 0)
  const kibobo = placeAutoChar(scene, root, 'aw5-char-kibobo', x + 78, step0, heroH, 0)
  const fx = scene.add.graphics()
  root.add(fx)
  const tick = (_t: number, dt: number) => {
    x = Math.min(GAME_W - 170, x + 38 * (dt / 1000))
    const progress = Phaser.Math.Clamp((x - 80) / (GAME_W - 250), 0, 1)
    const feetY = step0 + Math.round(progress * (AUTO_GROUND_Y - step0))
    const bob = Math.sin(scene.time.now / 180) * 2
    g.clear()
    // Warm stairwell
    g.fillStyle(0x243040, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
    g.fillStyle(0x3a4a5c, 1).fillRect(0, 70, GAME_W, 40)
    g.fillStyle(0xffe0a0, 0.08).fillRect(0, 70, GAME_W, GAME_H - 70)
    // Stairs ascending visually L→R downward
    for (let i = 0; i < 10; i++) {
      const sx = 30 + i * 58
      const sy = 130 + i * 16
      g.fillStyle(0x4a5a6c, 1).fillRect(sx, sy, 100, 14)
      g.fillStyle(0x6a7a8c, 1).fillRect(sx, sy, 100, 3)
    }
    g.fillStyle(0x3a4858, 1).fillRect(0, AUTO_GROUND_Y, GAME_W, GAME_H - AUTO_GROUND_Y)
    // Soft wall lights
    g.fillStyle(0xffe080, 0.15).fillCircle(90, 110, 28).fillCircle(320, 110, 22).fillCircle(520, 110, 26)
    if (lunbo) lunbo.setPosition(x, feetY + footPad('aw5-char-lunbo', heroH))
    else drawHero(g, x, feetY - 18, 1.3)
    if (kibobo) kibobo.setPosition(x + 78, feetY + footPad('aw5-char-kibobo', heroH))
    else drawHero(g, x + 78, feetY - 18, 1.3, 0xe07098)
    // Trays held to the side of the waist — don't cover faces/torsos.
    fx.clear()
    for (const ox of [0, 78]) {
      const cx = x + ox + 34
      const ty = feetY - Math.round(heroH * 0.28) + bob
      fx.fillStyle(0xf4e8d0, 1).fillRoundedRect(cx - 18, ty, 36, 7, 2)
      fx.fillStyle(0x6a3a18, 1).fillCircle(cx - 8, ty - 6, 6)
      fx.fillStyle(0x6a3a18, 1).fillCircle(cx + 8, ty - 6, 6)
      fx.fillStyle(0xe8d8b0, 1).fillCircle(cx - 8, ty - 8, 3).fillCircle(cx + 8, ty - 8, 3)
    }
  }
  return { root, g, tick }
}

/**
 * Auto cutscene mini — resolves with a gold-tier RoundResult so medal unlocks via leave().
 */
export function transitAutoCutscene(scene: Phaser.Scene, id: AutoTransitId): Mini<RoundResult> {
  const shell = mountShell(scene, id)
  const builder =
    id === 'umbrella'
      ? autoUmbrella
      : id === 'kite'
        ? autoKite
        : id === 'ferry'
          ? autoFerry
          : id === 'stealth'
            ? autoStealth
            : autoCoffee
  const hooks = builder(scene, shell)
  SFX.blip(520)

  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  const started = scene.time.now

  const finish = (skipped: boolean) => {
    if (finished) return
    finished = true
    scene.events.off('update', onUpdate)
    scene.input.keyboard?.off('keydown', onKey)
    shell.skip.off('pointerdown', onSkip)
    hooks.root.destroy(true)
    // Perfect score → gold → medal unlock in showGradeResult / leave path.
    resolve({ good: 12, total: 12, grade: 'gold', medalId: id, skipped: false })
    void skipped
  }

  const onSkip = () => finish(true)
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') finish(true)
  }
  const onUpdate = (_t: number, dt: number) => {
    if (finished) return
    if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump') || TouchInput.justPressed('start')) {
      finish(true)
      return
    }
    hooks.tick(scene.time.now, dt)
    if (scene.time.now - started >= AUTO_MS) finish(false)
  }

  shell.skip.on('pointerdown', onSkip)
  scene.input.keyboard?.on('keydown', onKey)
  scene.events.on('update', onUpdate)
  hooks.tick(scene.time.now, 16)

  return {
    done,
    destroy: () => finish(true),
  }
}
