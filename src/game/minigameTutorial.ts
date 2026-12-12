import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput, isPhonePlay } from './touchInput'
import { isTouchDevice } from './phone'
import { p2Pad } from './gamepadBridge'
import { bindGamePointer, freezeGamePointer, hitTestGame } from './fitCanvas'
import {
  BIKE_ART,
  FLAG_ART,
  PHOTO_ART,
  addMgSheetSprite,
  flagPlayerFrame,
  setSheetFrame,
  type SheetSpec,
} from './minigameArt'

export type Page = { title: string; lines: string[]; tip?: string }

export type ControlGlyph = {
  /** Short action label, e.g. 紅旗 / 踩踏 */
  action: string
  /** Keyboard key glyphs shown on desktop without pad */
  keys: string[]
  /** Gamepad face/dpad glyphs */
  pad: string[]
  /** On-screen pad label — same as TouchControls / minigamePads */
  touch: string
}

/** tutorial-art: Manus #204 demo pose family (no more ellipse dolls). */
export type TutorialDemoArt = 'flag' | 'bike' | 'photo' | 'idle' | 'gacha'

export type TutorialBrief = {
  id: string
  title: string
  /** One-line how-to, ≤20 Chinese chars preferred */
  howTo: string
  controls: ControlGlyph[]
  /** Optional 2P second-player glyphs */
  controls2p?: ControlGlyph[]
  pages?: Page[]
  /** Which side the demo highlights: left pad / right confirm / mash */
  demoHint?: 'left' | 'right' | 'up' | 'down' | 'confirm' | 'mash'
  /**
   * Manus character sheet for the auto demo:
   * flag=舉旗、bike=單車、photo=合照姿勢、idle=待機（預設）。
   * Legacy alias `flag-lunbo` still accepted.
   */
  demoArt?: TutorialDemoArt | 'flag-lunbo'
}

function normalizeDemoArt(raw: TutorialBrief['demoArt']): TutorialDemoArt {
  if (raw === 'flag' || raw === 'flag-lunbo') return 'flag'
  if (raw === 'bike' || raw === 'photo' || raw === 'gacha') return raw
  return 'idle'
}

function demoWho(scene: Phaser.Scene): 'lunbo' | 'kibobo' {
  const mode = ((scene.registry.get('playMode') as '1p' | '2p') || '1p') as '1p' | '2p'
  const solo = (scene.registry.get('soloCast') as string) || 'boy'
  if (mode === '1p' && solo === 'girl') return 'kibobo'
  return 'lunbo'
}

function demoSheet(art: TutorialDemoArt, who: 'lunbo' | 'kibobo'): SheetSpec {
  if (art === 'bike') return who === 'kibobo' ? BIKE_ART.kibobo : BIKE_ART.lunbo
  if (art === 'flag') return who === 'kibobo' ? FLAG_ART.kibobo : FLAG_ART.lunbo
  // idle + photo: photo sheet (no flags); idle locks frame 0.
  return who === 'kibobo' ? PHOTO_ART.kibobo : PHOTO_ART.lunbo
}

function demoFrame(art: TutorialDemoArt, t: number): number {
  if (art === 'flag') {
    const phase = Math.floor(t / 450) % 4
    if (phase === 1) return flagPlayerFrame(true, false)
    if (phase === 2) return flagPlayerFrame(false, true)
    if (phase === 3) return flagPlayerFrame(true, true)
    return flagPlayerFrame(false, false)
  }
  if (art === 'bike') return Math.floor(t / 160) % 4
  if (art === 'photo') return Math.floor(t / 500) % 5
  // idle: standing photo pose
  return 0
}

const SEEN_KEY = 'sake-kuma-mg-seen-v2'

function markSeen(id: string) {
  try {
    const o = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}')
    o[id] = true
    localStorage.setItem(SEEN_KEY, JSON.stringify(o))
  } catch {
    /* private mode */
  }
}

export type InputFace = 'keyboard' | 'gamepad' | 'touch'

/** Pick control face for glyphs: phone → touch; else gamepad if connected; else keyboard. */
export function detectInputFace(): InputFace {
  if (isPhonePlay() || isTouchDevice()) return 'touch'
  try {
    if (typeof navigator !== 'undefined' && navigator.getGamepads?.()?.some((g) => !!g)) return 'gamepad'
  } catch {
    /* ignore */
  }
  if (p2Pad()) return 'gamepad'
  return 'keyboard'
}

function clipHowTo(s: string, max = 20): string {
  const t = s.replace(/\s+/g, '').trim()
  return t.length <= max ? t : t.slice(0, max)
}

function glyphFor(c: ControlGlyph, face: InputFace): string {
  if (face === 'touch') return c.touch
  if (face === 'gamepad') return c.pad.join('/')
  return c.keys.join('/')
}

/**
 * Mario Party–style pre-start tutorial (fix-play-2):
 * title + ≤20字玩法, device-matched control glyphs, 3–5s auto demo with「撳呢度」,
 * Start + Skip buttons (phone-tappable), 1P/2P control rows.
 */
export function showPartyTutorial(
  scene: Phaser.Scene,
  brief: TutorialBrief,
): Promise<'play' | 'skip'> {
  const face = detectInputFace()
  const mode = ((scene.registry.get('playMode') as '1p' | '2p') || '1p') as '1p' | '2p'
  // fix-play-4: above combat pads (UI+400) / minigame pads (UI+420) / photoSpot (UI+390).
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 560)
  const dim = scene.add
    .rectangle(0, 0, GAME_W, GAME_H, 0x0c0806, 0.92)
    .setOrigin(0)
    .setInteractive()
  // Swallow background taps so world / leftover pads never see them.
  dim.on('pointerdown', (p: Phaser.Input.Pointer) => {
    p.event?.preventDefault?.()
  })
  root.add(dim)

  const panel = scene.add.graphics()
  panel.fillStyle(0xc8902a, 1).fillRoundedRect(36, 28, GAME_W - 72, GAME_H - 56, 10)
  panel.fillStyle(0x1a1210, 0.98).fillRoundedRect(40, 32, GAME_W - 80, GAME_H - 64, 8)
  root.add(panel)

  const title = scene.add
    .text(GAME_W / 2, 52, brief.title, {
      fontFamily: FONT_UI,
      fontSize: '18px',
      color: '#ffd76a',
      stroke: '#2a1408',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
  const how = scene.add
    .text(GAME_W / 2, 78, clipHowTo(brief.howTo), {
      fontFamily: FONT_UI,
      fontSize: '15px',
      color: '#fff6e0',
    })
    .setOrigin(0.5)
  root.add([title, how])

  // Control glyph row(s)
  const faceLabel =
    face === 'touch' ? '畫面掣' : face === 'gamepad' ? '手掣' : '鍵盤'
  const ctrlY = 108
  root.add(
    scene.add
      .text(GAME_W / 2, ctrlY - 14, `操作（${faceLabel}）`, {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#8ad0ff',
      })
      .setOrigin(0.5),
  )

  const drawCtrlRow = (controls: ControlGlyph[], y: number, who: string) => {
    const n = Math.max(1, controls.length)
    const gap = Math.min(150, (GAME_W - 120) / n)
    const startX = GAME_W / 2 - ((n - 1) * gap) / 2
    if (who) {
      root.add(
        scene.add
          .text(56, y, who, { fontFamily: FONT_UI, fontSize: '11px', color: '#c8b090' })
          .setOrigin(0, 0.5),
      )
    }
    controls.forEach((c, i) => {
      const x = startX + i * gap
      const box = scene.add
        .rectangle(x, y, 72, 36, 0x2a1a10, 0.95)
        .setStrokeStyle(2, 0xe0b86a)
      const g = scene.add
        .text(x, y - 6, glyphFor(c, face), {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: '#ffe08a',
        })
        .setOrigin(0.5)
      const a = scene.add
        .text(x, y + 10, c.action, {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: '#f0dcb0',
        })
        .setOrigin(0.5)
      root.add([box, g, a])
    })
  }

  drawCtrlRow(brief.controls, ctrlY + 18, mode === '2p' ? '1P' : '')
  if (mode === '2p' && brief.controls2p?.length) {
    drawCtrlRow(brief.controls2p, ctrlY + 62, '2P')
  }

  // Demo stage (auto 3.5–4.5s) — tutorial-art: Manus dolls, or gacha wheel stop demo.
  const demoTop = mode === '2p' && brief.controls2p?.length ? 188 : 160
  const demoArea = scene.add.graphics()
  demoArea.fillStyle(0x0e1820, 1).fillRoundedRect(56, demoTop, GAME_W - 112, 96, 6)
  demoArea.lineStyle(2, 0x3a5040, 1).strokeRoundedRect(56, demoTop, GAME_W - 112, 96, 6)
  root.add(demoArea)

  const demoArt = normalizeDemoArt(brief.demoArt)
  const isGachaDemo = demoArt === 'gacha'
  const who = demoWho(scene)
  const sheet = demoSheet(isGachaDemo ? 'idle' : demoArt, who)
  const dollH = demoArt === 'bike' ? 64 : 72
  const dollSpr = addMgSheetSprite(
    scene,
    sheet.key,
    sheet.url,
    sheet.fw,
    sheet.fh,
    isGachaDemo ? GAME_W / 2 - 120 : GAME_W / 2 - 40,
    demoTop + 88,
    isGachaDemo ? 56 : dollH,
    0,
  )
  root.add(dollSpr)

  const hintTarget = brief.demoHint ?? 'confirm'
  const hintX = isGachaDemo
    ? GAME_W / 2 + 130
    : hintTarget === 'left' || hintTarget === 'up'
      ? 110
      : hintTarget === 'right' || hintTarget === 'down'
        ? GAME_W - 110
        : GAME_W / 2 + 90
  const hintY = demoTop + (isGachaDemo ? 58 : hintTarget === 'up' ? 28 : hintTarget === 'down' ? 78 : 58)
  const stopGlyph =
    face === 'touch' ? '停！' : face === 'gamepad' ? 'A' : 'Space'
  const hintBtn = scene.add
    .rectangle(hintX, hintY, isGachaDemo ? 64 : 56, isGachaDemo ? 40 : 36, 0x1a1420, 0.95)
    .setStrokeStyle(2, 0xffe08a)
  const hintLbl = scene.add
    .text(
      hintX,
      hintY,
      isGachaDemo
        ? stopGlyph
        : face === 'touch'
          ? brief.controls[0]?.touch ?? '確定'
          : face === 'gamepad'
            ? brief.controls[0]?.pad[0] ?? 'A'
            : brief.controls[0]?.keys[0] ?? 'Z',
      { fontFamily: FONT_UI, fontSize: isGachaDemo ? '14px' : '12px', color: '#fff4d0' },
    )
    .setOrigin(0.5)
  const finger = scene.add
    .text(hintX, hintY - 28, '▼ 撳呢度', {
      fontFamily: FONT_UI,
      fontSize: '12px',
      color: '#ffb040',
      stroke: '#2a1408',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
  root.add([hintBtn, hintLbl, finger])

  // Gacha: draw a spinning wheel + green target; pulse「停！」when needle is in zone.
  const wheelG = scene.add.graphics()
  root.add(wheelG)
  const wheelCx = GAME_W / 2 - 10
  const wheelCy = demoTop + 50
  let wheelAngle = 0
  let wheelStopped = false
  const ZONE = 50 // degrees of green target centered at 90° (top)

  const drawWheel = (ang: number, flash: boolean) => {
    wheelG.clear()
    const r = 34
    wheelG.fillStyle(0x2a1a10, 1).fillCircle(wheelCx, wheelCy, r + 3)
    wheelG.fillStyle(0x3a2a20, 1).fillCircle(wheelCx, wheelCy, r)
    // Green target arc (top)
    wheelG.fillStyle(flash ? 0x6ad070 : 0x3a8a40, 1)
    wheelG.beginPath()
    wheelG.moveTo(wheelCx, wheelCy)
    wheelG.arc(
      wheelCx,
      wheelCy,
      r - 2,
      Phaser.Math.DegToRad(90 - ZONE / 2),
      Phaser.Math.DegToRad(90 + ZONE / 2),
      false,
    )
    wheelG.closePath()
    wheelG.fillPath()
    // Needle
    const rad = Phaser.Math.DegToRad(ang - 90)
    wheelG.lineStyle(3, 0xffe08a, 1)
    wheelG.lineBetween(wheelCx, wheelCy, wheelCx + Math.cos(rad) * (r - 4), wheelCy + Math.sin(rad) * (r - 4))
    wheelG.fillStyle(0xfff6e0, 1).fillCircle(wheelCx, wheelCy, 4)
  }
  if (isGachaDemo) drawWheel(0, false)

  // Demo animation: Manus walks toward hint and "presses" (pose cycles by demoArt).
  // Gacha: wheel spins then stops in the green zone while「停！」flashes.
  let demoT = 0
  const demoMs = 3800 + Math.floor(Math.random() * 800)
  const demoTick = (_t: number, dt: number) => {
    if (gone) return
    demoT += dt
    const p = Math.min(1, demoT / demoMs)
    const pulse = 0.75 + 0.25 * Math.sin(demoT / 90)
    finger.setAlpha(pulse)
    hintBtn.setScale(1 + 0.06 * Math.sin(demoT / 90))

    if (isGachaDemo) {
      const stopAt = demoMs * 0.55
      if (!wheelStopped) {
        wheelAngle = (wheelAngle + 220 * (dt / 1000)) % 360
        if (demoT >= stopAt) {
          // Snap needle into the green zone (near top).
          wheelAngle = 90 + (Math.random() * 20 - 10)
          wheelStopped = true
        }
      }
      const flash = wheelStopped
      drawWheel(wheelAngle, flash)
      if (flash) {
        hintBtn.setFillStyle(0xe07a4f, 0.95)
        dollSpr.setPosition(GAME_W / 2 - 120, demoTop + 88)
      } else {
        hintBtn.setFillStyle(0x1a1420, 0.95)
        const bob = Math.sin(demoT / 120) * 2
        dollSpr.setPosition(GAME_W / 2 - 120, demoTop + 88 + bob)
      }
      setSheetFrame(dollSpr, demoFrame('idle', demoT))
      return
    }

    const bob = Math.sin(demoT / 120) * 3
    const x0 = GAME_W / 2 - 80
    const x1 = hintX - 36
    const x = x0 + (x1 - x0) * Math.min(1, p * 1.4)
    dollSpr.setPosition(x, demoTop + 88 + bob)
    setSheetFrame(dollSpr, demoFrame(demoArt, demoT))
    if (demoT > demoMs * 0.55 && Math.floor(demoT / 280) % 2 === 0) {
      hintBtn.setFillStyle(0xe07a4f, 0.95)
    } else {
      hintBtn.setFillStyle(0x1a1420, 0.95)
    }
  }

  // Start / Skip — large phone-friendly hit targets (≥64×48).
  // fix-play-4: HD camera zoom + Container children often fail Phaser hitTest; keep
  // visuals in `root` but resolve taps via manual AABB in game space (GAME_W×GAME_H).
  type ActionHit = { x: number; y: number; w: number; h: number; go: () => void }
  const actionHits: ActionHit[] = []
  const mkAction = (x: number, label: string, fill: number, onClick: () => void) => {
    const bw = 148
    const bh = 52
    const bg = scene.add
      .rectangle(x, GAME_H - 48, bw, bh, fill, 0.98)
      .setStrokeStyle(2, 0xffe08a)
      .setScrollFactor(0)
    const tx = scene.add
      .text(x, GAME_H - 48, label, {
        fontFamily: FONT_UI,
        fontSize: '15px',
        color: '#fff6e0',
        stroke: '#2a1408',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
    root.add([bg, tx])
    root.bringToTop(bg)
    root.bringToTop(tx)
    actionHits.push({ x, y: GAME_H - 48, w: bw, h: bh, go: onClick })
  }

  let gone = false
  let unbindPtr: (() => void) | null = null
  return new Promise<'play' | 'skip'>((resolve) => {
    const end = (r: 'play' | 'skip', source: string) => {
      if (gone) return
      gone = true
      // One-shot: drop listeners before resolve so the same tap cannot hit 圖解.
      unbindPtr?.()
      unbindPtr = null
      scene.events.off('update', demoTick)
      scene.events.off('update', inputTick)
      scene.input.keyboard?.off('keydown', onKey)
      freezeGamePointer(300)
      console.log(r === 'play' ? '[mg] start' : '[mg] skip', source)
      markSeen(brief.id)
      root.destroy(true)
      // Clear pause JustDown so Enter／Space from this card cannot open PauseScene.
      try {
        ;(scene as { resetPauseKeys?: () => void }).resetPauseKeys?.()
      } catch {
        /* */
      }
      // Defer resolve on play so leftover touch/pointer events drain before 圖解 mounts.
      // Use wall-clock setTimeout — scene.time may be paused with physics during stalls.
      if (r === 'play') {
        setTimeout(() => resolve(r), 280)
      } else {
        resolve(r)
      }
    }

    mkAction(GAME_W / 2 - 80, '▶ 開始', 0x2a6a3a, () => {
      SFX.blip(720)
      end('play', 'party-btn-start')
    })
    mkAction(GAME_W / 2 + 80, '略過', 0x4a3020, () => {
      SFX.blip(420)
      end('skip', 'party-btn-skip')
    })

    // Returns true when a button consumed the gesture (one-shot unbind inside bindGamePointer).
    unbindPtr = bindGamePointer(scene, GAME_W, GAME_H, (x, y) => {
      if (gone) return false
      for (const a of actionHits) {
        if (hitTestGame(x, y, a.x, a.y, a.w / 2, a.h / 2)) {
          a.go()
          return true
        }
      }
      return false
    })

    // Space／Z／J＝開始（入圖解）；Enter／Escape＝略過（跳過遊戲）。
    const onKey = (e: KeyboardEvent) => {
      if (gone || e.repeat) return
      if (e.code === 'Escape' || e.code === 'Enter') end('skip', `party-key-${e.code}`)
      else if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ')
        end('play', `party-key-${e.code}`)
    }
    const inputTick = () => {
      if (gone) return
      // Pads hidden — never map TouchInput start/menu → skip.
      if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump'))
        end('play', 'party-touch-attack')
    }
    scene.input.keyboard?.on('keydown', onKey)
    scene.events.on('update', demoTick)
    scene.events.on('update', inputTick)
  })
}

/** Build a brief from legacy Page[] so existing call sites keep working. */
export function briefFromPages(
  id: string,
  pages: Page[],
  extras?: Partial<TutorialBrief>,
): TutorialBrief {
  const title = pages[0]?.title ?? '小遊戲'
  const howRaw = (pages[0]?.lines?.[0] ?? pages[0]?.tip ?? '跟提示玩').replace(/[，。！？、]/g, '')
  return {
    id,
    title,
    howTo: clipHowTo(howRaw),
    controls: extras?.controls ?? [
      { action: '確定', keys: ['Z', 'J'], pad: ['A'], touch: '確定' },
      { action: '移動', keys: ['←→'], pad: ['十字'], touch: '← →' },
    ],
    controls2p: extras?.controls2p,
    pages,
    demoHint: extras?.demoHint ?? 'confirm',
    demoArt: extras?.demoArt ?? 'idle',
  }
}

/** Catalog of device-aware controls for all 20 slots. */
export const TUTORIAL_CONTROLS: Record<string, Partial<TutorialBrief>> = {
  gacha: {
    howTo: '轉盤轉緊時，對準目標撳停',
    controls: [{ action: '停！', keys: ['Space', 'Enter', 'Z'], pad: ['A'], touch: '停！' }],
    demoHint: 'confirm',
    demoArt: 'gacha',
  },
  'stall-flag': {
    howTo: '跟指令舉紅或藍旗',
    controls: [
      { action: '紅旗舉／放', keys: ['W', 'S'], pad: ['↑', '↓'], touch: '紅▲▼' },
      { action: '藍旗舉／放', keys: ['I', 'K'], pad: ['Y', 'A'], touch: '藍▲▼' },
    ],
    controls2p: [
      { action: '1P紅／藍', keys: ['W/S', 'I/K'], pad: ['↑↓', 'Y/A'], touch: '左紅藍▲▼' },
      { action: '2P紅／藍', keys: ['↑↓', 'O/L'], pad: ['十字', 'Y/A'], touch: '右紅藍▲▼' },
    ],
    demoHint: 'left',
    demoArt: 'flag',
  },
  'transit-bike-climb': {
    howTo: '連撳踩單車上斜',
    controls: [{ action: '踩踏', keys: ['Z', 'J'], pad: ['A'], touch: '連撳' }],
    controls2p: [{ action: '踩踏', keys: ['→', '.'], pad: ['B'], touch: '連撳' }],
    demoHint: 'mash',
    demoArt: 'bike',
  },
  'stall-pour': {
    howTo: '倒漿到線就停',
    controls: [{ action: '倒漿', keys: ['空白', 'Z'], pad: ['A'], touch: '撳住' }],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'transit-umbrella': {
    howTo: '左右走收雨點',
    controls: [
      { action: '左', keys: ['A', '←'], pad: ['←'], touch: '←' },
      { action: '右', keys: ['D', '→'], pad: ['→'], touch: '→' },
    ],
    demoHint: 'left',
    demoArt: 'idle',
  },
  'stall-lantern': {
    howTo: '記住熄燈再打著',
    controls: [
      { action: '揀燈', keys: ['←→'], pad: ['十字'], touch: '← →' },
      { action: '打著', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'transit-kite': {
    howTo: '控風箏躲雀仔',
    controls: [
      { action: '上', keys: ['W', '↑'], pad: ['↑'], touch: '↑' },
      { action: '下', keys: ['S', '↓'], pad: ['↓'], touch: '↓' },
    ],
    demoHint: 'up',
    demoArt: 'idle',
  },
  'stall-tilt': {
    howTo: '傾斜入綠色窿',
    controls: [{ action: '傾斜', keys: ['WASD'], pad: ['左棍'], touch: '←↑↓→' }],
    demoHint: 'left',
    demoArt: 'idle',
  },
  'transit-ferry': {
    howTo: '撳掣過海避浪',
    controls: [
      { action: '左', keys: ['←'], pad: ['←'], touch: '←' },
      { action: '右', keys: ['→'], pad: ['→'], touch: '→' },
      { action: '跳', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'stall-sashimi': {
    howTo: '標記到中線落刀',
    controls: [{ action: '落刀', keys: ['Space', 'Enter'], pad: ['A'], touch: '確定' }],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'transit-memory-pics': {
    howTo: '翻牌配對相同圖',
    controls: [
      { action: '揀', keys: ['←→↑↓'], pad: ['十字'], touch: '←↑↓→' },
      { action: '翻', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'stall-goldfish': {
    howTo: '會員搶答：先撳先答',
    controls: [
      { action: '搶答', keys: ['Z'], pad: ['A'], touch: '紅掣' },
      { action: '揀答案', keys: ['↑↓', 'Z'], pad: ['↑↓', 'A'], touch: '選項' },
    ],
    controls2p: [
      { action: 'P1搶', keys: ['Z'], pad: ['A'], touch: '右紅掣' },
      { action: 'P2搶', keys: ['.'], pad: ['B'], touch: '左紅掣' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'bike-cage-chase': {
    howTo: '踩單車換線追籠',
    controls: [
      { action: '換線', keys: ['W/S'], pad: ['↑↓'], touch: '↑ ↓' },
      { action: '踩踏', keys: ['Z'], pad: ['A'], touch: '連撳' },
    ],
    demoHint: 'mash',
    demoArt: 'bike',
  },
  'bike-ride': {
    howTo: '踩單車跳過障礙',
    controls: [
      { action: '跳', keys: ['空白', 'W'], pad: ['A'], touch: '跳' },
      { action: '踩', keys: ['Z', 'J'], pad: ['B'], touch: '連撳' },
    ],
    demoHint: 'mash',
    demoArt: 'bike',
  },
  'stall-memory': {
    howTo: '記籠入邊隻再配',
    controls: [
      { action: '揀', keys: ['←→↑↓'], pad: ['十字'], touch: '←↑↓→' },
      { action: '確定', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'transit-stealth': {
    howTo: '躲探照燈偷過',
    controls: [
      { action: '郁', keys: ['WASD'], pad: ['十字'], touch: '←↑↓→' },
      { action: '匿', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'left',
    demoArt: 'idle',
  },
  'stall-recipe': {
    howTo: '符號放入空位',
    controls: [
      { action: '揀', keys: ['←→'], pad: ['←→'], touch: '← →' },
      { action: '放入', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'transit-coffee-tray': {
    howTo: '電視搶答：先撳先答',
    controls: [
      { action: '搶答', keys: ['Z'], pad: ['A'], touch: '紅掣' },
      { action: '揀答案', keys: ['↑↓', 'Z'], pad: ['↑↓', 'A'], touch: '選項' },
    ],
    controls2p: [
      { action: 'P1搶', keys: ['Z'], pad: ['A'], touch: '右紅掣' },
      { action: 'P2搶', keys: ['.'], pad: ['B'], touch: '左紅掣' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  claw: {
    howTo: '移爪落落夾公仔',
    controls: [
      { action: '左右', keys: ['←→'], pad: ['←→'], touch: '← →' },
      { action: '落爪', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    controls2p: [
      { action: '前後', keys: ['↑↓'], pad: ['↑↓'], touch: '↑ ↓' },
      { action: '落爪', keys: ['.'], pad: ['B'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'transit-photo': {
    howTo: '對準影相',
    controls: [
      { action: '移鏡', keys: ['WASD'], pad: ['十字'], touch: '←↑↓→' },
      { action: '影', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'photo',
  },
  'stall-shake': {
    howTo: '左右搖勻蜜糖',
    controls: [
      { action: '左拍', keys: ['A', '←'], pad: ['←'], touch: '←' },
      { action: '右拍', keys: ['D', '→'], pad: ['→'], touch: '→' },
    ],
    demoHint: 'left',
    demoArt: 'idle',
  },
  'stall-timing': {
    howTo: '睇節奏撳落',
    controls: [{ action: '撳', keys: ['Space', 'Enter'], pad: ['A'], touch: '確定' }],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
  'stall-claw': {
    howTo: '移爪落落夾公仔',
    controls: [
      { action: '左右', keys: ['←→'], pad: ['←→'], touch: '← →' },
      { action: '落爪', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
    demoArt: 'idle',
  },
}
