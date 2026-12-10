/**
 * transit-trim: 4 transit legs become short auto cutscenes (4–6s, skippable).
 * Old playable games stay in transitMinigames.ts but are not called for these ids.
 * APPEND #1: 8→9 is playable TV quiz (not auto).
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

/** Legs that no longer require play — watch (or skip) to continue.
 * 8→9 coffee-tray → 電視搶答（playable）；不在此列。
 */
export const AUTO_TRANSIT_IDS = ['umbrella', 'kite', 'ferry', 'stealth'] as const satisfies readonly TransitId[]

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
}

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
  const pad = Math.round(h * (AW5_FOOT_PAD_RATIO[key] ?? 0))
  img.setPosition(x, y + pad)
  root.add(img)
  return img
}

function autoUmbrella(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgRainRoad.key)
  let x = 80
  const feetY = GAME_H - 60
  const heroH = 90
  const pupuH = 48
  const hero = placeAutoChar(scene, root, 'aw5-char-lunbo', x, feetY, heroH, 0)
  // APPEND art-wire-6 #2: no #204/props basket art → drop brown placeholder; Pupu walks beside.
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', x + 40, feetY, pupuH, 0)
  // Held just above visible crown (sheet has head padding) so Lunbo stays fully readable.
  const umbH = 56
  const heroFoot = Math.round(heroH * (AW5_FOOT_PAD_RATIO['aw5-char-lunbo'] ?? 0))
  const heroHead = Math.round(heroH * (AW5_HEAD_PAD_RATIO['aw5-char-lunbo'] ?? 0))
  // Visible crown ≈ feetY + footPad - (h - headPad); sit handle ~12px above it (clears hair).
  const umbY0 = feetY + heroFoot - (heroH - heroHead) - 12
  const umb = placeAutoProp(scene, root, AW6.umbrella.key, x, umbY0, 56, umbH, 0.5, 1)
  const tick = (_t: number, dt: number) => {
    x = Math.min(GAME_W - 100, x + 55 * (dt / 1000))
    g.clear()
    if (!bg) {
      // rainy hill fallback
      g.fillStyle(0x1a2838, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
      g.fillStyle(0x3a5040, 1).fillTriangle(0, 90, GAME_W, 210, GAME_W, GAME_H - 60)
      g.fillStyle(0x2a3a30, 1).fillRect(0, GAME_H - 60, GAME_W, 60)
    }
    // rain (keep procedural — not in art pack)
    g.lineStyle(1, 0xa0c8ff, 0.45)
    for (let i = 0; i < 18; i++) {
      const rx = (i * 37 + x * 0.4) % GAME_W
      const ry = 80 + ((i * 53 + scene.time.now * 0.12) % (GAME_H - 100))
      g.lineBetween(rx, ry, rx - 2, ry + 10)
    }
    const bx = x + 40
    const heroPad = Math.round(heroH * (AW5_FOOT_PAD_RATIO['aw5-char-lunbo'] ?? 0))
    const pupuPad = Math.round(pupuH * (AW5_FOOT_PAD_RATIO['aw5-char-pupu'] ?? 0))
    if (hero) hero.setPosition(x, feetY + heroPad)
    else drawHero(g, x, feetY - 18, 1.15)
    if (pupu) pupu.setPosition(bx, feetY + pupuPad)
    else {
      g.fillStyle(0xe0a060, 1).fillCircle(bx, feetY - 14, 11)
      g.fillStyle(0x2a1810, 1).fillCircle(bx - 4, feetY - 17, 1.5).fillCircle(bx + 4, feetY - 17, 1.5)
    }
    const headPad = Math.round(heroH * (AW5_HEAD_PAD_RATIO['aw5-char-lunbo'] ?? 0))
    const umbY = feetY + heroPad - (heroH - headPad) - 12
    if (umb) umb.setPosition(x, umbY)
    else {
      g.fillStyle(0x4a80c0, 1).fillTriangle(x - 28, umbY - 6, x + 28, umbY - 6, x, umbY - umbH)
      g.lineStyle(3, 0xc8c0b0, 1).lineBetween(x, umbY - 6, x, umbY)
    }
  }
  return { root, g, tick }
}

function autoKite(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgCoast.key)
  let taxiX = -40
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', 48, GAME_H - 100, 42, 0)
  const taxi = placeAutoProp(scene, root, AW6.taxi.key, taxiX, GAME_H - 76, 110, 55, 0, 1)
  // APPEND art-wire-6 #1: mg-kite 2-frame swing (not procedural red triangle).
  let kite: Phaser.GameObjects.Sprite | null = null
  if (scene.textures.exists('mg-kite')) {
    kite = scene.add.sprite(0, 0, 'mg-kite', 0).setOrigin(0.5, 1).setDisplaySize(28, 32)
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
    taxiX = Math.min(GAME_W * 0.55, taxiX + 48 * (dt / 1000))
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
    if (taxi) taxi.setPosition(taxiX, GAME_H - 76)
    else {
      g.fillStyle(0xd0a020, 1).fillRoundedRect(taxiX, GAME_H - 118, 110, 42, 6)
      g.fillStyle(0x203040, 1).fillRoundedRect(taxiX + 12, GAME_H - 138, 70, 24, 4)
      g.fillStyle(0x1a1a1a, 1).fillCircle(taxiX + 24, GAME_H - 76, 10).fillCircle(taxiX + 86, GAME_H - 76, 10)
    }
    const pupuX = taxiX + 48
    const pupuY = GAME_H - 100
    const pupuPad = Math.round(42 * (AW5_FOOT_PAD_RATIO['aw5-char-pupu'] ?? 0))
    if (pupu) pupu.setPosition(pupuX, pupuY + pupuPad)
    else drawPupu(g, pupuX, GAME_H - 128, 0.7)
    // String from Pupu's hand (upper torso) to kite.
    const handX = pupuX + 10
    const handY = pupuY - 28
    const kx = taxiX + 90 + Math.sin(t * 1.6) * 16
    const ky = GAME_H - 200 - Math.cos(t * 1.4) * 12
    g.lineStyle(1, 0xfff0d0, 0.9).lineBetween(handX, handY, kx, ky)
    if (kite) kite.setPosition(kx, ky)
    else g.fillStyle(0xe04050, 1).fillTriangle(kx, ky, kx - 14, ky + 22, kx + 14, ky + 22)
  }
  return { root, g, tick }
}

function autoFerry(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgNightSea.key)
  let boatX = 40
  // APPEND art-wire-6 #1/#2: hull ~48px; chars ≈ 1.35×; feet on upper open-deck line (not cabin roof).
  const boatH = 48
  const boatW = 120
  const boatBottom = GAME_H - 100
  // A-ferry.png cabin/upper-deck roof ≈ source y 28–32 → plant feet on that line.
  const deckY = boatBottom - Math.round(boatH * 0.38)
  const charH = Math.round(boatH * 1.35) // ~65
  const pupuH = Math.round(boatH * 1.05) // ~50
  // Boat before chars so hull sits under deck crew.
  const boat = placeAutoProp(scene, root, AW6.ferry.key, boatX, boatBottom, boatW, boatH, 0, 1)
  // Stand on open deck (right of bridge cabin). placeAutoChar foot-pads to deckY.
  const lunbo = placeAutoChar(scene, root, 'aw5-char-lunbo', 70, deckY, charH, 0)
  const kibobo = placeAutoChar(scene, root, 'aw5-char-kibobo', 95, deckY, charH, 0)
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', 118, deckY, pupuH, 0)
  const tick = (_t: number, dt: number) => {
    boatX = Math.min(GAME_W - 140, boatX + 42 * (dt / 1000))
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
      g.fillStyle(0xc04040, 1).fillRect(boatX + 12, boatBottom - boatH - 16, 56, 20)
      g.fillStyle(0x88c8f0, 0.4).fillEllipse(boatX + boatW / 2, boatBottom + 2, boatW - 10, 16)
    }
    const lunboPad = Math.round(charH * (AW5_FOOT_PAD_RATIO['aw5-char-lunbo'] ?? 0))
    const kiboboPad = Math.round(charH * (AW5_FOOT_PAD_RATIO['aw5-char-kibobo'] ?? 0))
    const pupuPad = Math.round(pupuH * (AW5_FOOT_PAD_RATIO['aw5-char-pupu'] ?? 0))
    if (lunbo) lunbo.setPosition(boatX + 52, deckY + lunboPad)
    else drawHero(g, boatX + 52, deckY - 6, 1.05)
    if (kibobo) kibobo.setPosition(boatX + 72, deckY + kiboboPad)
    else drawHero(g, boatX + 72, deckY - 6, 1.05, 0xe07098)
    if (pupu) pupu.setPosition(boatX + 92, deckY + pupuPad)
    else drawPupu(g, boatX + 92, deckY - 4, 0.85)
  }
  return { root, g, tick }
}

function autoStealth(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgResearch.key)
  let phase = 0 // 0 hide, 1 wait light, 2 walk in
  let tAcc = 0
  let walk = 120
  const lunbo = placeAutoChar(scene, root, 'aw5-char-lunbo', 84, GAME_H - 80, 70, 0)
  const kibobo = placeAutoChar(scene, root, 'aw5-char-kibobo', 118, GAME_H - 80, 70, 0)
  const cone = placeAutoProp(scene, root, AW6.searchCone.key, GAME_W * 0.45, 95, 160, 160, 0.5, 0)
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
      walk = Math.min(GAME_W - 100, walk + 50 * (dt / 1000))
    }
    g.clear()
    if (!bg) {
      g.fillStyle(0x101820, 1).fillRect(0, 70, GAME_W, GAME_H - 70)
      g.fillStyle(0x2a3540, 1).fillRect(GAME_W - 160, 90, 140, GAME_H - 150)
      g.fillStyle(0x1a2030, 1).fillRect(GAME_W - 120, GAME_H - 140, 40, 70)
      g.fillStyle(0x3a4550, 1).fillRect(0, GAME_H - 70, GAME_W, 70)
    }
    const ang = phase === 1 ? Math.sin(scene.time.now / 280) * 0.5 : -0.9
    const lx = GAME_W * 0.45
    const ly = 95
    if (cone) {
      cone.setPosition(lx, ly)
      cone.setRotation(ang)
      cone.setAlpha(phase === 1 ? 0.45 : 0.12)
    } else {
      g.fillStyle(0xffe8a0, phase === 1 ? 0.22 : 0.06)
      g.fillTriangle(lx, ly, lx + Math.cos(ang) * 220, ly + 180, lx + Math.cos(ang + 0.35) * 220, ly + 180)
    }
    const hx = phase < 2 ? 100 : walk
    g.fillStyle(0x0a1018, 0.85).fillRoundedRect(hx - 50, GAME_H - 150, 100, 70, 6)
    const feet = GAME_H - 80
    const lp = Math.round(70 * (AW5_FOOT_PAD_RATIO['aw5-char-lunbo'] ?? 0))
    const kp = Math.round(70 * (AW5_FOOT_PAD_RATIO['aw5-char-kibobo'] ?? 0))
    if (lunbo) lunbo.setPosition(hx - 16, feet + lp)
    else drawHero(g, hx - 16, feet - 15, 0.95)
    if (kibobo) kibobo.setPosition(hx + 18, feet + kp)
    else drawHero(g, hx + 18, feet - 15, 0.95, 0xe07098)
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
          : autoStealth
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
