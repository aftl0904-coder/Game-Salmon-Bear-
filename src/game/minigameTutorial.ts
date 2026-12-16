import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput, isPhonePlay } from './touchInput'
import { isTouchDevice } from './phone'
import { connectedPads, p2Pad, btn as padBtn } from './gamepadBridge'
import { bindGamePointer, freezeGamePointer, hitTestGame } from './fitCanvas'
import {
  allMinigameControlEntries,
  getMinigameControls,
  type ControlAction,
} from './minigameControls'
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

/** @deprecated controls-3p-1 — use ControlAction from minigameControls.json */
export type ControlGlyph = {
  action: string
  keys: string[]
  pad: string[]
  touch: string
}

function actionsToGlyphs(actions: ControlAction[]): ControlGlyph[] {
  return actions.map((a) => ({
    action: a.action,
    keys: [a.keyboard],
    pad: [a.gamepad],
    touch: a.phone,
  }))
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

/**
 * controls-3p-1 platform detection:
 * touch + pointer:coarse → phone; any connected gamepad → gamepad; else keyboard.
 */
export function detectInputFace(): InputFace {
  try {
    const coarse =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(pointer: coarse)')?.matches
    if ((isPhonePlay() || isTouchDevice()) && coarse) return 'touch'
    // Phone-play landscape without coarse still prefers touch pads.
    if (isPhonePlay()) return 'touch'
  } catch {
    if (isPhonePlay() || isTouchDevice()) return 'touch'
  }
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
  // Dim swallows Phaser hits only — no DOM preventDefault (fix-play-5).
  root.add(dim)

  const panel = scene.add.graphics()
  panel.fillStyle(0xc8902a, 1).fillRoundedRect(36, 28, GAME_W - 72, GAME_H - 56, 10)
  panel.fillStyle(0x1a1210, 0.98).fillRoundedRect(40, 32, GAME_W - 80, GAME_H - 64, 8)
  root.add(panel)

  const title = scene.add
    .text(GAME_W / 2, 48, brief.title, {
      fontFamily: FONT_UI,
      fontSize: '18px',
      color: '#ffd76a',
      stroke: '#2a1408',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
  const how = scene.add
    .text(GAME_W / 2, 68, clipHowTo(brief.howTo), {
      fontFamily: FONT_UI,
      fontSize: '14px',
      color: '#fff6e0',
    })
    .setOrigin(0.5)
  root.add([title, how])

  // controls-3p-1: three columns 📱｜⌨️｜🎮 — active platform gold + leftmost.
  // fix-play-8b: 「操作」≥8px below howto subtitle; ≥6px above header row.
  const opTitleY = Math.max(80, 68 + 10 + 8) // howto center 68, ~14px font → bottom ~75; +8 → 83
  const headerY = opTitleY + 24 // ≥ opTitleY + 11/2 + 14/2 + 6
  const colOrder: InputFace[] =
    face === 'touch'
      ? ['touch', 'keyboard', 'gamepad']
      : face === 'gamepad'
        ? ['gamepad', 'keyboard', 'touch']
        : ['keyboard', 'touch', 'gamepad']
  const colLabel: Record<InputFace, string> = {
    touch: '📱手機',
    keyboard: '⌨️鍵盤',
    gamepad: '🎮手掣',
  }
  const actW = 92
  const colW = 140
  const colGap = 4
  const tableW = actW + colGap + colW * 3 + colGap * 2
  const tableLeft = (GAME_W - tableW) / 2
  const actionRows =
    mode === '2p' && brief.controls2p?.length
      ? [
          ...brief.controls.map((c) => ({ who: '1P', c })),
          ...brief.controls2p.map((c) => ({ who: '2P', c })),
        ]
      : brief.controls.map((c) => ({ who: '', c }))
  const rowH = 18
  const rowsTop = headerY + 16
  // Clip each cell ≤20 chars; font ≥10px for 844×390 phone.
  const clip20 = (s: string) => (s.length <= 20 ? s : s.slice(0, 20))
  const cellFor = (c: ControlGlyph, f: InputFace) => clip20(glyphFor(c, f))
  const colsX0 = tableLeft + actW + colGap

  root.add(
    scene.add
      .text(GAME_W / 2, opTitleY, '操作', {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#8ad0ff',
      })
      .setOrigin(0.5),
  )

  root.add(
    scene.add
      .text(tableLeft + actW / 2, headerY, '動作', {
        fontFamily: FONT_UI,
        fontSize: '10px',
        color: '#8ad0ff',
      })
      .setOrigin(0.5),
  )
  colOrder.forEach((f, ci) => {
    const x = colsX0 + ci * (colW + colGap) + colW / 2
    const active = f === face
    const head = scene.add
      .rectangle(x, headerY, colW, 14, active ? 0x3a2a10 : 0x1a1420, 0.95)
      .setStrokeStyle(active ? 2 : 1, active ? 0xffd76a : 0x5a4030)
    const lab = scene.add
      .text(x, headerY, colLabel[f], {
        fontFamily: FONT_UI,
        fontSize: '10px',
        color: active ? '#ffe08a' : '#c8b090',
      })
      .setOrigin(0.5)
    root.add([head, lab])
  })

  actionRows.slice(0, 4).forEach((row, ri) => {
    const y = rowsTop + ri * rowH
    const tag = row.who ? `${row.who}${row.c.action}` : row.c.action
    root.add(
      scene.add
        .text(tableLeft + actW / 2, y, clip20(tag), {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: '#f0dcb0',
        })
        .setOrigin(0.5),
    )
    colOrder.forEach((f, ci) => {
      const x = colsX0 + ci * (colW + colGap) + colW / 2
      const active = f === face
      const box = scene.add
        .rectangle(x, y, colW, rowH - 2, active ? 0x2a2010 : 0x181410, 0.92)
        .setStrokeStyle(active ? 1.5 : 1, active ? 0xffd76a : 0x3a3028)
      const tx = scene.add
        .text(x, y, cellFor(row.c, f), {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: active ? '#ffe08a' : '#d0c0a0',
        })
        .setOrigin(0.5)
      root.add([box, tx])
    })
  })

  // Start / Skip metrics first so the demo box can shrink to leave ≥10px above them.
  const btnW = 148
  const btnH = 52
  const panelInnerBottom = GAME_H - 32
  const btnY = panelInnerBottom - 20 - btnH / 2
  const btnTop = btnY - btnH / 2

  // Demo stage (auto 3.5–4.5s) — tutorial-art: Manus dolls, or gacha wheel stop demo.
  const demoTop = Math.min(188, rowsTop + Math.min(4, actionRows.length) * rowH + 10)
  // polish-2 review C: shrink demo height (not the buttons) so demo bottom ↔ 開始/略過 ≥10px.
  // Budget includes 2px stroke outside the fill so the painted edge still clears the buttons.
  const DEMO_BTN_GAP = 18
  const demoH = Math.max(48, Math.min(64, btnTop - DEMO_BTN_GAP - demoTop))
  const demoArea = scene.add.graphics()
  demoArea.fillStyle(0x0e1820, 1).fillRoundedRect(56, demoTop, GAME_W - 112, demoH, 6)
  demoArea.lineStyle(2, 0x3a5040, 1).strokeRoundedRect(56, demoTop, GAME_W - 112, demoH, 6)
  demoArea.setData('demoLayout', {
    demoTop,
    demoH,
    demoBot: demoTop + demoH,
    btnTop,
    gap: btnTop - (demoTop + demoH),
  })
  root.add(demoArea)

  const demoArt = normalizeDemoArt(brief.demoArt)
  const isGachaDemo = demoArt === 'gacha'
  const who = demoWho(scene)
  const sheet = demoSheet(isGachaDemo ? 'idle' : demoArt, who)
  const dollH = Math.min(demoArt === 'bike' ? 56 : 64, demoH - 12)
  const dollFeetY = demoTop + demoH - 8
  const dollSpr = addMgSheetSprite(
    scene,
    sheet.key,
    sheet.url,
    sheet.fw,
    sheet.fh,
    isGachaDemo ? GAME_W / 2 - 120 : GAME_W / 2 - 40,
    dollFeetY,
    isGachaDemo ? 48 : dollH,
    0,
  )
  // flag-redo: Manus sheets paint 紅 on art-right; flip so 紅＝畫面左（同 in-game flagRace）.
  if (demoArt === 'flag') dollSpr.setFlipX(true)
  root.add(dollSpr)

  const hintTarget = brief.demoHint ?? 'confirm'
  let hintX = isGachaDemo
    ? GAME_W / 2 + 130
    : hintTarget === 'left' || hintTarget === 'up'
      ? 128
      : hintTarget === 'right' || hintTarget === 'down'
        ? GAME_W - 128
        : GAME_W / 2 + 90
  const hintY =
    demoTop +
    (isGachaDemo ? demoH * 0.55 : hintTarget === 'up' ? demoH * 0.28 : hintTarget === 'down' ? demoH * 0.78 : demoH * 0.55)
  const stopGlyph =
    face === 'touch' ? '停！' : face === 'gamepad' ? 'A' : 'Space'
  /** Compact chip label — strip 「左下／右下…」so long phone copy fits the demo box. */
  const demoChipText = (() => {
    if (isGachaDemo) return stopGlyph
    const c0 = brief.controls[0]
    const raw =
      face === 'touch'
        ? c0?.touch ?? '確定'
        : face === 'gamepad'
          ? c0?.pad[0] ?? 'A'
          : c0?.keys[0] ?? 'Z'
    return raw.replace(/^(左下|右下|左側|右側|左簇|右簇)\s*/u, '').trim() || raw
  })()
  const hintLbl = scene.add
    .text(hintX, hintY, demoChipText, {
      fontFamily: FONT_UI,
      fontSize: isGachaDemo ? '14px' : '12px',
      color: '#fff4d0',
    })
    .setOrigin(0.5)
  const chipW = Math.max(isGachaDemo ? 64 : 56, Math.ceil(hintLbl.width) + 20)
  const chipH = isGachaDemo ? 40 : 36
  // Keep chip fully inside the demo frame (x=56…GAME_W-56).
  const demoLeft = 56 + chipW / 2 + 4
  const demoRight = GAME_W - 56 - chipW / 2 - 4
  hintX = Phaser.Math.Clamp(hintX, demoLeft, demoRight)
  hintLbl.setX(hintX)
  const hintBtn = scene.add
    .rectangle(hintX, hintY, chipW, chipH, 0x1a1420, 0.95)
    .setStrokeStyle(2, 0xffe08a)
  // fix-play-8c: 「▼撳呢度」origin bottom-center; ≥6px clear above chip gold stroke.
  // Do NOT clamp to demoTop+18 — that lands the tip on the chip border.
  const chipTop = hintY - chipH / 2
  const finger = scene.add
    .text(hintX, chipTop - 8, '▼ 撳呢度', {
      fontFamily: FONT_UI,
      fontSize: '11px',
      color: '#ffb040',
      stroke: '#2a1408',
      strokeThickness: 2,
    })
    .setOrigin(0.5, 1)
  root.add([hintBtn, hintLbl, finger])

  // Gacha: draw a spinning wheel + green target; pulse「停！」when needle is in zone.
  const wheelG = scene.add.graphics()
  root.add(wheelG)
  const wheelCx = GAME_W / 2 - 10
  const wheelCy = demoTop + demoH * 0.48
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
        dollSpr.setPosition(GAME_W / 2 - 120, dollFeetY)
      } else {
        hintBtn.setFillStyle(0x1a1420, 0.95)
        const bob = Math.sin(demoT / 120) * 2
        dollSpr.setPosition(GAME_W / 2 - 120, dollFeetY + bob)
      }
      setSheetFrame(dollSpr, demoFrame('idle', demoT))
      return
    }

    const bob = Math.sin(demoT / 120) * 3
    const x0 = GAME_W / 2 - 80
    const x1 = hintX - 36
    const x = x0 + (x1 - x0) * Math.min(1, p * 1.4)
    dollSpr.setPosition(x, dollFeetY + bob)
    setSheetFrame(dollSpr, demoFrame(demoArt, demoT))
    if (demoT > demoMs * 0.55 && Math.floor(demoT / 280) % 2 === 0) {
      hintBtn.setFillStyle(0xe07a4f, 0.95)
    } else {
      hintBtn.setFillStyle(0x1a1420, 0.95)
    }
  }

  // Start / Skip — large phone-friendly hit targets (≥64×48); metrics computed above demo.
  type ActionHit = { x: number; y: number; w: number; h: number; go: () => void }
  const actionHits: ActionHit[] = []
  const mkAction = (x: number, label: string, fill: number, onClick: () => void) => {
    const bg = scene.add
      .rectangle(x, btnY, btnW, btnH, fill, 0.98)
      .setStrokeStyle(2, 0xffe08a)
      .setScrollFactor(0)
    const tx = scene.add
      .text(x, btnY, label, {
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
    actionHits.push({ x, y: btnY, w: btnW, h: btnH, go: onClick })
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
      try {
        scene.events.off('update', demoTick)
        scene.events.off('update', inputTick)
        scene.input.keyboard?.off('keydown', onKey)
      } catch {
        /* scene may be tearing down */
      }
      // fix-play-8c: kill demo tweens tied to this card before destroy.
      try {
        scene.tweens?.killTweensOf?.(finger)
        scene.tweens?.killTweensOf?.(hintBtn)
        scene.tweens?.killTweensOf?.(dollSpr)
      } catch {
        /* */
      }
      freezeGamePointer(300)
      console.log(r === 'play' ? '[mg] start' : '[mg] skip', source)
      markSeen(brief.id)
      try {
        if (root.active) root.destroy(true)
      } catch {
        /* ignore */
      }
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
        // Defer skip too so Esc JustDown cannot open pause the same frame.
        setTimeout(() => resolve(r), 0)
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

    // fix-play-8 §2a: footer hint for keyboard.
    root.add(
      scene.add
        .text(GAME_W / 2, GAME_H - 18, 'Enter／Space 開始　Esc 略過', {
          fontFamily: FONT_UI,
          fontSize: '11px',
          color: '#c8b090',
        })
        .setOrigin(0.5),
    )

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

    // fix-play-8 §2a: Enter／Space＝開始；Esc＝略過。手掣 A＝開始、B＝略過。
    // 讀 raw pad（唔靠 TouchInput.justPressed）——GameScene.update 會食咗 jump edge。
    let prevPadA = false
    let prevPadB = false
    const onKey = (e: KeyboardEvent) => {
      if (gone || e.repeat) return
      if (e.code === 'Escape') end('skip', `party-key-${e.code}`)
      else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ')
        end('play', `party-key-${e.code}`)
    }
    const inputTick = () => {
      if (gone) return
      const pad = connectedPads()[0] ?? null
      const aNow = padBtn(pad, 0) || TouchInput.isDown('jump')
      const bNow = padBtn(pad, 1) || TouchInput.isDown('attack')
      if (aNow && !prevPadA) end('play', 'party-pad-A')
      else if (bNow && !prevPadB) end('skip', 'party-pad-B')
      prevPadA = aNow
      prevPadB = bNow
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
  const fromJson = getMinigameControls(id)
  const title = fromJson?.name ?? pages[0]?.title ?? '小遊戲'
  const howRaw =
    fromJson?.howTo ??
    (pages[0]?.lines?.[0] ?? pages[0]?.tip ?? '跟提示玩').replace(/[，。！？、]/g, '')
  return {
    id,
    title,
    howTo: clipHowTo(howRaw),
    controls: extras?.controls ?? (fromJson ? actionsToGlyphs(fromJson.actions) : [
      { action: '確定', keys: ['Z', 'J'], pad: ['A'], touch: '確定' },
      { action: '移動', keys: ['←→'], pad: ['十字'], touch: '← →' },
    ]),
    controls2p:
      extras?.controls2p ??
      (fromJson?.twoPlayer ? actionsToGlyphs(fromJson.twoPlayer) : undefined),
    pages,
    demoHint: extras?.demoHint ?? fromJson?.demoHint ?? 'confirm',
    demoArt: extras?.demoArt ?? fromJson?.demoArt ?? 'idle',
  }
}

/**
 * controls-3p-1: facade over data/minigame-controls.json (no duplicated control rows).
 */
export const TUTORIAL_CONTROLS: Record<string, Partial<TutorialBrief>> = (() => {
  const out: Record<string, Partial<TutorialBrief>> = {}
  for (const g of allMinigameControlEntries()) {
    out[g.id] = {
      howTo: g.howTo,
      controls: actionsToGlyphs(g.actions),
      controls2p: g.twoPlayer ? actionsToGlyphs(g.twoPlayer) : undefined,
      demoHint: g.demoHint,
      demoArt: g.demoArt,
    }
  }
  return out
})()
