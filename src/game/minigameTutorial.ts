import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput, isPhonePlay } from './touchInput'
import { isTouchDevice } from './phone'
import { p2Pad } from './gamepadBridge'
import { FLAG_ART, addMgSheetSprite, flagPlayerFrame, setSheetFrame } from './minigameArt'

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
  /** mini-polish-1: Manus sheet for demo doll instead of ellipse/circle. */
  demoArt?: 'flag-lunbo'
}

const SEEN_KEY = 'sake-kuma-mg-seen-v2'

function seen(id: string): boolean {
  try {
    return !!JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}')[id]
  } catch {
    return false
  }
}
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
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 280)
  root.add(scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x0c0806, 0.92).setOrigin(0).setInteractive())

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

  // Demo stage (auto 3.5–4.5s)
  const demoTop = mode === '2p' && brief.controls2p?.length ? 188 : 160
  const demoArea = scene.add.graphics()
  demoArea.fillStyle(0x0e1820, 1).fillRoundedRect(56, demoTop, GAME_W - 112, 96, 6)
  demoArea.lineStyle(2, 0x3a5040, 1).strokeRoundedRect(56, demoTop, GAME_W - 112, 96, 6)
  root.add(demoArea)

  // mini-polish-1: flag tutorial uses Manus 倫寶 sheet; others keep simple doll.
  const useFlagLunbo = brief.demoArt === 'flag-lunbo'
  const dollSpr = useFlagLunbo
    ? addMgSheetSprite(
        scene,
        FLAG_ART.lunbo.key,
        FLAG_ART.lunbo.url,
        FLAG_ART.lunbo.fw,
        FLAG_ART.lunbo.fh,
        GAME_W / 2 - 40,
        demoTop + 88,
        72,
        0,
      )
    : null
  const doll = useFlagLunbo
    ? null
    : scene.add.ellipse(GAME_W / 2 - 40, demoTop + 58, 22, 28, 0x4a90d0, 1)
  const dollFace = useFlagLunbo
    ? null
    : scene.add.circle(GAME_W / 2 - 40, demoTop + 48, 8, 0xffe0b0)
  if (dollSpr) root.add(dollSpr)
  if (doll && dollFace) root.add([doll, dollFace])

  const hintTarget = brief.demoHint ?? 'confirm'
  const hintX =
    hintTarget === 'left' || hintTarget === 'up'
      ? 110
      : hintTarget === 'right' || hintTarget === 'down'
        ? GAME_W - 110
        : GAME_W / 2 + 90
  const hintY = demoTop + (hintTarget === 'up' ? 28 : hintTarget === 'down' ? 78 : 58)
  const hintBtn = scene.add
    .rectangle(hintX, hintY, 56, 36, 0x1a1420, 0.95)
    .setStrokeStyle(2, 0xffe08a)
  const hintLbl = scene.add
    .text(
      hintX,
      hintY,
      face === 'touch'
        ? brief.controls[0]?.touch ?? '確定'
        : face === 'gamepad'
          ? brief.controls[0]?.pad[0] ?? 'A'
          : brief.controls[0]?.keys[0] ?? 'Z',
      { fontFamily: FONT_UI, fontSize: '12px', color: '#fff4d0' },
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

  // Demo animation: doll walks toward hint and "presses" (Manus lunbo raises flags).
  let demoT = 0
  const demoMs = 3800 + Math.floor(Math.random() * 800)
  const demoTick = (_t: number, dt: number) => {
    if (gone) return
    demoT += dt
    const p = Math.min(1, demoT / demoMs)
    const bob = Math.sin(demoT / 120) * 3
    const x0 = GAME_W / 2 - 80
    const x1 = hintX - 36
    const x = x0 + (x1 - x0) * Math.min(1, p * 1.4)
    if (dollSpr) {
      dollSpr.setPosition(x, demoTop + 88 + bob)
      // Cycle idle → raise red → raise blue → both (flag sheet frames).
      const phase = Math.floor(demoT / 450) % 4
      const fr =
        phase === 0
          ? flagPlayerFrame(false, false)
          : phase === 1
            ? flagPlayerFrame(true, false)
            : phase === 2
              ? flagPlayerFrame(false, true)
              : flagPlayerFrame(true, true)
      setSheetFrame(dollSpr, fr)
    } else if (doll && dollFace) {
      doll.setPosition(x, demoTop + 58 + bob)
      dollFace.setPosition(x, demoTop + 48 + bob)
    }
    const pulse = 0.75 + 0.25 * Math.sin(demoT / 90)
    finger.setAlpha(pulse)
    hintBtn.setScale(1 + 0.06 * Math.sin(demoT / 90))
    if (demoT > demoMs * 0.55 && Math.floor(demoT / 280) % 2 === 0) {
      hintBtn.setFillStyle(0xe07a4f, 0.95)
    } else {
      hintBtn.setFillStyle(0x1a1420, 0.95)
    }
  }

  // Start / Skip — large phone-friendly hit targets (≥44×44)
  const mkAction = (x: number, label: string, fill: number, onClick: () => void) => {
    const bg = scene.add
      .rectangle(x, GAME_H - 48, 128, 48, fill, 0.98)
      .setStrokeStyle(2, 0xffe08a)
      .setInteractive({ useHandCursor: true })
    const tx = scene.add
      .text(x, GAME_H - 48, label, {
        fontFamily: FONT_UI,
        fontSize: '15px',
        color: '#fff6e0',
        stroke: '#2a1408',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
    const go = (p: Phaser.Input.Pointer, _x: number, _y: number, ev?: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.()
      p.event?.preventDefault?.()
      onClick()
    }
    bg.on('pointerdown', go)
    tx.setInteractive({ useHandCursor: true }).on('pointerdown', go)
    root.add([bg, tx])
  }

  let gone = false
  return new Promise<'play' | 'skip'>((resolve) => {
    const end = (r: 'play' | 'skip') => {
      if (gone) return
      gone = true
      markSeen(brief.id)
      scene.events.off('update', demoTick)
      scene.events.off('update', inputTick)
      scene.input.keyboard?.off('keydown', onKey)
      root.destroy(true)
      resolve(r)
    }

    mkAction(GAME_W / 2 - 80, '▶ 開始', 0x2a6a3a, () => {
      SFX.blip(720)
      end('play')
    })
    mkAction(GAME_W / 2 + 80, '略過', 0x4a3020, () => {
      SFX.blip(420)
      end('skip')
    })

    // Returning players still see full party card (glyphs matter on phone); demo shorter via seen.
    if (seen(brief.id)) {
      // keep UI; demo still runs once
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Enter') end('skip')
      else if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ') end('play')
    }
    const inputTick = () => {
      if (gone) return
      if (TouchInput.justPressed('start') || TouchInput.justPressed('menu')) end('skip')
      else if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump')) end('play')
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
    demoArt: extras?.demoArt,
  }
}

/** Catalog of device-aware controls for all 20 slots. */
export const TUTORIAL_CONTROLS: Record<string, Partial<TutorialBrief>> = {
  gacha: {
    howTo: '轉扭蛋機攞獎',
    controls: [{ action: '轉掣', keys: ['Z', '空白'], pad: ['A'], touch: '連撳' }],
    demoHint: 'mash',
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
    demoArt: 'flag-lunbo',
  },
  'transit-bike-climb': {
    howTo: '連撳踩單車上斜',
    controls: [{ action: '踩踏', keys: ['Z', 'J'], pad: ['A'], touch: '連撳' }],
    controls2p: [{ action: '踩踏', keys: ['→', '.'], pad: ['B'], touch: '連撳' }],
    demoHint: 'mash',
  },
  'stall-pour': {
    howTo: '倒漿到線就停',
    controls: [{ action: '倒漿', keys: ['空白', 'Z'], pad: ['A'], touch: '連撳' }],
    demoHint: 'confirm',
  },
  'transit-umbrella': {
    howTo: '左右走收雨點',
    controls: [
      { action: '左', keys: ['A', '←'], pad: ['←'], touch: '←' },
      { action: '右', keys: ['D', '→'], pad: ['→'], touch: '→' },
    ],
    demoHint: 'left',
  },
  'stall-lantern': {
    howTo: '記住熄燈再打著',
    controls: [
      { action: '揀燈', keys: ['←→'], pad: ['十字'], touch: '← →' },
      { action: '打著', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
  },
  'transit-kite': {
    howTo: '控風箏躲雀仔',
    controls: [
      { action: '上', keys: ['W', '↑'], pad: ['↑'], touch: '↑' },
      { action: '下', keys: ['S', '↓'], pad: ['↓'], touch: '↓' },
    ],
    demoHint: 'up',
  },
  'stall-tilt': {
    howTo: '傾斜入綠色窿',
    controls: [{ action: '傾斜', keys: ['WASD'], pad: ['左棍'], touch: '←↑↓→' }],
    demoHint: 'left',
  },
  'transit-ferry': {
    howTo: '撳掣過海避浪',
    controls: [
      { action: '左', keys: ['←'], pad: ['←'], touch: '←' },
      { action: '右', keys: ['→'], pad: ['→'], touch: '→' },
      { action: '跳', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
  },
  'stall-sashimi': {
    howTo: '標記到中線落刀',
    controls: [{ action: '落刀', keys: ['Z', '空白'], pad: ['A'], touch: '確定' }],
    demoHint: 'confirm',
  },
  'transit-memory-pics': {
    howTo: '翻牌配對相同圖',
    controls: [
      { action: '揀', keys: ['←→↑↓'], pad: ['十字'], touch: '←↑↓→' },
      { action: '翻', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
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
  },
  'bike-cage-chase': {
    howTo: '踩單車換線追籠',
    controls: [
      { action: '換線', keys: ['W/S'], pad: ['↑↓'], touch: '↑ ↓' },
      { action: '踩踏', keys: ['Z'], pad: ['A'], touch: '連撳' },
    ],
    demoHint: 'mash',
  },
  'bike-ride': {
    howTo: '踩單車跳過障礙',
    controls: [
      { action: '跳', keys: ['空白', 'W'], pad: ['A'], touch: '跳' },
      { action: '踩', keys: ['Z', 'J'], pad: ['B'], touch: '連撳' },
    ],
    demoHint: 'mash',
  },
  'stall-memory': {
    howTo: '記籠入邊隻再配',
    controls: [
      { action: '揀', keys: ['←→↑↓'], pad: ['十字'], touch: '←↑↓→' },
      { action: '確定', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
  },
  'transit-stealth': {
    howTo: '躲探照燈偷過',
    controls: [
      { action: '郁', keys: ['WASD'], pad: ['十字'], touch: '←↑↓→' },
      { action: '匿', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'left',
  },
  'stall-recipe': {
    howTo: '符號放入空位',
    controls: [
      { action: '揀', keys: ['←→'], pad: ['←→'], touch: '← →' },
      { action: '放入', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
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
  },
  'transit-photo': {
    howTo: '對準影相',
    controls: [
      { action: '移鏡', keys: ['WASD'], pad: ['十字'], touch: '←↑↓→' },
      { action: '影', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
  },
  'stall-shake': {
    howTo: '左右搖勻蜜糖',
    controls: [{ action: '搖', keys: ['空白', 'Z'], pad: ['A'], touch: '連撳' }],
    demoHint: 'mash',
  },
  'stall-timing': {
    howTo: '睇節奏撳落',
    controls: [{ action: '撳', keys: ['Z', '空白'], pad: ['A'], touch: '確定' }],
    demoHint: 'confirm',
  },
  'stall-claw': {
    howTo: '移爪落落夾公仔',
    controls: [
      { action: '左右', keys: ['←→'], pad: ['←→'], touch: '← →' },
      { action: '落爪', keys: ['Z'], pad: ['A'], touch: '確定' },
    ],
    demoHint: 'confirm',
  },
}
