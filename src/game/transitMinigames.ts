/**
 * mini-3 transit minigames (Claude 定案 / docs/gdd/minigames-v1.md):
 * Playable (transit-trim): 1→2 bike-climb · 5→6 memory-pics · 8→9 電視搶答 · 9→10 photo
 * (+ 6→7 cage-chase in BikeScene)
 * Auto cutscenes (still exported, not started from TransitScene):
 *   2→3 umbrella · 3→4 kite · 4→5 ferry · 7→8 stealth
 * coffeeTrayGame kept for revive; 8→9 routes to goldfishQuiz TV mode.
 * Keep 6→7 chase in BikeScene. Do not delete ClawScene/BikeScene.
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput } from './touchInput'
import { floatText } from './fx'
import { isTouchDevice } from './phone'
import { p2Pad, btn as padBtn } from './gamepadBridge'
import { gradeResult, showSegmentBanner, type MiniKind } from './minigameFramework'
import { galleryMarkStory } from './galleryUnlock'
import type { Mini, RoundResult } from './minigames'
import { goldfishQuiz } from './membershipQuiz'
import {
  BIKE_ART,
  PHOTO_ART,
  addBikeClimbBg,
  BIKE_BG_DISPLAY_W,
  BIKE_BG_MAX_DRIFT,
  addMgBg,
  addMgSheetSprite,
  setSheetFrame,
  wireMgBackdrop,
  attachTextPill,
} from './minigameArt'
import {
  ensureFriendArt,
  friendTex,
  playFriendPose,
  type FriendId,
  type FriendPose,
} from './friends'
import { wireMinigamePause } from './minigamePause'

export type TransitId =
  | 'bike-climb'
  | 'umbrella'
  | 'kite'
  | 'ferry'
  | 'memory-pics'
  | 'stealth'
  | 'coffee-tray'
  | 'photo'

export const TRANSIT_BY_LEG: Record<string, TransitId> = {
  '1-2': 'bike-climb',
  '2-3': 'umbrella',
  '3-4': 'kite',
  '4-5': 'ferry',
  '5-6': 'memory-pics',
  '7-8': 'stealth',
  '8-9': 'coffee-tray',
  '9-10': 'photo',
}

export const TRANSIT_META: Record<
  TransitId,
  { name: string; kind: MiniKind; hint: string; tip: string }
> = {
  'bike-climb': {
    name: '單車上斜',
    kind: 'balance',
    hint: '左右交替踩，保持平衡',
    tip: '側風前會有預警，側身頂住。',
  },
  umbrella: {
    name: '撐傘送熊下山',
    kind: 'reaction',
    hint: '左右移傘，遮住籃入面嘅熊',
    tip: '雨點有影子預警，提早移過去。',
  },
  kite: {
    name: '放風箏過海',
    kind: 'reaction',
    hint: '上下移風箏，避開海鷗',
    tip: '海鷗有影子預警；任一隻過海就得。',
  },
  ferry: {
    name: '渡海小輪',
    kind: 'aim',
    hint: '左右轉舵，穿過浮標門',
    tip: '水流會推船，提早修正。',
  },
  'memory-pics': {
    name: '砌回憶',
    kind: 'memory',
    hint: '記住次序，再排返啱',
    tip: '預覽完就亂咗，逐張擺返位。',
  },
  stealth: {
    name: '避燈潛入',
    kind: 'timing',
    hint: '燈移開先郁，被照到返起點',
    tip: '轉燈前有預警；2P 只有被照到嗰個重來。',
  },
  'coffee-tray': {
    name: '端咖啡落樓',
    kind: 'balance',
    hint: '端穩托盤，一步步落樓',
    tip: '自動過場；略過亦可。',
  },
  photo: {
    name: '合照',
    kind: 'reaction',
    hint: '倒數完前擺啱剪影姿勢',
    tip: '睇剪影撳對應方向；1P 時噗噗自動。',
  },
}

/** Big transit title — keep clear of segment line at SEG_LABEL_Y (fix-play-1). */
const TITLE_Y = 36
/** 「第 N 段」status line — below title, above playfield. */
const SEG_LABEL_Y = 112

function frame(scene: Phaser.Scene, title: string, dim = 0.72) {
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 260)
  // Do not setInteractive — a full-screen hit target eats phone pad taps (fix-play-1).
  root.add(scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x0c0806, dim).setOrigin(0))
  const t = scene.add
    .text(GAME_W / 2, TITLE_Y, title, {
      fontFamily: FONT_UI,
      fontSize: '18px',
      color: '#ffe08a',
      stroke: '#2a1408',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
  const hint = scene.add
    .text(GAME_W / 2, GAME_H - 46, '', { fontFamily: FONT_UI, fontSize: '12px', color: '#f0dcb0', align: 'center' })
    .setOrigin(0.5)
  const barBg = scene.add.rectangle(GAME_W / 2, GAME_H - 72, 220, 10, 0x2a1a10).setStrokeStyle(2, 0xc8902a)
  const bar = scene.add.rectangle(GAME_W / 2 - 108, GAME_H - 72, 0, 6, 0xffc040).setOrigin(0, 0.5)
  root.add([t, hint, barBg, bar])
  attachTextPill(scene, hint, root)
  return { root, title: t, hint, bar }
}

/** Segment status label with readable dark pill (art-wire-8 follow-up). */
function segLabel(scene: Phaser.Scene, root: Phaser.GameObjects.Container, y = SEG_LABEL_Y) {
  const label = scene.add
    .text(GAME_W / 2, y, '', { fontFamily: FONT_UI, fontSize: '13px', color: '#ffe08a' })
    .setOrigin(0.5)
  root.add(label)
  attachTextPill(scene, label, root)
  return label
}

function finishRound(res: RoundResult, kind: MiniKind, medalId: string): RoundResult {
  const graded = gradeResult(res.good, res.total, kind, false, medalId)
  return { ...res, grade: graded.grade, medalId }
}

function ensureMgTex(scene: Phaser.Scene, key: string, url: string) {
  if (scene.textures.exists(key)) return
  scene.load.image(key, url)
  scene.load.start()
}

function ensureMgSheet(scene: Phaser.Scene, key: string, url: string, fw: number, fh: number) {
  if (scene.textures.exists(key)) return
  scene.load.spritesheet(key, url, { frameWidth: fw, frameHeight: fh })
  scene.load.start()
}

function twoP(scene: Phaser.Scene) {
  return scene.registry.get('playMode') === '2p'
}

function p1Attack(): boolean {
  return TouchInput.justPressed('attack') || TouchInput.justPressed('jump')
}

function p2AttackEdge(prev: boolean): { down: boolean; edge: boolean } {
  const pad = p2Pad()
  const down = !!(pad && (padBtn(pad, 0) || padBtn(pad, 1)))
  return { down, edge: down && !prev }
}

function heldLR(): { l: boolean; r: boolean; u: boolean; d: boolean } {
  return {
    l: TouchInput.isDown('left'),
    r: TouchInput.isDown('right'),
    u: TouchInput.isDown('up'),
    d: TouchInput.isDown('down'),
  }
}

// ── 1→2 單車上斜 ─────────────────────────────────────────────────────────

const CLIMB_SLOPE = [0.05, 0.1, 0.15] as const
const CLIMB_WIND = [3000, 2000, 1500] as const
const WARN_MS = 800
const CLIMB_PER_SEG = 12  // fix-play-8: was 4 (~36s→~110s)

export function bikeClimbGame(scene: Phaser.Scene): Mini<RoundResult> {
  const ui = frame(scene, TRANSIT_META['bike-climb'].name)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '兩架並排，左右交替踩' : isTouchDevice() ? '左右半邊交替踩' : '←→ 交替踩，平衡條唔好跌')
  // art-wire-4：山路背景＋三人踩單車 4 格；缺圖時用舊程式單車。
  ensureMgTex(scene, 'mg-medal-bike', '/art/minigames/medal-bike-climb.png')
  const bikeBg = addBikeClimbBg(scene, 0)
  const dim = ui.root.list[0] as Phaser.GameObjects.Rectangle | undefined
  if (dim && 'setFillStyle' in dim) dim.setFillStyle(0x0c0806, 0.25)
  ui.root.addAt(bikeBg, 1)
  const g = scene.add.graphics()
  const medalBadge = scene.textures.exists('mg-medal-bike')
    ? scene.add.image(GAME_W - 52, 86, 'mg-medal-bike').setDisplaySize(36, 36).setAlpha(0.9)
    : scene.add.circle(GAME_W - 52, 86, 16, 0xc8902a, 0.9)
  const label = segLabel(scene, ui.root)
  const bikeArtSprs: Phaser.GameObjects.Image[] = []
  const bikeSprs: Phaser.GameObjects.Container[] = []
  ui.root.add([g, medalBadge])

  const total = CLIMB_PER_SEG * 3
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  let lean = 0
  let lastPedal: -1 | 0 | 1 = 0
  let windIn = 0
  let windWarn = false
  let windDir = 0
  let trials = 0
  let settle = 0
  let activeBike = 0

  // bike-climb-1 review: visual progress along slope (x 0.18→0.82); scoring numbers untouched.
  const X0 = GAME_W * 0.18
  const X1 = GAME_W * 0.82
  const Y0 = GAME_H / 2 + 70
  const Y_RISE = 90
  const COOP_GAP = 60
  const climbProgress = () => res.good / Math.max(1, total)
  const leadAlongSlope = (p: number) => {
    const t = Phaser.Math.Clamp(p, 0, 1)
    return { x: X0 + t * (X1 - X0), y: Y0 - t * Y_RISE }
  }
  const targetsForProgress = (p: number) => {
    const lead = leadAlongSlope(p)
    if (!coop) return [{ x: lead.x, y: lead.y }]
    // Front / rear along the slope, 60px apart — never stacked on the same point.
    return [
      { x: lead.x, y: lead.y },
      { x: lead.x - COOP_GAP, y: lead.y + 6 },
    ]
  }
  const startTargets = targetsForProgress(0)
  const bikePos = startTargets.map((t) => ({ x: t.x, y: t.y }))

  /** art-props-1 style procedural bike fallback. */
  const mkBike = (tint: number, withPupu: boolean) => {
    const c = scene.add.container(0, 0)
    const gBike = scene.add.graphics()
    gBike.lineStyle(3, 0x2a2218, 1)
    gBike.strokeCircle(-16, 14, 11)
    gBike.strokeCircle(16, 14, 11)
    gBike.lineStyle(2, 0xc8c8d0, 1)
    gBike.strokeCircle(-16, 14, 7)
    gBike.strokeCircle(16, 14, 7)
    gBike.lineStyle(3, 0x1a1210, 1)
    gBike.lineBetween(-16, 14, 0, 0)
    gBike.lineBetween(0, 0, 16, 14)
    gBike.lineBetween(-8, 4, 10, 4)
    gBike.lineBetween(0, 0, 0, -10)
    gBike.fillStyle(0x3a2a20, 1).fillRect(-6, -4, 12, 4)
    gBike.lineStyle(3, 0x2a2218, 1).lineBetween(14, 6, 18, -6)
    gBike.fillStyle(tint, 1).fillRoundedRect(-10, -28, 20, 24, 4)
    gBike.fillStyle(0xffe0b8, 1).fillCircle(0, -36, 9)
    gBike.fillStyle(0x2a1810, 1).fillCircle(-3, -37, 1.5).fillCircle(3, -37, 1.5)
    gBike.fillStyle(0x3a4050, 1).fillRect(-8, -6, 6, 16).fillRect(2, -6, 6, 16)
    c.add(gBike)
    if (withPupu) {
      const basket = scene.add.graphics()
      basket.fillStyle(0x6a4a28, 1).fillRoundedRect(-28, -8, 16, 12, 2)
      basket.fillStyle(0xffe08a, 1).fillCircle(-20, -14, 7)
      basket.fillStyle(0xffb040, 1).fillEllipse(-20, -10, 8, 4)
      basket.fillStyle(0x2a1810, 1).fillCircle(-22, -15, 1.2).fillCircle(-18, -15, 1.2)
      c.add(basket)
    }
    ui.root.add(c)
    return c
  }
  const lunboArt = addMgSheetSprite(
    scene,
    BIKE_ART.lunbo.key,
    BIKE_ART.lunbo.url,
    BIKE_ART.lunbo.fw,
    BIKE_ART.lunbo.fh,
    bikePos[0]!.x,
    bikePos[0]!.y + 36,
    96,
    0,
  )
  const pupuArt = addMgSheetSprite(
    scene,
    BIKE_ART.pupu.key,
    BIKE_ART.pupu.url,
    BIKE_ART.pupu.fw,
    BIKE_ART.pupu.fh,
    bikePos[0]!.x - 36,
    bikePos[0]!.y + 28,
    56,
    0,
  )
  ui.root.add([lunboArt, pupuArt])
  bikeArtSprs.push(lunboArt)
  let kiboboArt: Phaser.GameObjects.Image | null = null
  if (coop) {
    kiboboArt = addMgSheetSprite(
      scene,
      BIKE_ART.kibobo.key,
      BIKE_ART.kibobo.url,
      BIKE_ART.kibobo.fw,
      BIKE_ART.kibobo.fh,
      bikePos[1]!.x,
      bikePos[1]!.y + 36,
      96,
      0,
    )
    ui.root.add(kiboboArt)
    bikeArtSprs.push(kiboboArt)
  }
  bikeSprs.push(mkBike(0x4a90d0, true))
  if (coop) bikeSprs.push(mkBike(0xe080a0, false))
  let pedalFrame = 0

  const animateClimb = (ok: boolean) => {
    const n = coop ? 2 : 1
    for (let i = 0; i < n; i++) scene.tweens.killTweensOf(bikePos[i]!)
    if (ok) {
      const targets = targetsForProgress(climbProgress())
      for (let i = 0; i < n; i++) {
        const t = targets[i]!
        scene.tweens.add({
          targets: bikePos[i]!,
          x: t.x,
          y: t.y,
          duration: 250,
          ease: 'Sine.out',
        })
      }
      // Parallax: drift bg left, clamped so the wider art never shows a black edge.
      const step = BIKE_BG_MAX_DRIFT / Math.max(1, total)
      const targetBgX = Math.max(bikeBg.x - step, -BIKE_BG_MAX_DRIFT)
      scene.tweens.killTweensOf(bikeBg)
      scene.tweens.add({
        targets: bikeBg,
        x: targetBgX,
        duration: 250,
        ease: 'Sine.out',
      })
    } else {
      for (let i = 0; i < n; i++) {
        const bp = bikePos[i]!
        const baseX = bp.x
        scene.tweens.add({
          targets: bp,
          x: baseX + 3,
          duration: 75,
          yoyo: true,
          repeat: 1,
          ease: 'Sine.inOut',
          onComplete: () => {
            bp.x = baseX
          },
        })
      }
    }
  }

  const draw = () => {
    g.clear()
    const slope = CLIMB_SLOPE[seg - 1]!
    const hasArt = scene.textures.exists(BIKE_ART.lunbo.key)
    for (const c of bikeSprs) c.setVisible(!hasArt)
    lunboArt.setVisible(hasArt)
    pupuArt.setVisible(hasArt)
    if (kiboboArt) kiboboArt.setVisible(hasArt)
    if (!hasArt) {
      // Same wide + scrolled layout as bike-bg so procedural mountain never shows a black edge.
      const ox = bikeBg.x
      const bw = BIKE_BG_DISPLAY_W
      g.fillStyle(0x3a6040, 1).fillTriangle(
        ox + 40,
        GAME_H - 90,
        ox + bw - 40,
        GAME_H - 90 - slope * 420,
        ox + bw - 40,
        GAME_H - 90,
      )
      g.fillStyle(0x5a5040, 0.85).fillRect(ox + 40, GAME_H - 96, bw - 80, 10)
    }
    const n = coop ? 2 : 1
    for (let i = 0; i < n; i++) {
      const x = bikePos[i]!.x
      const y = bikePos[i]!.y + lean * (i === activeBike ? 1 : 0.4) * 40
      const spr = bikeSprs[i]!
      spr.setPosition(x, y)
      spr.setAngle(lean * (i === activeBike ? 18 : 8))
      if (i === 0) {
        lunboArt.setPosition(x, y + 36).setAngle(lean * (i === activeBike ? 12 : 6))
        pupuArt.setPosition(x - 34, y + 28).setAngle(lean * 6)
        setSheetFrame(lunboArt, pedalFrame)
        setSheetFrame(pupuArt, pedalFrame)
      } else if (kiboboArt) {
        kiboboArt.setPosition(x, y + 36).setAngle(lean * (i === activeBike ? 12 : 6))
        setSheetFrame(kiboboArt, pedalFrame)
      }
    }
    const mx = GAME_W / 2
    const my = 140
    g.fillStyle(0x2a1a10, 1).fillRect(mx - 60, my, 120, 8)
    g.fillStyle(Math.abs(lean) > 0.7 ? 0xe05050 : 0x50e070, 1).fillRect(mx - 4 + lean * 56, my - 4, 8, 16)
    if (windWarn) {
      g.fillStyle(0xffe08a, 0.5).fillTriangle(windDir < 0 ? 80 : GAME_W - 80, 160, windDir < 0 ? 40 : GAME_W - 40, 180, windDir < 0 ? 80 : GAME_W - 80, 200)
      label.setText('側風嚟喇！')
    } else {
      label.setText(`第 ${seg} 段　成功 ${res.good}／${total}`)
    }
    ui.bar.width = 216 * climbProgress()
  }

  const beginSeg = () => {
    lean = 0
    lastPedal = 0
    windIn = CLIMB_WIND[seg - 1]!
    windWarn = false
    trials = 0
    settle = 0
    activeBike = seg % 2 === 0 ? 1 : 0
    if (!coop) activeBike = 0
    void showSegmentBanner(scene, seg as 1 | 2 | 3)
    draw()
  }

  const scoreTrial = (ok: boolean) => {
    if (finished || settle > 0) return
    trials++
    if (ok) {
      res.good++
      SFX.coin()
      floatText(scene, GAME_W / 2, 150, '穩！', '#80ff90', { size: 14, dur: 500 })
      animateClimb(true)
    } else {
      SFX.blip(220)
      floatText(scene, GAME_W / 2, 150, '歪咗', '#ff8a6a', { size: 14, dur: 500 })
      lean = Phaser.Math.Clamp(lean + (Math.random() > 0.5 ? 0.35 : -0.35), -1, 1)
      animateClimb(false)
    }
    settle = 400
    if (trials >= CLIMB_PER_SEG) {
      if (seg >= 3) endAll()
      else {
        seg++
        scene.time.delayedCall(500, beginSeg)
      }
    }
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'balance', 'bike-climb'))
    // Summit line only when climb progress bar hits 100%; gold keeps the stronger line.
    if (res.grade === 'gold') ui.title.setText('一路冇跌！')
    else if (climbProgress() >= 1) ui.title.setText('到斜頂喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const onKey = (e: KeyboardEvent) => {
    if (finished || settle > 0) return
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') pedal(-1)
    if (e.code === 'ArrowRight' || e.code === 'KeyD') pedal(1)
  }

  const pedal = (dir: -1 | 1) => {
    if (finished || settle > 0) return
    pedalFrame = (pedalFrame + 1) % 4
    if (lastPedal === dir) {
      lean = Phaser.Math.Clamp(lean + dir * 0.12, -1, 1)
      draw()
      return
    }
    lastPedal = dir
    const slope = CLIMB_SLOPE[seg - 1]!
    lean = Phaser.Math.Clamp(lean - dir * 0.08 + slope * 0.02, -1, 1)
    if (Math.abs(lean) < 0.55) scoreTrial(true)
    draw()
  }

  const onTap = (p: Phaser.Input.Pointer) => {
    if (finished || settle > 0) return
    // HD canvas is 1280×720 with cam zoom; half-screen uses worldX (640 space), not raw p.x.
    const wx = typeof p.worldX === 'number' ? p.worldX : p.x / 2
    pedal(wx < GAME_W / 2 ? -1 : 1)
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (settle > 0) {
      settle -= dt
      draw()
      return
    }
    const slope = CLIMB_SLOPE[seg - 1]!
    lean = Phaser.Math.Clamp(lean + slope * 0.0004 * dt, -1, 1)
    if (TouchInput.justPressed('left')) pedal(-1)
    if (TouchInput.justPressed('right')) pedal(1)
    windIn -= dt
    if (!windWarn && windIn <= WARN_MS) {
      windWarn = true
      windDir = Math.random() > 0.5 ? 1 : -1
      SFX.blip(400)
    }
    if (windIn <= 0) {
      lean = Phaser.Math.Clamp(lean + windDir * 0.45, -1, 1)
      windWarn = false
      windIn = CLIMB_WIND[seg - 1]!
      const ok = Math.abs(lean) < 0.85
      if (!ok) lean = Phaser.Math.Clamp(lean, -0.9, 0.9)
      scoreTrial(ok)
    }
    if (Math.abs(lean) >= 1) {
      lean = 0
      scoreTrial(false)
    }
    draw()
  }

  const destroy = () => {
    finished = true
    for (const bp of bikePos) scene.tweens.killTweensOf(bp)
    scene.tweens.killTweensOf(bikeBg)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    scene.events.off('update', tick)
    ui.root.destroy(true)
    resolve(res)
  }

  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  scene.events.on('update', tick)
  beginSeg()
  return { done, destroy }
}

// ── 2→3 撐傘送熊下山 ─────────────────────────────────────────────────────

const UMB_RAIN = [30, 36, 42] as const  // fix-play-8: was [4,5,6]

export function umbrellaGame(scene: Phaser.Scene): Mini<RoundResult> {
  const ui = frame(scene, TRANSIT_META.umbrella.name)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '兩人一齊移傘遮熊' : isTouchDevice() ? '左右拖／撳半邊移傘' : '←→ 移傘，遮住雨點')
  wireMgBackdrop(scene, ui.root, 'umbrella-bg', '/art/mini2/umbrella-bg.jpg')
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  const umbArt = scene.textures.exists('umbrella')
    ? scene.add.image(GAME_W / 2, GAME_H / 2, 'umbrella').setOrigin(0.5, 0.85).setDisplaySize(84, 72)
    : null
  ui.root.add(g)
  if (umbArt) ui.root.add(umbArt)

  // fix-play-8 §3: rescued friend sprite along mud road (wave/cheer; no walk strip).
  ensureFriendArt(scene)
  const friendId: FriendId = scene.textures.exists(friendTex('ginger'))
    ? 'ginger'
    : scene.textures.exists(friendTex('fleecy'))
      ? 'fleecy'
      : 'ginger'
  const bearSpr = scene.add.sprite(0, 0, friendTex(friendId)).setOrigin(0.5, 1)
  playFriendPose(bearSpr, friendId, 'wave')
  ui.root.add(bearSpr)

  const PATH_X0 = 0.15 * GAME_W
  const PATH_Y0 = 0.55 * GAME_H
  const PATH_X1 = 0.85 * GAME_W
  const PATH_Y1 = 0.95 * GAME_H
  const UMB_HEAD_OFF = 40

  const total = UMB_RAIN[0]! + UMB_RAIN[1]! + UMB_RAIN[2]!
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  let umbX = GAME_W / 2
  let bearX = PATH_X0
  let bearY = PATH_Y0
  let rainDone = 0
  let poseT = 0
  let pose: FriendPose = 'wave'
  let drops: { x: number; y: number; warn: number; falling: boolean; done: boolean }[] = []
  let spawnLeft = 0
  let spawnIn = 0
  let settle = 0

  const pathAt = (t: number) => {
    const u = Phaser.Math.Clamp(t, 0, 1)
    return { x: PATH_X0 + (PATH_X1 - PATH_X0) * u, y: PATH_Y0 + (PATH_Y1 - PATH_Y0) * u }
  }

  const draw = () => {
    g.clear()
    // fix-play-8 §3: no dark diagonal path line; friend sprite replaces basket+circle bear.
    const umbY = bearY - UMB_HEAD_OFF
    bearSpr.setPosition(bearX, bearY).setVisible(true)
    if (umbArt) {
      umbArt.setPosition(umbX, umbY).setVisible(true)
    } else {
      g.fillStyle(0x4a80c0, 1).fillTriangle(umbX - 40, umbY - 40, umbX + 40, umbY - 40, umbX, umbY - 76)
      g.lineStyle(3, 0xc8c0b0, 1).lineBetween(umbX, umbY - 40, umbX, umbY)
    }
    for (const d of drops) {
      if (d.warn > 0 && !d.falling) {
        g.fillStyle(0x6080a0, 0.35).fillEllipse(d.x, bearY + 8, 16, 8)
      }
      if (d.falling || d.warn <= 0) {
        g.fillStyle(0xa0c8ff, 1).fillCircle(d.x, d.y, 5)
      }
    }
    label.setText(`第 ${seg} 段　擋到 ${res.good}／${total}`)
    ui.bar.width = 216 * (res.good / total)
  }

  const beginSeg = () => {
    spawnLeft = UMB_RAIN[seg - 1]!
    spawnIn = 400
    drops = []
    settle = 0
    void showSegmentBanner(scene, seg as 1 | 2 | 3)
    draw()
  }

  const spawn = () => {
    const x = Phaser.Math.Clamp(bearX + Phaser.Math.Between(-90, 90), 60, GAME_W - 60)
    drops.push({ x, y: Math.max(90, bearY - 120), warn: WARN_MS, falling: false, done: false })
    spawnLeft--
    spawnIn = 900 - seg * 120
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'reaction', 'umbrella'))
    ui.title.setText(res.grade === 'gold' ? '熊仔乾晒！' : '到夜市喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    const h = heldLR()
    const spd = 220
    if (h.l) umbX -= spd * (dt / 1000)
    if (h.r) umbX += spd * (dt / 1000)
    umbX = Phaser.Math.Clamp(umbX, 50, GAME_W - 50)

    // Bear walks the mud road over the whole minigame (same rain pacing).
    const pt = pathAt(rainDone / total)
    bearX = pt.x
    bearY = pt.y
    poseT += dt
    if (poseT >= 280) {
      poseT = 0
      pose = pose === 'wave' ? 'cheer' : 'wave'
      playFriendPose(bearSpr, friendId, pose)
    }

    if (spawnLeft > 0) {
      spawnIn -= dt
      if (spawnIn <= 0) spawn()
    }

    for (const d of drops) {
      if (d.done) continue
      if (!d.falling) {
        d.warn -= dt
        if (d.warn <= 0) d.falling = true
      } else {
        d.y += (180 + seg * 40) * (dt / 1000)
        // Land near bear head height; cover hitbox number unchanged.
        if (d.y >= bearY - 20) {
          d.done = true
          rainDone++
          const covered = Math.abs(d.x - umbX) < 42
          if (covered) {
            res.good++
            SFX.coin()
          } else {
            SFX.blip(200)
            floatText(scene, d.x, d.y, '濕咗', '#ff8a6a', { size: 12, dur: 450 })
          }
        }
      }
    }

    const pending = drops.some((d) => !d.done) || spawnLeft > 0
    if (!pending && settle <= 0) {
      settle = 1
      if (seg >= 3) endAll()
      else {
        seg++
        scene.time.delayedCall(450, beginSeg)
      }
    }
    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    if (pause.frozen()) return
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') umbX -= 28
    if (e.code === 'ArrowRight' || e.code === 'KeyD') umbX += 28
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (pause.frozen()) return
    umbX = Phaser.Math.Clamp(p.x, 50, GAME_W - 50)
  }

  const destroy = () => {
    finished = true
    pause.destroy()
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
  })

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginSeg()
  return { done, destroy }
}

// ── 3→4 放風箏過海 ───────────────────────────────────────────────────────

const KITE_BIRDS = [24, 32, 40] as const  // fix-play-8: was [4,7,10]
const KITE_SPD = [80, 110, 140] as const

export function kiteGame(scene: Phaser.Scene): Mini<RoundResult> {
  ensureMgSheet(scene, 'mg-kite', '/art/minigames/kite.png', 28, 32)
  ensureMgSheet(scene, 'mg-bird', '/art/minigames/bird.png', 24, 20)
  const ui = frame(scene, TRANSIT_META.kite.name, 0.55)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '兩隻風箏，任一過海就得' : isTouchDevice() ? '上下半邊移風箏' : '↑↓ 移風箏避開海鷗')
  wireMgBackdrop(scene, ui.root, 'kite-bg', '/art/mini2/kite-bg.jpg')
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  const kiteArts: Phaser.GameObjects.Image[] = []
  ui.root.add(g)

  const total = KITE_BIRDS[0]! + KITE_BIRDS[1]! + KITE_BIRDS[2]!
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  type Kite = { x: number; y: number; alive: boolean; done: boolean }
  type Bird = { x: number; y: number; warn: number; flying: boolean; hit: boolean; scored: boolean }
  let kites: Kite[] = []
  let birds: Bird[] = []
  let spawnLeft = 0
  let spawnIn = 0
  let crossed = false

  const draw = () => {
    g.clear()
    // art-wire-8 follow-up: hide old sea / pier fills so kite-bg shows (hitboxes unchanged).
    g.fillStyle(0x1a3048, 0).fillRect(0, GAME_H / 2 + 40, GAME_W, GAME_H / 2)
    g.fillStyle(0xc8b080, 0).fillRect(0, GAME_H / 2 + 36, 70, 50)
    g.fillStyle(0xc8b080, 0).fillRect(GAME_W - 70, GAME_H / 2 + 36, 70, 50)
    for (const img of kiteArts) img.setVisible(false)
    let ki = 0
    for (const k of kites) {
      if (!k.alive) continue
      g.lineStyle(1, 0xf0e0c0, 0.7).lineBetween(40, GAME_H / 2 + 50, k.x, k.y)
      // art-wire-8: mini2/kite.png with angle following the string
      if (scene.textures.exists('kite')) {
        while (kiteArts.length <= ki) {
          const img = scene.add.image(0, 0, 'kite').setDisplaySize(36, 40)
          ui.root.add(img)
          kiteArts.push(img)
        }
        const ang = Phaser.Math.RadToDeg(Math.atan2(k.y - (GAME_H / 2 + 50), k.x - 40)) - 90
        kiteArts[ki]!.setPosition(k.x, k.y).setAngle(ang).setVisible(true)
        ki++
      } else {
        g.fillStyle(0xe05050, 1).fillTriangle(k.x, k.y - 16, k.x - 14, k.y + 12, k.x + 14, k.y + 12)
      }
    }
    for (const b of birds) {
      if (b.warn > 0 && !b.flying) g.fillStyle(0x405060, 0.4).fillEllipse(b.x, b.y + 18, 22, 10)
      if (b.flying || b.warn <= 0) {
        g.fillStyle(0xe8e8f0, 1).fillTriangle(b.x - 12, b.y, b.x + 12, b.y, b.x, b.y - 8)
        g.fillStyle(0xc0c0d0, 1).fillCircle(b.x, b.y, 6)
      }
    }
    label.setText(crossed ? `第 ${seg} 段　過咗！` : `第 ${seg} 段　避開 ${res.good}／${total}`)
    ui.bar.width = 216 * (res.good / Math.max(1, total))
  }

  const beginSeg = () => {
    crossed = false
    spawnLeft = KITE_BIRDS[seg - 1]!
    spawnIn = 500
    birds = []
    kites = coop
      ? [
          { x: 120, y: GAME_H / 2 - 20, alive: true, done: false },
          { x: 120, y: GAME_H / 2 + 20, alive: true, done: false },
        ]
      : [{ x: 120, y: GAME_H / 2, alive: true, done: false }]
    void showSegmentBanner(scene, seg as 1 | 2 | 3)
    draw()
  }

  const endSeg = () => {
    if (seg >= 3) endAll()
    else {
      seg++
      scene.time.delayedCall(500, beginSeg)
    }
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'reaction', 'kite'))
    ui.title.setText(res.grade === 'gold' ? '條線冇斷！' : '過咗海喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const tick = (_t: number, dt: number) => {
    if (finished || crossed) return
    const h = heldLR()
    const spd = 160
    if (kites[0]) {
      if (h.u) kites[0].y -= spd * (dt / 1000)
      if (h.d) kites[0].y += spd * (dt / 1000)
      kites[0].y = Phaser.Math.Clamp(kites[0].y, 100, GAME_H / 2 + 30)
      kites[0].x += 36 * (dt / 1000)
    }
    if (coop && kites[1]) {
      // P2: alternate with touch right half / pad — approximate with opposite vertical bias from P1 attack held
      const pad = p2Pad()
      const p2u = !!(pad && pad.axes?.[1] !== undefined && pad.axes[1]! < -0.35)
      const p2d = !!(pad && pad.axes?.[1] !== undefined && pad.axes[1]! > 0.35)
      if (p2u) kites[1].y -= spd * (dt / 1000)
      if (p2d) kites[1].y += spd * (dt / 1000)
      // touch: right half vertical from pointer — keep gentle auto drift if no pad
      if (!p2u && !p2d) kites[1].y += Math.sin(scene.time.now / 500) * 0.3
      kites[1].y = Phaser.Math.Clamp(kites[1].y, 100, GAME_H / 2 + 30)
      kites[1].x += 36 * (dt / 1000)
    }

    if (spawnLeft > 0) {
      spawnIn -= dt
      if (spawnIn <= 0) {
        birds.push({
          x: Phaser.Math.Between(200, GAME_W - 80),
          y: Phaser.Math.Between(110, GAME_H / 2 + 20),
          warn: WARN_MS,
          flying: false,
          hit: false,
          scored: false,
        })
        spawnLeft--
        spawnIn = 700 - seg * 80
      }
    }

    const birdSpd = KITE_SPD[seg - 1]!
    for (const b of birds) {
      if (!b.flying) {
        b.warn -= dt
        if (b.warn <= 0) b.flying = true
      } else {
        b.x -= birdSpd * (dt / 1000)
      }
      for (const k of kites) {
        if (!k.alive) continue
        if (b.flying && !b.hit && Math.hypot(b.x - k.x, b.y - k.y) < 22) {
          b.hit = true
          k.alive = false
          SFX.blip(180)
        }
      }
      if (b.flying && !b.scored && !b.hit && b.x < 40) {
        b.scored = true
        res.good++
        SFX.coin()
      }
    }

    for (const k of kites) {
      if (k.alive && k.x >= GAME_W - 80) {
        k.done = true
        crossed = true
        // remaining birds count as avoided if not hit
        for (const b of birds) {
          if (!b.scored && !b.hit) {
            b.scored = true
            res.good++
          }
        }
        // credit unspawned birds as avoided (got across early)
        res.good += spawnLeft
        spawnLeft = 0
        SFX.win()
        floatText(scene, GAME_W / 2, 140, '過海！', '#80ff90', { size: 16, dur: 700 })
        scene.time.delayedCall(600, endSeg)
        break
      }
    }

    // all kites down
    if (kites.every((k) => !k.alive) && !crossed) {
      crossed = true
      scene.time.delayedCall(500, endSeg)
    }

    // timeout if birds done and no cross
    if (spawnLeft <= 0 && birds.every((b) => b.scored || b.hit || b.x < 0) && !crossed && kites.some((k) => k.alive)) {
      // push kites to finish naturally — if still short of shore, fail segment
      if (kites.every((k) => !k.alive || k.x < GAME_W - 80)) {
        crossed = true
        scene.time.delayedCall(400, endSeg)
      }
    }

    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    if (!kites[0]) return
    if (e.code === 'ArrowUp' || e.code === 'KeyW') kites[0].y -= 24
    if (e.code === 'ArrowDown' || e.code === 'KeyS') kites[0].y += 24
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (coop && p.x > GAME_W / 2 && kites[1]) kites[1].y = Phaser.Math.Clamp(p.y, 100, GAME_H / 2 + 30)
    else if (kites[0]) kites[0].y = Phaser.Math.Clamp(p.y, 100, GAME_H / 2 + 30)
  }

  const destroy = () => {
    finished = true
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginSeg()
  return { done, destroy }
}

// ── 4→5 渡海小輪 ─────────────────────────────────────────────────────────

const FERRY_W = [120, 90, 70] as const
const FERRY_CUR = [0, 20, 40] as const
const FERRY_GATES = 18  // fix-play-8: was 6

export function ferryGame(scene: Phaser.Scene): Mini<RoundResult> {
  ensureMgSheet(scene, 'mg-ferry', '/art/minigames/ferry.png', 24, 20)
  ensureMgSheet(scene, 'mg-wave', '/art/minigames/wave.png', 48, 24)
  // Prefer mini2/buoy.png when present (may be missing).
  if (!scene.textures.exists('buoy') && !scene.textures.exists('m2-buoy')) {
    scene.load.image('buoy', '/art/mini2/buoy.png')
    scene.load.start()
  }
  const ui = frame(scene, TRANSIT_META.ferry.name, 0.5)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '每段換人掌舵' : isTouchDevice() ? '左右移船過閘' : '←→ 轉舵過浮標門')
  wireMgBackdrop(scene, ui.root, 'ferry-bg', '/art/mini2/ferry-bg.jpg')
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  // fix-play-8 §5: boat fixed on sea near bottom; player only steers L/R.
  const BOAT_Y = 0.88 * GAME_H
  const HORIZON_Y = 0.58 * GAME_H
  const DRAW_MIN_Y = SEG_LABEL_Y + 28
  const ferryArt = scene.textures.exists('ferry')
    ? scene.add.image(GAME_W / 2, BOAT_Y, 'ferry').setOrigin(0.5).setDisplaySize(48, 36)
    : null
  ui.root.add(g)
  if (ferryArt) ui.root.add(ferryArt)

  const buoyKey = scene.textures.exists('buoy')
    ? 'buoy'
    : scene.textures.exists('m2-buoy')
      ? 'm2-buoy'
      : null
  const buoyImgs: Phaser.GameObjects.Image[] = []

  const total = FERRY_GATES * 3
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  let boatX = GAME_W / 2
  const boatY = BOAT_Y
  type Gate = { y: number; cx: number; passed: boolean; hit: boolean }
  let gates: Gate[] = []
  let gateI = 0
  let steerWho = 0 // 0=P1 1=P2 alternate per seg
  let segDone = false

  const gateScale = (y: number) => {
    const t = Phaser.Math.Clamp((y - HORIZON_Y) / Math.max(1, BOAT_Y - HORIZON_Y), 0, 1)
    return 0.45 + t * 0.85
  }

  const drawBuoy = (x: number, y: number, sc: number, slot: number) => {
    if (y < DRAW_MIN_Y) return
    const key = buoyKey && scene.textures.exists(buoyKey) ? buoyKey : null
    if (key) {
      while (buoyImgs.length <= slot) {
        const img = scene.add.image(0, 0, key).setVisible(false)
        ui.root.add(img)
        buoyImgs.push(img)
      }
      const img = buoyImgs[slot]!
      img.setTexture(key).setPosition(x, y).setDisplaySize(18 * sc, 28 * sc).setVisible(true)
      return
    }
    // Fallback: red/white cylinder circles.
    const r = 7 * sc
    g.fillStyle(0xe01828, 1).fillCircle(x, y - r * 0.35, r)
    g.fillStyle(0xf8f4f0, 1).fillCircle(x, y + r * 0.45, r * 0.85)
    g.fillStyle(0xe01828, 1).fillCircle(x, y + r * 1.15, r * 0.7)
  }

  const draw = () => {
    g.clear()
    for (const img of buoyImgs) img.setVisible(false)
    g.fillStyle(0x1a3858, 0).fillRect(0, 90, GAME_W, GAME_H - 90)
    const w = FERRY_W[seg - 1]!
    let bi = 0
    for (const gt of gates) {
      if (gt.passed || gt.hit) continue
      const sc = gateScale(gt.y)
      const half = (w / 2) * sc
      // No gold line between buoys — gap is the gate.
      drawBuoy(gt.cx - half, gt.y, sc, bi++)
      drawBuoy(gt.cx + half, gt.y, sc, bi++)
    }
    if (ferryArt) {
      ferryArt.setPosition(boatX, boatY).setVisible(true)
    } else {
      g.fillStyle(0xd0d8e0, 1).fillEllipse(boatX, boatY, 36, 18)
      g.fillStyle(0x4a80c0, 1).fillRect(boatX - 4, boatY - 22, 8, 16)
    }
    label.setText(
      `第 ${seg} 段　門 ${Math.min(gateI + 1, FERRY_GATES)}／${FERRY_GATES}${coop ? (steerWho ? '　P2舵' : '　P1舵') : ''}`,
    )
    ui.bar.width = 216 * (res.good / total)
  }

  const beginSeg = () => {
    boatX = GAME_W / 2
    gateI = 0
    segDone = false
    steerWho = coop ? (seg - 1) % 2 : 0
    gates = []
    // Stagger from slightly above horizon; drift toward boat while scaling up.
    const spacing = 36
    for (let i = 0; i < FERRY_GATES; i++) {
      gates.push({
        y: HORIZON_Y - i * spacing,
        cx: GAME_W / 2 + Phaser.Math.Between(-80, 80),
        passed: false,
        hit: false,
      })
    }
    void showSegmentBanner(scene, seg as 1 | 2 | 3)
    draw()
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'aim', 'ferry'))
    ui.title.setText(res.grade === 'gold' ? '對岸到喇！' : '靠岸喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    const cur = FERRY_CUR[seg - 1]!
    boatX += (Math.sin(scene.time.now / 800) * cur) * (dt / 1000)
    const h = heldLR()
    let steerL = h.l
    let steerR = h.r
    if (coop && steerWho === 1) {
      const pad = p2Pad()
      steerL = !!(pad && (pad.axes?.[0] ?? 0) < -0.35)
      steerR = !!(pad && (pad.axes?.[0] ?? 0) > 0.35)
      // touch left/right still works for whoever's turn on phone
      if (isTouchDevice()) {
        steerL = h.l
        steerR = h.r
      }
    }
    if (steerL) boatX -= 200 * (dt / 1000)
    if (steerR) boatX += 200 * (dt / 1000)
    boatX = Phaser.Math.Clamp(boatX, 40, GAME_W - 40)

    // Gates drift from horizon toward fixed boat (same ~28px/s approach as old boat climb).
    const approach = 28 * (dt / 1000)
    const w = FERRY_W[seg - 1]!
    for (const gt of gates) {
      if (gt.passed || gt.hit) continue
      gt.y += approach
      if (Math.abs(boatY - gt.y) < 10) {
        if (Math.abs(boatX - gt.cx) <= w / 2 - 8) {
          gt.passed = true
          res.good++
          gateI++
          SFX.coin()
        } else {
          gt.hit = true
          gateI++
          SFX.blip(200)
          floatText(scene, boatX, boatY - 20, '撞到', '#ff8a6a', { size: 12, dur: 450 })
        }
      }
    }

    if (!segDone && gates.every((gt) => gt.passed || gt.hit)) {
      segDone = true
      if (seg >= 3) endAll()
      else {
        seg++
        scene.time.delayedCall(400, beginSeg)
      }
    }
    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    if (pause.frozen()) return
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') boatX -= 20
    if (e.code === 'ArrowRight' || e.code === 'KeyD') boatX += 20
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (pause.frozen()) return
    boatX = Phaser.Math.Clamp(p.x, 40, GAME_W - 40)
  }

  const destroy = () => {
    finished = true
    pause.destroy()
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
  })

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginSeg()
  return { done, destroy }
}

// ── 5→6 砌回憶 ───────────────────────────────────────────────────────────

const MEM_N = [18, 24, 30] as const  // fix-play-8: was [6,8,10]
const MEM_PREVIEW = [5000, 4000, 3000] as const
const MEM_COLORS = [0xe08060, 0x60a0e0, 0x70c070, 0xe0c050, 0xc070c0, 0x70c0c0, 0xe09090, 0x90a0e0, 0xa0e090, 0xe0b070]

export function memoryPicsGame(scene: Phaser.Scene): Mini<RoundResult> {
  ensureMgTex(scene, 'mg-puzzle', '/art/minigames/puzzle-cell.png')
  const ui = frame(scene, TRANSIT_META['memory-pics'].name)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '輪流擺一張' : isTouchDevice() ? '撳圖放去光標位' : '←→揀，攻擊鍵放')
  wireMgBackdrop(scene, ui.root, 'album-bg', '/art/mini2/album-bg.jpg')
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  ui.root.add(g)

  const total = MEM_N[0]! + MEM_N[1]! + MEM_N[2]!
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  let phase: 'preview' | 'play' = 'preview'
  let phaseT = 0
  let order: number[] = []
  let shuffled: number[] = []
  let placed: (number | null)[] = []
  let cursor = 0
  let poolCursor = 0
  let turn = 0

  const layout = (n: number) => {
    const cols = n <= 6 ? 3 : n <= 8 ? 4 : 5
    const gap = 56
    const x0 = GAME_W / 2 - ((cols - 1) * gap) / 2
    const y0 = GAME_H / 2 - 10
    return Array.from({ length: n }, (_, i) => ({
      x: x0 + (i % cols) * gap,
      y: y0 + Math.floor(i / cols) * gap,
    }))
  }

  const drawPic = (x: number, y: number, id: number, focus: boolean) => {
    g.fillStyle(MEM_COLORS[id % MEM_COLORS.length]!, 1).fillRoundedRect(x - 20, y - 20, 40, 40, 4)
    g.fillStyle(0xfff8e0, 0.9).fillCircle(x - 6, y - 4, 4)
    g.lineStyle(2, focus ? 0x8ad0ff : 0x2a1810, 1).strokeRoundedRect(x - 20, y - 20, 40, 40, 4)
    g.fillStyle(0x1a1010, 1)
    // tiny number mark
  }

  const draw = () => {
    g.clear()
    const n = order.length
    const spots = layout(n)
    if (phase === 'preview') {
      for (let i = 0; i < n; i++) drawPic(spots[i]!.x, spots[i]!.y, order[i]!, false)
      label.setText(`記住次序… ${Math.ceil(phaseT / 1000)}`)
    } else {
      for (let i = 0; i < n; i++) {
        const v = placed[i]
        if (v != null) drawPic(spots[i]!.x, spots[i]!.y, v, i === cursor)
        else {
          g.fillStyle(0x2a2218, 1).fillRoundedRect(spots[i]!.x - 20, spots[i]!.y - 20, 40, 40, 4)
          if (i === cursor) g.lineStyle(2, 0x8ad0ff, 1).strokeRoundedRect(spots[i]!.x - 20, spots[i]!.y - 20, 40, 40, 4)
        }
      }
      // pool
      const poolY = GAME_H - 110
      for (let i = 0; i < shuffled.length; i++) {
        const x = GAME_W / 2 - ((shuffled.length - 1) * 44) / 2 + i * 44
        drawPic(x, poolY, shuffled[i]!, i === poolCursor)
      }
      label.setText(`第 ${seg} 段　擺 ${placed.filter((x) => x != null).length}／${n}${coop ? (turn ? '　P2' : '　P1') : ''}`)
    }
    ui.bar.width = 216 * (res.good / total)
  }

  const beginSeg = () => {
    const n = MEM_N[seg - 1]!
    order = Array.from({ length: n }, (_, i) => i)
    shuffled = Phaser.Utils.Array.Shuffle([...order])
    placed = Array.from({ length: n }, () => null)
    cursor = 0
    poolCursor = 0
    turn = 0
    phase = 'preview'
    phaseT = MEM_PREVIEW[seg - 1]!
    void showSegmentBanner(scene, seg as 1 | 2 | 3)
    draw()
  }

  const place = () => {
    if (finished || phase !== 'play' || !shuffled.length) return
    if (coop) {
      // alternate — both use same controls; turn flips after place
    }
    const nextEmpty = placed.findIndex((x) => x == null)
    if (nextEmpty < 0) return
    cursor = nextEmpty
    const id = shuffled.splice(poolCursor, 1)[0]!
    poolCursor = Math.min(poolCursor, Math.max(0, shuffled.length - 1))
    placed[cursor] = id
    const ok = id === order[cursor]
    if (ok) {
      res.good++
      SFX.coin()
    } else SFX.blip(200)
    turn = 1 - turn
    // advance cursor
    const ne = placed.findIndex((x) => x == null)
    cursor = ne < 0 ? cursor : ne
    if (placed.every((x) => x != null)) {
      if (seg >= 3) endAll()
      else {
        seg++
        scene.time.delayedCall(500, beginSeg)
      }
    }
    draw()
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'memory', 'memory-pics'))
    ui.title.setText(res.grade === 'gold' ? '野餐嗰日…' : '砌好喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const onKey = (e: KeyboardEvent) => {
    if (phase !== 'play') return
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') poolCursor = (poolCursor - 1 + shuffled.length) % Math.max(1, shuffled.length)
    if (e.code === 'ArrowRight' || e.code === 'KeyD') poolCursor = (poolCursor + 1) % Math.max(1, shuffled.length)
    if (['Space', 'KeyF', 'KeyJ', 'Enter', 'KeyZ', 'KeyX'].includes(e.code)) place()
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (phase !== 'play' || !shuffled.length) return
    const poolY = GAME_H - 110
    if (Math.abs(p.y - poolY) < 40) {
      let best = 0
      let bestD = 9999
      for (let i = 0; i < shuffled.length; i++) {
        const x = GAME_W / 2 - ((shuffled.length - 1) * 44) / 2 + i * 44
        const d = Math.abs(p.x - x)
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      poolCursor = best
      place()
    } else place()
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (phase === 'preview') {
      phaseT -= dt
      if (phaseT <= 0) {
        phase = 'play'
        SFX.blip(500)
      }
      draw()
      return
    }
    if (TouchInput.justPressed('left') && shuffled.length) poolCursor = (poolCursor - 1 + shuffled.length) % shuffled.length
    if (TouchInput.justPressed('right') && shuffled.length) poolCursor = (poolCursor + 1) % shuffled.length
    if (p1Attack()) place()
    draw()
  }

  const destroy = () => {
    finished = true
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginSeg()
  return { done, destroy }
}

// ── 7→8 避燈潛入 ─────────────────────────────────────────────────────────

const STEALTH_DARK = [1600, 1200, 900] as const
const STEALTH_ROOMS = 3
const STEALTH_CROSS = 12  // fix-play-8: was 4

export function stealthGame(scene: Phaser.Scene): Mini<RoundResult> {
  ensureMgTex(scene, 'mg-cone', '/art/minigames/searchlight-cone.png')
  const ui = frame(scene, TRANSIT_META.stealth.name, 0.85)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '燈移開先行；中燈只自己重來' : isTouchDevice() ? '暗位先撳前行' : '暗位撳攻擊鍵前進')
  wireMgBackdrop(scene, ui.root, 'stealth-bg', '/art/mini2/stealth-bg.jpg')
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  ui.root.add(g)

  const total = STEALTH_ROOMS * STEALTH_CROSS
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let room = 1
  let lit = false
  let phaseT = 0
  let warn = false
  let progress = [0, 0] // per player steps in room
  let awarded = [0, 0] // steps already scored (survives restart)
  let active = [true, true]
  let pad2Prev = false
  let roomDone = false

  const draw = () => {
    g.clear()
    // art-wire-8 follow-up: soften panels so stealth-bg reads through.
    g.fillStyle(0x0a0810, 0.35).fillRect(40, 120, GAME_W - 80, 160)
    g.lineStyle(2, 0x4a4050, 1).strokeRect(40, 120, GAME_W - 80, 160)
    // rooms markers
    for (let i = 0; i < STEALTH_ROOMS; i++) {
      const x = 80 + i * ((GAME_W - 160) / 2)
      g.fillStyle(i + 1 === room ? 0x3a3050 : 0x1a1828, 0.5).fillRect(x, 140, 100, 120)
    }
    const coneAlpha = lit ? 0.55 : warn ? 0.25 : 0.05
    g.fillStyle(0xfff0a0, coneAlpha)
    const cx = 80 + (room - 1) * ((GAME_W - 160) / 2) + 50
    g.fillTriangle(cx, 130, cx - 50, 260, cx + 50, 260)
    if (scene.textures.exists('mg-cone') && lit) {
      /* optional */
    }
    const n = coop ? 2 : 1
    for (let i = 0; i < n; i++) {
      if (!active[i] && coop) continue
      const x = 100 + (room - 1) * 140 + progress[i]! * 22 + i * 16
      g.fillStyle(i === 0 ? 0x4a90d0 : 0xe080a0, 1).fillCircle(x, 230, 10)
    }
    label.setText(
      lit ? '有燈！停！' : warn ? '燈要嚟…' : `房 ${room}　行 ${Math.max(progress[0]!, progress[1]!)}／${STEALTH_CROSS}`,
    )
    ui.bar.width = 216 * (res.good / total)
  }

  const beginRoom = () => {
    progress = [0, 0]
    awarded = [0, 0]
    active = [true, true]
    roomDone = false
    lit = false
    warn = false
    phaseT = STEALTH_DARK[Math.min(2, room - 1)]!
    void showSegmentBanner(scene, Math.min(3, room) as 1 | 2 | 3)
    draw()
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'timing', 'stealth'))
    ui.title.setText(res.grade === 'gold' ? '燈照唔到！' : '潛入成功')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const tryStep = (who: 0 | 1) => {
    if (finished || roomDone || !active[who]) return
    if (lit) {
      progress[who] = awarded[who]! // restart to last scored position
      SFX.blip(160)
      floatText(scene, GAME_W / 2, 150, who ? 'P2重來' : coop ? 'P1重來' : '重來', '#ff8a6a', { size: 13, dur: 500 })
      return
    }
    progress[who]!++
    if (progress[who]! > awarded[who]!) {
      awarded[who] = progress[who]!
      // Shared pool capped at total so 2P cannot exceed 1P max score.
      if (res.good < total) res.good++
      SFX.coin()
    }
    if (Math.max(progress[0]!, coop ? progress[1]! : 0) >= STEALTH_CROSS) {
      roomDone = true
      if (room >= STEALTH_ROOMS) endAll()
      else {
        room++
        scene.time.delayedCall(400, beginRoom)
      }
    }
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    phaseT -= dt
    const dark = STEALTH_DARK[Math.min(2, room - 1)]!
    if (!lit && !warn && phaseT <= WARN_MS) {
      warn = true
      SFX.blip(380)
    }
    if (!lit && phaseT <= 0) {
      lit = true
      warn = false
      phaseT = 700 // lit duration
    } else if (lit && phaseT <= 0) {
      lit = false
      warn = false
      phaseT = dark
    }
    if (p1Attack() || TouchInput.justPressed('up') || TouchInput.justPressed('right')) tryStep(0)
    const p2 = p2AttackEdge(pad2Prev)
    pad2Prev = p2.down
    if (coop && p2.edge) tryStep(1)
    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    if (['Space', 'KeyF', 'KeyJ', 'ArrowUp', 'ArrowRight', 'Enter'].includes(e.code)) tryStep(0)
    if (coop && ['Comma', 'Period', 'Numpad1', 'Numpad2'].includes(e.code)) tryStep(1)
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (coop && p.x > GAME_W / 2) tryStep(1)
    else tryStep(0)
  }

  const destroy = () => {
    finished = true
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginRoom()
  return { done, destroy }
}

// ── 8→9 端咖啡落樓 ───────────────────────────────────────────────────────

const COFFEE_STAIRS = [8, 12, 16] as const
const COFFEE_SHAKE = [1, 2, 3] as const

export function coffeeTrayGame(scene: Phaser.Scene): Mini<RoundResult> {
  const ui = frame(scene, TRANSIT_META['coffee-tray'].name)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '一人一杯，扶穩落樓' : isTouchDevice() ? '左右扶平托盤' : '←→ 扶平，唔好瀉')
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  ui.root.add(g)
  // art-wire-5: #204 Manus chars instead of stick-figure circles (visual only).
  const charA = scene.textures.exists('aw5-char-lunbo-idle')
    ? scene.add.image(0, 0, 'aw5-char-lunbo-idle', 0).setOrigin(0.5, 1).setVisible(false)
    : null
  const charB = scene.textures.exists('aw5-char-kibobo-idle')
    ? scene.add.image(0, 0, 'aw5-char-kibobo-idle', 0).setOrigin(0.5, 1).setVisible(false)
    : null
  if (charA) {
    charA.setScale(56 / Math.max(1, charA.height))
    ui.root.add(charA)
  }
  if (charB) {
    charB.setScale(56 / Math.max(1, charB.height))
    ui.root.add(charB)
  }

  const total = COFFEE_STAIRS[0]! + COFFEE_STAIRS[1]! + COFFEE_STAIRS[2]!
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  let step = 0
  let tiltA = 0
  let tiltB = 0
  let shakeLeft = 0
  let shakeIn = 0
  let shakeWarn = false
  let shakeDir = 0
  let settle = 0

  const draw = () => {
    g.clear()
    const stairs = COFFEE_STAIRS[seg - 1]!
    for (let i = 0; i < stairs; i++) {
      const y = 120 + i * 12
      const x = 80 + i * 18
      g.fillStyle(i < step ? 0x5a5040 : 0x3a3428, 1).fillRect(x, y, 200, 10)
    }
    const n = coop ? 2 : 1
    for (let i = 0; i < n; i++) {
      const tilt = i === 0 ? tiltA : tiltB
      const x = GAME_W / 2 + (i === 0 ? -50 : 50)
      const y = 130 + step * 10
      g.fillStyle(0xf4e8d0, 1).fillRect(x - 22, y - 6 + tilt * 10, 44, 8)
      g.fillStyle(0x6a3a18, 1).fillCircle(x - 10, y - 14 + tilt * 10, 7)
      g.fillStyle(0x6a3a18, 1).fillCircle(x + 10, y - 14 + tilt * 10, 7)
      const avatar = i === 0 ? charA : charB
      if (avatar) {
        avatar.setVisible(true).setPosition(x, y + 34)
      } else {
        g.fillStyle(i === 0 ? 0x4a90d0 : 0xe080a0, 1).fillCircle(x, y + 18, 12)
      }
    }
    if (charA && n < 1) charA.setVisible(false)
    if (charB && n < 2) charB.setVisible(false)
    if (shakeWarn) {
      label.setText('搖晃！反向扶')
      g.fillStyle(0xffe08a, 0.4).fillTriangle(shakeDir < 0 ? 100 : GAME_W - 100, 160, shakeDir < 0 ? 60 : GAME_W - 60, 180, shakeDir < 0 ? 100 : GAME_W - 100, 200)
    } else {
      label.setText(`第 ${seg} 段　${step}／${stairs} 級`)
    }
    ui.bar.width = 216 * (res.good / total)
  }

  const beginSeg = () => {
    step = 0
    tiltA = 0
    tiltB = 0
    shakeLeft = COFFEE_SHAKE[seg - 1]!
    shakeIn = 1200
    shakeWarn = false
    settle = 0
    void showSegmentBanner(scene, seg as 1 | 2 | 3)
    draw()
  }

  const advance = () => {
    if (finished || settle > 0) return
    const spill = Math.abs(tiltA) > 0.75 || (coop && Math.abs(tiltB) > 0.75)
    if (spill) {
      SFX.blip(200)
      floatText(scene, GAME_W / 2, 150, '瀉咗', '#ff8a6a', { size: 13, dur: 450 })
      tiltA *= 0.3
      tiltB *= 0.3
    } else {
      res.good++
      SFX.coin()
    }
    step++
    settle = 280
    const stairs = COFFEE_STAIRS[seg - 1]!
    if (step >= stairs) {
      if (seg >= 3) endAll()
      else {
        seg++
        scene.time.delayedCall(450, beginSeg)
      }
    }
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'balance', 'coffee-tray'))
    ui.title.setText(res.grade === 'gold' ? '一滴都冇瀉！' : '到樓下喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (settle > 0) settle -= dt
    const h = heldLR()
    if (h.l) tiltA -= 1.2 * (dt / 1000)
    if (h.r) tiltA += 1.2 * (dt / 1000)
    // gravity toward spill
    tiltA += Math.sign(tiltA || 0.01) * 0.15 * (dt / 1000)
    tiltA = Phaser.Math.Clamp(tiltA, -1, 1)
    if (coop) {
      const pad = p2Pad()
      const ax = pad?.axes?.[0] ?? 0
      tiltB += ax * 1.2 * (dt / 1000)
      tiltB += Math.sign(tiltB || 0.01) * 0.15 * (dt / 1000)
      tiltB = Phaser.Math.Clamp(tiltB, -1, 1)
    }
    if (shakeLeft > 0) {
      shakeIn -= dt
      if (!shakeWarn && shakeIn <= WARN_MS) {
        shakeWarn = true
        shakeDir = Math.random() > 0.5 ? 1 : -1
        SFX.blip(420)
      }
      if (shakeIn <= 0) {
        tiltA = Phaser.Math.Clamp(tiltA + shakeDir * 0.55, -1, 1)
        if (coop) tiltB = Phaser.Math.Clamp(tiltB + shakeDir * 0.55, -1, 1)
        shakeWarn = false
        shakeLeft--
        shakeIn = 1400
      }
    }
    if (p1Attack() || TouchInput.justPressed('down')) advance()
    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') tiltA -= 0.2
    if (e.code === 'ArrowRight' || e.code === 'KeyD') tiltA += 0.2
    if (['Space', 'KeyF', 'KeyJ', 'ArrowDown', 'Enter'].includes(e.code)) advance()
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (p.y > GAME_H * 0.65) advance()
    else tiltA = Phaser.Math.Clamp((p.x - GAME_W / 2) / 120, -1, 1)
  }

  const destroy = () => {
    finished = true
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginSeg()
  return { done, destroy }
}

// ── 9→10 合照 ────────────────────────────────────────────────────────────

const PHOTO_CD = [3000, 2000, 1500] as const
const PHOTO_POSES = [10, 12, 14] as const  // fix-play-8: was [3,4,5]
const POSE_DIRS = ['←', '→', '↑', '↓'] as const
const POSE_KEYS = ['left', 'right', 'up', 'down'] as const

export function photoGame(scene: Phaser.Scene): Mini<RoundResult> {
  ensureMgTex(scene, 'mg-cam', '/art/minigames/camera-frame.png')
  ensureMgSheet(scene, 'mg-flash', '/art/minigames/flash.png', 32, 32)
  const ui = frame(scene, TRANSIT_META.photo.name)
  const coop = twoP(scene)
  ui.hint.setText(coop ? '各自跟剪影擺姿勢' : isTouchDevice() ? '跟剪影撳方向' : '倒數完前撳啱方向；噗噗自動')
  const photoBg = addMgBg(scene, PHOTO_ART.bg.key, PHOTO_ART.bg.url, 0)
  const dim = ui.root.list[0] as Phaser.GameObjects.Rectangle | undefined
  if (dim && 'setFillStyle' in dim) dim.setFillStyle(0x0c0806, 0.3)
  ui.root.addAt(photoBg, 1)
  // art-wire-7: camera-instant + polaroid-bears when present (replace mg-cam / flash rect).
  const camArt = scene.textures.exists('camera-instant')
    ? scene.add
        .image(GAME_W - 56, 120, 'camera-instant')
        .setOrigin(0.5)
        .setDisplaySize(56, 48)
        .setScrollFactor(0)
    : null
  const polaroid = scene.textures.exists('polaroid-bears')
    ? scene.add
        .image(72, 118, 'polaroid-bears')
        .setOrigin(0.5)
        .setDisplaySize(64, 72)
        .setScrollFactor(0)
        .setVisible(false)
    : null
  if (camArt) ui.root.add(camArt)
  if (polaroid) ui.root.add(polaroid)
  const g = scene.add.graphics()
  const label = segLabel(scene, ui.root)
  const lunboPose = addMgSheetSprite(
    scene,
    PHOTO_ART.lunbo.key,
    PHOTO_ART.lunbo.url,
    PHOTO_ART.lunbo.fw,
    PHOTO_ART.lunbo.fh,
    GAME_W / 2 - (coop ? 90 : 50),
    280,
    120,
    0,
  )
  const kiboboPose = addMgSheetSprite(
    scene,
    PHOTO_ART.kibobo.key,
    PHOTO_ART.kibobo.url,
    PHOTO_ART.kibobo.fw,
    PHOTO_ART.kibobo.fh,
    GAME_W / 2 + (coop ? 90 : 10),
    280,
    120,
    0,
  )
  const pupuPose = addMgSheetSprite(
    scene,
    PHOTO_ART.pupu.key,
    PHOTO_ART.pupu.url,
    PHOTO_ART.pupu.fw,
    PHOTO_ART.pupu.fh,
    GAME_W / 2 + 55,
    270,
    90,
    0,
  )
  ui.root.add([g, lunboPose, kiboboPose, pupuPose])

  const total = PHOTO_POSES[0]! + PHOTO_POSES[1]! + PHOTO_POSES[2]!
  const res: RoundResult = { good: 0, total }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let seg = 1
  let poseI = 0
  let target = 0
  let cd = 0
  let locked = false
  let p1Pick: number | null = null
  let p2Pick: number | null = null
  let pad2Prev = false

  const drawSilhouette = (x: number, y: number, dir: number, ghost: boolean) => {
    const col = ghost ? 0x2a2030 : 0x4a90d0
    g.fillStyle(col, ghost ? 0.55 : 1).fillCircle(x, y - 20, 12)
    g.fillStyle(col, ghost ? 0.55 : 1).fillRect(x - 10, y - 8, 20, 28)
    if (dir === 0) g.fillStyle(col, 1).fillRect(x - 28, y - 4, 18, 6)
    if (dir === 1) g.fillStyle(col, 1).fillRect(x + 10, y - 4, 18, 6)
    if (dir === 2) g.fillStyle(col, 1).fillRect(x - 4, y - 36, 8, 16)
    if (dir === 3) g.fillStyle(col, 1).fillRect(x - 4, y + 18, 8, 14)
  }

  const draw = () => {
    g.clear()
    const hasArt = scene.textures.exists(PHOTO_ART.lunbo.key)
    lunboPose.setVisible(hasArt)
    kiboboPose.setVisible(hasArt && coop)
    pupuPose.setVisible(hasArt && !coop)
    // Map dir 0–3 → pose frames 0–3; frame 4 = heart unused here.
    const showFrame = (p1Pick ?? target) % 5
    setSheetFrame(lunboPose, showFrame)
    setSheetFrame(kiboboPose, (p2Pick ?? target) % 5)
    setSheetFrame(pupuPose, target % 5)
    if (!hasArt) {
      g.lineStyle(4, 0xe8e0d0, 1).strokeRect(80, 120, GAME_W - 160, 160)
      g.fillStyle(0x1a1520, 0.5).fillRect(80, 120, GAME_W - 160, 160)
      drawSilhouette(GAME_W / 2 - (coop ? 60 : 30), 200, target, true)
      if (!coop) g.fillStyle(0xe0a060, 0.7).fillCircle(GAME_W / 2 + 40, 210, 10)
      else drawSilhouette(GAME_W / 2 + 60, 200, target, true)
      if (p1Pick != null) drawSilhouette(GAME_W / 2 - (coop ? 60 : 30), 200, p1Pick, false)
      if (coop && p2Pick != null) drawSilhouette(GAME_W / 2 + 60, 200, p2Pick, false)
    } else {
      g.lineStyle(3, 0xe8e0d0, 0.85).strokeRect(70, 100, GAME_W - 140, 180)
    }
    const sec = Math.max(0, cd / 1000)
    label.setText(`第 ${seg} 段　${POSE_DIRS[target]}　${sec.toFixed(1)}s`)
    ui.bar.width = 216 * (res.good / total)
  }

  const nextPose = () => {
    locked = false
    p1Pick = null
    p2Pick = null
    target = Phaser.Math.Between(0, 3)
    cd = PHOTO_CD[seg - 1]!
    draw()
  }

  const beginSeg = () => {
    poseI = 0
    void showSegmentBanner(scene, seg as 1 | 2 | 3).then(nextPose)
  }

  const resolvePose = () => {
    if (locked || finished) return
    locked = true
    // 1P: pupu auto matches; player must match
    // 2P: either player matching counts (must not be harder than 1P).
    const p1ok = p1Pick === target
    const p2ok = coop && p2Pick === target
    const fair = coop ? p1ok || !!p2ok : p1ok
    if (fair) {
      res.good++
      SFX.coin()
      floatText(scene, GAME_W / 2, 140, '咔嚓！', '#80ff90', { size: 14, dur: 500 })
    } else {
      SFX.blip(200)
      floatText(scene, GAME_W / 2, 140, '歪咗', '#ff8a6a', { size: 14, dur: 500 })
    }
    // flash — prefer polaroid-bears when present
    if (polaroid) {
      polaroid.setVisible(true).setAlpha(1)
      scene.tweens.add({ targets: polaroid, alpha: 0, delay: 280, duration: 320, onComplete: () => polaroid.setVisible(false) })
    } else {
      g.fillStyle(0xffffff, 0.6).fillRect(80, 120, GAME_W - 160, 160)
    }
    poseI++
    const need = PHOTO_POSES[seg - 1]!
    if (poseI >= need) {
      if (seg >= 3) {
        scene.time.delayedCall(500, endAll)
      } else {
        seg++
        scene.time.delayedCall(500, beginSeg)
      }
    } else {
      scene.time.delayedCall(450, nextPose)
    }
  }

  const endAll = () => {
    if (finished) return
    finished = true
    Object.assign(res, finishRound(res, 'reaction', 'photo'))
    if (res.grade === 'gold') {
      galleryMarkStory('c1-picnic') // gallery photo unlock if possible
      galleryMarkStory('photo-trio')
    }
    ui.title.setText(res.grade === 'gold' ? '三個人，一張相' : '影好喇')
    SFX.sparkle()
    scene.time.delayedCall(700, destroy)
  }

  const pick = (who: 0 | 1, dir: number) => {
    if (locked || finished) return
    if (who === 0) p1Pick = dir
    else p2Pick = dir
    draw()
  }

  const tick = (_t: number, dt: number) => {
    if (finished || locked || cd <= 0) return
    cd -= dt
    for (let i = 0; i < 4; i++) {
      if (TouchInput.justPressed(POSE_KEYS[i]!)) pick(0, i)
    }
    const pad = p2Pad()
    if (coop && pad) {
      const dirs = [
        (pad.axes?.[0] ?? 0) < -0.5,
        (pad.axes?.[0] ?? 0) > 0.5,
        (pad.axes?.[1] ?? 0) < -0.5,
        (pad.axes?.[1] ?? 0) > 0.5,
      ]
      // edge via attack for confirm not needed — axis hold sets pose
      for (let i = 0; i < 4; i++) if (dirs[i]) pick(1, i)
    }
    const p2a = p2AttackEdge(pad2Prev)
    pad2Prev = p2a.down
    if (cd <= 0) resolvePose()
    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = {
      ArrowLeft: 0,
      KeyA: 0,
      ArrowRight: 1,
      KeyD: 1,
      ArrowUp: 2,
      KeyW: 2,
      ArrowDown: 3,
      KeyS: 3,
    }
    if (e.code in map) pick(0, map[e.code]!)
    if (coop) {
      const p2map: Record<string, number> = { Numpad4: 0, Numpad6: 1, Numpad8: 2, Numpad2: 3, Comma: 0, Period: 1 }
      if (e.code in p2map) pick(1, p2map[e.code]!)
    }
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    const who: 0 | 1 = coop && p.x > GAME_W / 2 ? 1 : 0
    const dx = p.x - (who ? GAME_W * 0.75 : GAME_W * 0.25)
    const dy = p.y - 200
    if (Math.abs(dx) > Math.abs(dy)) pick(who, dx < 0 ? 0 : 1)
    else pick(who, dy < 0 ? 2 : 3)
  }

  const destroy = () => {
    finished = true
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }

  scene.events.on('update', tick)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  beginSeg()
  return { done, destroy }
}

/**
 * Dispatch playable transit minigames only.
 * Auto legs (umbrella/kite/ferry/stealth) are routed in TransitScene
 * via transitAutoCutscene — those game fns remain for QA / future revive.
 */
export function startTransitGame(scene: Phaser.Scene, id: TransitId): Mini<RoundResult> {
  switch (id) {
    case 'bike-climb':
      return bikeClimbGame(scene)
    case 'memory-pics':
      return memoryPicsGame(scene)
    case 'photo':
      return photoGame(scene)
    case 'coffee-tray': {
      // quiz-show: 8→9 電視搶答（reuse quiz bank; exclude stage-6 draws）.
      const quiz = goldfishQuiz(scene, {
        title: '電視搶答節目',
        medalId: 'coffee-tray',
        excludeStage6: true,
        tvSkin: true,
        pinHomeFirst: false,
      })
      return {
        done: quiz.done.then((r) => ({
          good: r.good,
          total: r.total,
          grade: r.grade,
          medalId: 'coffee-tray',
        })),
        destroy: quiz.destroy,
      }
    }
    // Kept callable for scripts/tests; TransitScene no longer uses these paths.
    case 'umbrella':
      return umbrellaGame(scene)
    case 'kite':
      return kiteGame(scene)
    case 'ferry':
      return ferryGame(scene)
    case 'stealth':
      return stealthGame(scene)
  }
}
