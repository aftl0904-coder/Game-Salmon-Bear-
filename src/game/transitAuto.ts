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

/** Measured transparent padding / frameH for photo idle sheets (frame 0). */
const AW5_FOOT_PAD_RATIO: Record<string, number> = {
  'aw5-char-lunbo-idle': 22 / 352,
  'aw5-char-kibobo-idle': 25 / 352,
  'aw5-char-pupu-idle': 32 / 352,
  'anim-lunbo': 1 / 162,
  'anim-kibobo': 1 / 180,
  'anim-pupu': 1 / 126,
}
const AW5_HEAD_PAD_RATIO: Record<string, number> = {
  'aw5-char-lunbo-idle': 60 / 352,
  'aw5-char-kibobo-idle': 34 / 352,
  'aw5-char-pupu-idle': 80 / 352,
  'anim-lunbo': 20 / 162,
  'anim-kibobo': 18 / 180,
  'anim-pupu': 16 / 126,
}

type AutoCharWho = 'lunbo' | 'kibobo' | 'pupu'

function footPad(key: string, h: number) {
  return Math.round(h * (AW5_FOOT_PAD_RATIO[key] ?? 0))
}

export function crownAt(key: string, h: number, groundY: number) {
  const head = Math.round(h * (AW5_HEAD_PAD_RATIO[key] ?? 0))
  return groundY + footPad(key, h) - (h - head)
}

/**
 * Photo-idle #204 faces the camera with the *raised* peace-sign hand on screen-LEFT
 * (character's right). Grip sits just left of body center so the J-handle overlaps fingers.
 */
function umbHandOffsetX(_key: string) {
  return -14
}

/** Hand height for umbrella grip — raised peace-sign hand (measured on photo sheet). */
function handAt(key: string, h: number, groundY: number) {
  // photo-lunbo frame0 V-hand ≈ 58% of display height above feet.
  const frac = key.includes('-idle') ? 0.58 : 0.38
  return groundY - Math.round(h * frac)
}

function animKey(who: AutoCharWho) {
  return `anim-${who}` as const
}

function aw5Key(who: AutoCharWho) {
  return who === 'lunbo'
    ? 'aw5-char-lunbo-idle'
    : who === 'kibobo'
      ? 'aw5-char-kibobo-idle'
      : 'aw5-char-pupu-idle'
}

function animFrameH(who: AutoCharWho) {
  return who === 'lunbo' ? 162 : who === 'kibobo' ? 180 : 126
}

/**
 * Idle → #204 photo sheets (empty hands, no flags / no salmon-gun).
 * Walk → gameplay anim walk/run when available.
 * Never use art-flag-1 frames (red/blue race flags in hands).
 */
function placeAutoChar(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  who: AutoCharWho,
  x: number,
  y: number,
  h: number,
  pose: 'idle' | 'walk' = 'idle',
): { sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; texKey: string } | null {
  const aKey = animKey(who)
  const walkAnim = `${who}-${who === 'kibobo' ? 'run' : 'walk'}`
  if (pose === 'walk' && scene.textures.exists(aKey) && scene.anims.exists(walkAnim)) {
    const spr = scene.add.sprite(x, y, aKey, 0).setOrigin(0.5, 1)
    const sc = h / animFrameH(who)
    spr.setScale(sc)
    spr.setPosition(x, y + footPad(aKey, h))
    spr.play(walkAnim)
    root.add(spr)
    return { sprite: spr, texKey: aKey }
  }
  const key = aw5Key(who)
  if (scene.textures.exists(key)) {
    // Photo sheet idle frame 0 — peace/stand, no flags.
    const img = scene.add.image(x, y, key, 0).setOrigin(0.5, 1)
    const sc = h / Math.max(1, img.height || 352)
    img.setScale(sc)
    img.setPosition(x, y + footPad(key, h))
    root.add(img)
    return { sprite: img, texKey: key }
  }
  if (scene.textures.exists(aKey)) {
    const spr = scene.add.sprite(x, y, aKey, 0).setOrigin(0.5, 1)
    const sc = h / animFrameH(who)
    spr.setScale(sc)
    spr.setPosition(x, y + footPad(aKey, h))
    const idleAnim = `${who}-idle`
    if (scene.anims.exists(idleAnim)) spr.play(idleAnim)
    root.add(spr)
    return { sprite: spr, texKey: aKey }
  }
  return null
}

function setAutoCharPos(
  placed: { sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; texKey: string } | null,
  x: number,
  groundY: number,
  h: number,
) {
  if (!placed) return
  placed.sprite.setPosition(x, groundY + footPad(placed.texKey, h))
}

function autoUmbrella(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgRainRoad.key)
  let x = 90
  const feetY = AUTO_GROUND_Y
  const heroH = AUTO_HERO_H
  const pupuH = AUTO_PUPU_H
  // Photo idle (no flags). Flip so raised V-hand is on the walk-forward (right) side.
  const hero = placeAutoChar(scene, root, 'lunbo', x, feetY, heroH, 'idle')
  if (hero) hero.sprite.setFlipX(true)
  // APPEND #2: no basket art → Pupu walks beside on the path.
  const pupu = placeAutoChar(scene, root, 'pupu', x + 52, feetY, pupuH, 'walk')
  const heroTex = hero?.texKey ?? 'aw5-char-lunbo-idle'
  // Open umbrella; grip origin = top of J-handle on A-umbrella.png (~40,82 of 96).
  const umbH = 84
  const umbW = 80
  // After flipX, raised hand is screen-RIGHT → positive X offset.
  const handX0 = x - umbHandOffsetX(heroTex)
  const handY0 = handAt(heroTex, heroH, feetY)
  const umb = placeAutoProp(scene, root, AW6.umbrella.key, handX0, handY0, umbW, umbH, 40 / 96, 82 / 96)
  if (umb) {
    umb.setAngle(22)
    if (hero) root.moveAbove(umb, hero.sprite)
  }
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
    setAutoCharPos(hero, x, feetY, heroH)
    if (!hero) drawHero(g, x, feetY - 18, 1.35)
    setAutoCharPos(pupu, bx, feetY, pupuH)
    if (!pupu) {
      g.fillStyle(0xe0a060, 1).fillCircle(bx, feetY - 18, 14)
      g.fillStyle(0x2a1810, 1).fillCircle(bx - 5, feetY - 21, 1.8).fillCircle(bx + 5, feetY - 21, 1.8)
    }
    const handX = x - umbHandOffsetX(heroTex)
    const handY = handAt(heroTex, heroH, feetY)
    if (umb) {
      umb.setPosition(handX, handY)
      umb.setAngle(22)
      if (hero) root.moveAbove(umb, hero.sprite)
    } else {
      g.fillStyle(0x4a80c0, 1).fillTriangle(handX - 30, handY - 6, handX + 30, handY - 6, handX, handY - umbH)
      g.lineStyle(3, 0xc8c0b0, 1).lineBetween(handX, handY - 6, handX, handY)
    }
  }
  return { root, g, tick }
}

function autoKite(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgCoast.key)
  let taxiX = -50
  // Bigger taxi so rear-window Pupu reads clearly through transparent glass.
  const taxiW = 210
  const taxiH = 110
  const taxiBottom = AUTO_GROUND_Y
  const taxi = placeAutoProp(scene, root, AW6.taxi.key, taxiX, taxiBottom, taxiW, taxiH, 0, 1)
  // Head-only peek from rear window (photo/anim crop), drawn above taxi at the glass.
  const pupuKey = scene.textures.exists('aw5-char-pupu-idle')
    ? 'aw5-char-pupu-idle'
    : scene.textures.exists('anim-pupu')
      ? 'anim-pupu'
      : null
  let pupuHead: Phaser.GameObjects.Image | null = null
  if (pupuKey) {
    pupuHead = scene.add.image(0, 0, pupuKey, 0).setOrigin(0.5, 1)
    const fw = pupuHead.frame.width
    const fh = pupuHead.frame.height
    pupuHead.setCrop(0, 0, fw, Math.floor(fh * 0.42))
    pupuHead.setDisplaySize(46, 40)
    root.add(pupuHead)
    if (taxi) root.moveAbove(pupuHead as Phaser.GameObjects.GameObject, taxi as Phaser.GameObjects.GameObject)
  }
  const stringG = scene.add.graphics()
  root.add(stringG)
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
    stringG.clear()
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
    // Taxi faces RIGHT → left = rear. Rear passenger glass ≈ 34% of width.
    const pupuX = taxiX + Math.round(taxiW * 0.34)
    // Sill of rear window (~58% up the taxi body).
    const sillY = taxiBottom - Math.round(taxiH * 0.58)
    if (pupuHead) {
      pupuHead.setPosition(pupuX, sillY + 6)
      if (taxi) root.moveAbove(pupuHead as Phaser.GameObjects.GameObject, taxi as Phaser.GameObjects.GameObject)
    } else {
      drawPupu(g, pupuX, sillY - 8, 0.85)
    }
    const handX = pupuX + 8
    const handY = sillY - 4
    const kx = taxiX + Math.round(taxiW * 0.06) + Math.sin(t * 1.6) * 16
    const ky = sillY - 78 - Math.cos(t * 1.4) * 12
    stringG.lineStyle(1.5, 0xfff0d0, 0.95).lineBetween(handX, handY, kx, ky)
    if (taxi) root.moveAbove(stringG as Phaser.GameObjects.GameObject, taxi as Phaser.GameObjects.GameObject)
    if (pupuHead) root.moveAbove(stringG as Phaser.GameObjects.GameObject, pupuHead as Phaser.GameObjects.GameObject)
    if (kite) {
      kite.setPosition(kx, ky)
      root.moveAbove(kite as Phaser.GameObjects.GameObject, stringG as Phaser.GameObjects.GameObject)
    } else {
      stringG.fillStyle(0xe04050, 1).fillTriangle(kx, ky, kx - 16, ky + 24, kx + 16, ky + 24)
    }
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
  const lunbo = placeAutoChar(scene, root, 'lunbo', 70, deckY, charH, 'idle')
  const kibobo = placeAutoChar(scene, root, 'kibobo', 95, deckY, charH, 'idle')
  const pupu = placeAutoChar(scene, root, 'pupu', 118, deckY, pupuH, 'idle')
  // Cast above hull art.
  for (const c of [lunbo, kibobo, pupu]) {
    if (c && boat) root.moveAbove(c.sprite, boat)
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
    setAutoCharPos(lunbo, boatX + Math.round(boatW * 0.42), deckY, charH)
    if (!lunbo) drawHero(g, boatX + 80, deckY - 6, 1.3)
    setAutoCharPos(kibobo, boatX + Math.round(boatW * 0.58), deckY, charH)
    if (!kibobo) drawHero(g, boatX + 110, deckY - 6, 1.3, 0xe07098)
    setAutoCharPos(pupu, boatX + Math.round(boatW * 0.72), deckY, pupuH)
    if (!pupu) drawPupu(g, boatX + 140, deckY - 4, 1.05)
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
  const lunbo = placeAutoChar(scene, root, 'lunbo', 84, feetY, heroH, 'idle')
  const kibobo = placeAutoChar(scene, root, 'kibobo', 130, feetY, heroH, 'idle')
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
      // Switch to walk once they leave cover.
      if (lunbo?.sprite instanceof Phaser.GameObjects.Sprite && scene.anims.exists('lunbo-walk')) {
        lunbo.sprite.play('lunbo-walk')
      }
      if (kibobo?.sprite instanceof Phaser.GameObjects.Sprite && scene.anims.exists('kibobo-run')) {
        kibobo.sprite.play('kibobo-run')
      }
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
    setAutoCharPos(lunbo, hx - 28, feetY, heroH)
    if (!lunbo) drawHero(g, hx - 28, feetY - 18, 1.3)
    setAutoCharPos(kibobo, hx + 32, feetY, heroH)
    if (!kibobo) drawHero(g, hx + 32, feetY - 18, 1.3, 0xe07098)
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
      const ai = root.getIndex(anchor.sprite)
      if (phase === 2) {
        const li = lunbo ? root.getIndex(lunbo.sprite) : ai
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
  const lunbo = placeAutoChar(scene, root, 'lunbo', x, step0, heroH, 'walk')
  const kibobo = placeAutoChar(scene, root, 'kibobo', x + 78, step0, heroH, 'walk')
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
    setAutoCharPos(lunbo, x, feetY, heroH)
    if (!lunbo) drawHero(g, x, feetY - 18, 1.3)
    setAutoCharPos(kibobo, x + 78, feetY, heroH)
    if (!kibobo) drawHero(g, x + 78, feetY - 18, 1.3, 0xe07098)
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
