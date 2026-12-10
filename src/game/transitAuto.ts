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
  root.add(img)
  return img
}

function autoUmbrella(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgRainRoad.key)
  let x = 80
  const hero = placeAutoChar(scene, root, 'aw5-char-lunbo', x, GAME_H - 60, 90, 0)
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', x + 36, GAME_H - 72, 48, 0)
  const umb = placeAutoProp(scene, root, AW6.umbrella.key, x, GAME_H - 90, 72, 72, 0.5, 1)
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
    const bx = x + 36
    const by = GAME_H - 88
    g.fillStyle(0x8a6030, 1).fillRoundedRect(bx - 22, by, 44, 28, 5)
    if (hero) hero.setPosition(x, GAME_H - 60)
    else drawHero(g, x, GAME_H - 78, 1.15)
    if (pupu) pupu.setPosition(bx, GAME_H - 72)
    else {
      g.fillStyle(0xe0a060, 1).fillCircle(bx, by + 6, 11)
      g.fillStyle(0x2a1810, 1).fillCircle(bx - 4, by + 3, 1.5).fillCircle(bx + 4, by + 3, 1.5)
    }
    if (umb) umb.setPosition(x, GAME_H - 90)
    else {
      g.fillStyle(0x4a80c0, 1).fillTriangle(x - 36, GAME_H - 118, x + 36, GAME_H - 118, x, GAME_H - 150)
      g.lineStyle(3, 0xc8c0b0, 1).lineBetween(x, GAME_H - 118, x, GAME_H - 90)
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
    if (pupu) pupu.setPosition(taxiX + 48, GAME_H - 100)
    else drawPupu(g, taxiX + 48, GAME_H - 128, 0.7)
    const kx = taxiX + 90 + Math.sin(t * 1.6) * 16
    const ky = GAME_H - 200 - Math.cos(t * 1.4) * 12
    g.lineStyle(1, 0xfff0d0, 0.9).lineBetween(taxiX + 70, GAME_H - 130, kx, ky + 16)
    g.fillStyle(0xe04050, 1).fillTriangle(kx, ky, kx - 14, ky + 22, kx + 14, ky + 22)
  }
  return { root, g, tick }
}

function autoFerry(scene: Phaser.Scene, shell: ReturnType<typeof mountShell>): AutoHooks {
  const { root, g } = shell
  const bg = placeAutoBg(scene, root, AW6.bgNightSea.key)
  let boatX = 40
  const lunbo = placeAutoChar(scene, root, 'aw5-char-lunbo', 70, GAME_H - 150, 56, 0)
  const kibobo = placeAutoChar(scene, root, 'aw5-char-kibobo', 95, GAME_H - 150, 56, 0)
  const pupu = placeAutoChar(scene, root, 'aw5-char-pupu', 118, GAME_H - 145, 36, 0)
  const boat = placeAutoProp(scene, root, AW6.ferry.key, boatX, GAME_H - 114, 100, 40, 0, 1)
  const tick = (_t: number, dt: number) => {
    boatX = Math.min(GAME_W - 120, boatX + 42 * (dt / 1000))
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
    if (boat) boat.setPosition(boatX, GAME_H - 114)
    else {
      g.fillStyle(0xe8e0d8, 1).fillRoundedRect(boatX, GAME_H - 150, 100, 36, 4)
      g.fillStyle(0xc04040, 1).fillRect(boatX + 10, GAME_H - 168, 50, 20)
      g.fillStyle(0x88c8f0, 0.4).fillEllipse(boatX + 50, GAME_H - 112, 90, 16)
    }
    if (lunbo) lunbo.setPosition(boatX + 30, GAME_H - 150)
    else drawHero(g, boatX + 30, GAME_H - 156, 0.75)
    if (kibobo) kibobo.setPosition(boatX + 55, GAME_H - 150)
    else drawHero(g, boatX + 55, GAME_H - 156, 0.75, 0xe07098)
    if (pupu) pupu.setPosition(boatX + 78, GAME_H - 145)
    else drawPupu(g, boatX + 78, GAME_H - 150, 0.55)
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
    if (lunbo) lunbo.setPosition(hx - 16, GAME_H - 80)
    else drawHero(g, hx - 16, GAME_H - 95, 0.95)
    if (kibobo) kibobo.setPosition(hx + 18, GAME_H - 80)
    else drawHero(g, hx + 18, GAME_H - 95, 0.95, 0xe07098)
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
