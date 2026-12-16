import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { markHd } from './heroAnims'
import { SFX } from './audio'
import { TouchInput, isPhonePlay } from './touchInput'
import { btn, connectedPads, p2Pad, padDir } from './gamepadBridge'
import { setPhoneCombatPadsVisible } from './TouchControls'
import { floatText } from './fx'
import { buzz, HAPTIC, isTouchDevice, startMotion, takeShake, tilt, tiltY } from './phone'
import {
  gradeResult,
  showSegmentBanner,
  TIMING_WINDOWS_MS,
  type MiniGrade,
  type MiniKind,
} from './minigameFramework'
import {
  briefFromPages,
  showPartyTutorial,
  TUTORIAL_CONTROLS,
  type Page,
} from './minigameTutorial'
import {
  FLAG_ART,
  MINI2_ART,
  WAFFLE_ART,
  addMgBg,
  addMgBgCover,
  addMgImageFit,
  addMgSheetSprite,
  flagMamaFrame,
  flagPlayerFrame,
  setSheetFrame,
  wireMgBackdrop,
  attachTextPill,
} from './minigameArt'
import {
  bindGamePointer,
  freezeGamePointer,
  gamePointerFrozen,
  hitTestGame,
  pointerToGame,
} from './fitCanvas'
import { wireMinigamePause, showPauseHowto } from './minigamePause'
import { MG_TARGET_MS, mgScale } from './mgDifficulty'

export type { Page }

/**
 * Little phone-feel minigames shown as overlays (they never block the story: each has a
 * generous timeout that finishes it for you).
 *  - shakeHoney: shake the phone (or mash) to mix the picnic honey
 *  - stirCoffee: draw circles (or rotate the stick / arrows) to stir 咖啡媽媽's coffee
 */

export type Mini<T = void> = { done: Promise<T>; destroy: () => void }
export type CoffeeResult = { stirred: number }

function frame(scene: Phaser.Scene, title: string, dim = 0.72) {
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 260)
  root.add(scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x0c0806, dim).setOrigin(0).setInteractive())
  // fix-play-6 P8a: title above progress bar so the bar never covers the title text.
  const t = scene.add
    .text(GAME_W / 2, 28, title, { fontFamily: FONT_UI, fontSize: '18px', color: '#ffe08a', stroke: '#2a1408', strokeThickness: 4 })
    .setOrigin(0.5)
  const hint = scene.add.text(GAME_W / 2, GAME_H - 46, '', { fontFamily: FONT_UI, fontSize: '12px', color: '#f0dcb0', align: 'center' }).setOrigin(0.5)
  const barBg = scene.add.rectangle(GAME_W / 2, 52, 220, 10, 0x2a1a10).setStrokeStyle(2, 0xc8902a)
  const bar = scene.add.rectangle(GAME_W / 2 - 108, 52, 0, 6, 0xffc040).setOrigin(0, 0.5)
  root.add([t, hint, barBg, bar])
  attachTextPill(scene, hint, root)
  return { root, title: t, hint, bar, barBg }
}

function ensureMgTex(scene: Phaser.Scene, key: string, url: string) {
  if (scene.textures.exists(key)) return
  scene.load.image(key, url)
  scene.load.start()
}

/** Prefer real texture when already cached; otherwise hide until load completes (no green missing box). */
function mgSprite(
  scene: Phaser.Scene,
  key: string,
  url: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Phaser.GameObjects.Image {
  ensureMgTex(scene, key, url)
  if (!scene.textures.exists('__mg_blank')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false)
    g.fillStyle(0x000000, 0).fillRect(0, 0, 2, 2)
    g.generateTexture('__mg_blank', 2, 2)
    g.destroy()
  }
  const ready = scene.textures.exists(key)
  const img = scene.add.image(x, y, ready ? key : '__mg_blank').setDisplaySize(w, h)
  if (!ready) {
    img.setVisible(false)
    const onDone = () => {
      if (!img.active) return
      if (scene.textures.exists(key)) {
        img.setTexture(key).setDisplaySize(w, h).setVisible(true)
      }
    }
    scene.load.once(`filecomplete-image-${key}`, onDone)
    scene.load.once(Phaser.Loader.Events.COMPLETE, onDone)
  }
  return img
}

/**
 * Party-style pre-start tutorial (fix-play-2). Device-matched glyphs, auto demo,
 * Start／略過. Legacy Page[] call sites keep working via briefFromPages.
 */
export function showTutorial(scene: Phaser.Scene, id: string, pages: Page[]): Promise<'play' | 'skip'> {
  // controls-3p-1: briefFromPages reads data/minigame-controls.json; TUTORIAL_CONTROLS is a facade.
  const extras = TUTORIAL_CONTROLS[id] ?? {}
  const brief = briefFromPages(id, pages, extras)
  if (extras.howTo) brief.howTo = extras.howTo
  if (extras.controls) brief.controls = extras.controls
  if (extras.controls2p) brief.controls2p = extras.controls2p
  if (extras.demoHint) brief.demoHint = extras.demoHint
  if (extras.demoArt) brief.demoArt = extras.demoArt
  // pads-hide: combat cluster sits above tutorial (depth); hide for the whole card.
  // Skip restores; play leaves hidden so mountMinigamePads can own the screen.
  setPhoneCombatPadsVisible(scene, false)
  // fix-play-4 #1: UIScene is launched above `play`. setVisible(false) alone still
  // leaves its InputPlugin live on some builds, so phone taps never reach the party
  // card on `play`. Disable UI input for the card, then restore.
  const ui = scene.scene.get('UIScene') as Phaser.Scene | undefined
  const uiWasVisible = !!ui && scene.scene.isVisible('UIScene')
  const uiInputWas = ui?.input?.enabled !== false
  if (ui) {
    scene.scene.setVisible(false, 'UIScene')
    if (ui.input) ui.input.enabled = false
  }
  return showPartyTutorial(scene, brief).then((choice) => {
    if (ui) {
      if (ui.input) ui.input.enabled = uiInputWas
      if (uiWasVisible) scene.scene.setVisible(true, 'UIScene')
    }
    if (choice === 'skip') setPhoneCombatPadsVisible(scene, true)
    else setPhoneCombatPadsVisible(scene, false)
    return choice
  })
}

const anyPress = () =>
  TouchInput.justPressed('attack') || TouchInput.justPressed('jump') || TouchInput.justPressed('start') || TouchInput.justPressed('special')

// ── 搖勻蜂蜜 ─────────────────────────────────────────────────────────────

export function shakeHoney(scene: Phaser.Scene): Mini<RoundResult> {
  const ui = frame(scene, '搖勻啲蜂蜜！')
  const touch = isTouchDevice()
  ui.hint.setText(touch ? '左右交替跟拍（← →）' : '← → 交替跟拍（空白＝跟當前邊）')
  wireMgBackdrop(scene, ui.root, 'honeyshop-bg', '/art/mini2/honeyshop-bg.jpg')
  const jarKey = scene.textures.exists('cs-jar-real') ? 'cs-jar-real' : 'coin'
  const jar = scene.add.image(GAME_W / 2, GAME_H / 2 + 30, jarKey).setOrigin(0.5, 0.85).setScale(3)
  ui.root.add(jar)
  void startMotion()
  const BPM = [80, 100, 120] as const
  const BEATS_PER_SEG = 60  // fix-play-8: was 4 (~111s across 3 segs)
  let seg = 1
  let beat = 0
  let expectLeft = true
  let nextBeatAt = 0
  let wobble = 0
  let finished = false
  let startedShake = scene.time.now
  const res: RoundResult = { good: 0, total: BPM.length * BEATS_PER_SEG }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))

  const scheduleBeat = () => {
    const bpm = BPM[seg - 1] ?? 100
    nextBeatAt = scene.time.now + 60000 / bpm
  }

  const hit = (left: boolean) => {
    if (finished) return
    const window = TIMING_WINDOWS_MS[seg - 1] ?? 200
    if (scene.time.now < nextBeatAt - window || scene.time.now > nextBeatAt + window) return
    const ok = left === expectLeft
    if (ok) {
      res.good++
      SFX.coin()
      buzz(HAPTIC.power)
    } else {
      SFX.blip(240)
    }
    expectLeft = !expectLeft
    beat++
    wobble = 1
    scheduleBeat()
    if (beat >= BEATS_PER_SEG) {
      beat = 0
      expectLeft = true
      seg++
      if (seg > 3) return finish()
      void showSegmentBanner(scene, seg as 1 | 2 | 3).then(() => scheduleBeat())
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || pause.frozen()) return
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') hit(true)
    if (e.code === 'ArrowRight' || e.code === 'KeyD') hit(false)
    if (['Space', 'KeyF', 'KeyJ', 'KeyK'].includes(e.code)) hit(expectLeft)
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (pause.frozen()) return
    hit(p.x < GAME_W / 2)
  }
  scene.input.on('pointerdown', onTap)
  scene.input.keyboard?.on('keydown', onKey)
  let lastBuzz = 0
  const tick = () => {
    if (finished) return
    if (pause.frozen()) return
    const e = takeShake()
    if (e > 8 && scene.time.now - lastBuzz > 160) {
      lastBuzz = scene.time.now
      const left = tilt() < 0
      hit(left)
    }
    if (TouchInput.justPressed('left')) hit(true)
    if (TouchInput.justPressed('right')) hit(false)
  wobble = Math.max(0, wobble - 0.04)
    jar.setAngle(Math.sin(scene.time.now / 45) * 24 * wobble)
    ui.bar.width = 216 * (res.good / res.total)
    if (scene.time.now > nextBeatAt + 450 && beat < BEATS_PER_SEG) {
      expectLeft = !expectLeft
      beat++
      scheduleBeat()
      if (beat >= BEATS_PER_SEG) {
        beat = 0
        expectLeft = true
        seg++
        if (seg > 3) return finish()
        void showSegmentBanner(scene, seg as 1 | 2 | 3).then(() => scheduleBeat())
      }
    }
    // fix-play-8: allow full ~111s three-seg shake (was hard-capped at 52s).
    if (scene.time.now - startedShake > MG_TARGET_MS + 20_000) finish()
  }
  const finish = () => {
    if (finished) return
    finished = true
    jar.setAngle(0)
    ui.bar.width = 216
    ui.title.setText(res.good >= 9 ? '搖勻咗！好香呀～' : '（幫你搖埋）')
    SFX.sparkle()
    buzz(HAPTIC.honey)
    Object.assign(res, finishRound(res, 'timing', 'shake'))
    scene.time.delayedCall(700, destroy)
  }
  scene.events.on('update', tick)
  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    try { pause.destroy() } catch { /* */ }
    scene.events.off('update', tick)
    scene.input.off('pointerdown', onTap)
    scene.input.keyboard?.off('keydown', onKey)
    ui.root.destroy(true)
    resolve(res)
  }
  void showSegmentBanner(scene, 1).then(() => scheduleBeat())
  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
    onRestart: () => {
      finished = false
      gone = false
      seg = 1
      beat = 0
      expectLeft = true
      res.good = 0
      wobble = 0
      jar.setAngle(0)
      startedShake = scene.time.now
      ui.title.setText('搖勻啲蜂蜜！')
      void showSegmentBanner(scene, 1).then(() => scheduleBeat())
    },
    onHowto: () =>
      showPauseHowto(scene, '搖勻蜂蜜', [
        '←→ 交替跟拍（空白＝跟當前邊）',
        '手機：左右半邊／搖機',
        '跟住節奏三個段落',
      ]),
  })

  return { done, destroy }
}

// ── 攪咖啡 ─────────────────────────────────────────────────────────────

const DIRS: Record<string, number> = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
}

/** Stir for up to 8 s, then done. */
export function stirCoffee(scene: Phaser.Scene): Mini<CoffeeResult> {
  const ui = frame(scene, '咖啡媽媽：攪勻杯咖啡先飲！')
  const touch = isTouchDevice()
  ui.hint.setText(touch ? '手指喺杯上面打圈' : '方向鍵轉圈（↑→↓←）')
  const cx = GAME_W / 2
  const cy = GAME_H / 2 + 16
  const R = 62
  // mini-art-2: coffee bg / cup / spoon (procedural mug fallback).
  const bg = addMgBgCover(scene, MINI2_ART.coffeeBg.key, MINI2_ART.coffeeBg.url, -1)
  const dim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.25).setOrigin(0)
  const hasCup = scene.textures.exists(MINI2_ART.coffeeCup.key)
  const cupArt = hasCup
    ? scene.add.image(cx, cy + 8, MINI2_ART.coffeeCup.key).setDisplaySize(R * 2.6, R * 2.1).setOrigin(0.5, 0.55)
    : null
  const spoonArt = scene.textures.exists(MINI2_ART.coffeeSpoon.key)
    ? scene.add.image(cx, cy, MINI2_ART.coffeeSpoon.key).setDisplaySize(48, 48).setOrigin(0.5, 0.85)
    : null
  // Mug: rim, coffee, handle; latte swirl drawn each frame.
  const g = scene.add.graphics()
  if (!hasCup) {
    g.fillStyle(0x1a1210, 1).fillCircle(cx, cy, R + 10)
    g.fillStyle(0xf4ead8, 1).fillCircle(cx, cy, R + 8)
    g.fillStyle(0x1a1210, 1).fillRoundedRect(cx + R + 2, cy - 18, 30, 36, 12)
    g.fillStyle(0xf4ead8, 1).fillRoundedRect(cx + R + 6, cy - 12, 20, 24, 8)
    g.fillStyle(0x5a3418, 1).fillCircle(cx, cy, R)
  }
  const swirl = scene.add.graphics()
  const spoon = scene.add.graphics()
  ui.root.add([bg, dim, g, ...(cupArt ? [cupArt] : []), swirl, spoon, ...(spoonArt ? [spoonArt] : [])])
  let acc = 0 // radians stirred (signed)
  let prevA: number | null = null
  let prevDir = -1
  let phase: 'stir' | 'end' = 'stir'
  const result: CoffeeResult = { stirred: 0 }
  let resolve!: (r: CoffeeResult) => void
  const done = new Promise<CoffeeResult>((r) => (resolve = r))
  const started = scene.time.now
  const STIR_MS = 8000
  const timer = scene.add.text(GAME_W / 2 + 128, GAME_H - 72, '', { fontFamily: FONT_UI, fontSize: '12px', color: '#ffe08a' }).setOrigin(0, 0.5)
  ui.root.add([timer])

  const turnBy = (d: number) => {
    acc += d
    if (Math.abs(d) > 0.05) {
      const t = scene.time.now
      if (t % 4 < 1) buzz(8)
    }
  }
  const onMove = (p: Phaser.Input.Pointer) => {
    if (phase !== 'stir' || !p.isDown) return
    const a = Math.atan2(p.y - cy, p.x - cx)
    if (prevA !== null) {
      let d = a - prevA
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      if (Math.abs(d) < 1.2) turnBy(d)
    }
    prevA = a
  }
  const onDown = (p: Phaser.Input.Pointer) => {
    prevA = Math.atan2(p.y - cy, p.x - cx)
  }
  const onUp = () => {
    prevA = null
  }
  const dirStep = (d: number) => {
    if (prevDir >= 0) {
      if (d === (prevDir + 1) % 4) turnBy(Math.PI / 2)
      else if (d === (prevDir + 3) % 4) turnBy(-Math.PI / 2)
    }
    prevDir = d
  }
  const onKey = (e: KeyboardEvent) => {
    if (phase === 'stir' && e.code in DIRS) dirStep(DIRS[e.code]!)
  }
  const onKeyUp = () => {}
  scene.input.on('pointermove', onMove)
  scene.input.on('pointerdown', onDown)
  scene.input.on('pointerup', onUp)
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.keyboard?.on('keyup', onKeyUp)

  const NEED = Math.PI * 2 * 3 // three full turns
  const tick = (_t: number, _dt: number) => {
    if (phase === 'end') return
    if (phase === 'stir') {
      // Touch pad / gamepad stick: rotate through the four directions.
      for (const [k, d] of [['up', 0], ['right', 1], ['down', 2], ['left', 3]] as const) if (TouchInput.justPressed(k)) dirStep(d)
      const now = scene.time.now
      const left = Math.max(0, STIR_MS - (now - started))
      timer.setText(`${(left / 1000).toFixed(1)}秒`).setColor(left < 2500 ? '#ff8a6a' : '#ffe08a')
      const p = Math.min(1, Math.abs(acc) / NEED)
      ui.bar.width = 216 * p
      const sp = Math.sign(acc) || 1
      // Latte swirl spins with the stirring and blends in.
      swirl.clear()
      for (let k = 0; k < 3; k++) {
        swirl.lineStyle(3, 0xe8c8a0, 0.9 - p * 0.6)
        swirl.beginPath()
        for (let i = 0; i <= 24; i++) {
          const th = acc * 1.2 + k * 2.1 + i * 0.22 * sp
          const r = 8 + i * 2
          const x = cx + Math.cos(th) * r
          const y = cy + Math.sin(th) * r
          if (i === 0) swirl.moveTo(x, y)
          else swirl.lineTo(x, y)
        }
        swirl.strokePath()
      }
      swirl.fillStyle(0xc89a6a, p * 0.7).fillCircle(cx, cy, R - 4)
      const sa = acc * 1.0 - Math.PI / 2
      spoon.clear()
      if (spoonArt) {
        const sx = cx + Math.cos(sa) * 22
        const sy = cy + Math.sin(sa) * 22
        spoonArt.setPosition(sx, sy).setRotation(sa + Math.PI / 2).setVisible(true)
      } else {
        spoon.lineStyle(5, 0x1a1210, 1).lineBetween(cx + Math.cos(sa) * 30, cy + Math.sin(sa) * 30, cx + Math.cos(sa) * 30 + 30, cy + Math.sin(sa) * 30 - 70)
        spoon.lineStyle(3, 0xc8c8d0, 1).lineBetween(cx + Math.cos(sa) * 30, cy + Math.sin(sa) * 30, cx + Math.cos(sa) * 30 + 30, cy + Math.sin(sa) * 30 - 70)
        spoon.fillStyle(0xc8c8d0, 1).fillEllipse(cx + Math.cos(sa) * 30, cy + Math.sin(sa) * 30, 12, 8)
      }
      result.stirred = p
      if (p >= 1 || left <= 0) finish()
    }
  }
  const finish = () => {
    phase = 'end'
    ui.bar.width = 216
    ui.title.setText(result.stirred >= 1 ? '啱啱好！飲啦～' : '未攪勻……都飲咗先！')
    SFX.gulp()
    buzz(HAPTIC.power)
    scene.time.delayedCall(800, () => {
      destroy()
    })
  }
  scene.events.on('update', tick)
  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    phase = 'end'
    scene.events.off('update', tick)
    scene.input.off('pointermove', onMove)
    scene.input.off('pointerdown', onDown)
    scene.input.off('pointerup', onUp)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.keyboard?.off('keyup', onKeyUp)
    ui.root.destroy(true)
    resolve(result)
  }
  return { done, destroy }
}

// ── 倒漿：撳住倒，啱啱滿放手 ─────────────────────────────────────────────

export type RoundResult = {
  good: number
  total: number
  grade?: MiniGrade
  medalId?: string
  skipped?: boolean
}

function finishRound(res: RoundResult, kind: MiniKind, medalId: string): RoundResult {
  const graded = gradeResult(res.good, res.total, kind, false, medalId)
  return { ...res, grade: graded.grade, medalId }
}

/**
 * Hold to pour, let go when the mould is just full (第 2 關・夾餅叔叔).
 * Overflow is the punishment, so letting go early is safe but scores less.
 */
export function pourGame(
  scene: Phaser.Scene,
  rounds = 12,  // fix-play-8: was 3
  opts?: { title?: string; liquid?: number },
): Mini<RoundResult> {
  const ui = frame(scene, opts?.title ?? '夾餅叔叔：倒啱啱滿')
  const touch = isTouchDevice()
  // fix-play-7 follow-up: raise mould; tip under mould as its own line; hold pad BR.
  const cx = GAME_W / 2
  const cy = 118
  const W = 150
  const H = 54
  // Iron displayH=140 → bottom ≈ cy+56+70. Tip ≥8px under that; pad at GAME_H-46.
  const tipY = Math.min(cy + 56 + 70 + 16, GAME_H - 78)
  ui.hint.setText(touch ? '撳住＝倒漿　放手＝停' : '撳住空白／Z＝倒漿　放手＝停')
  ui.hint.setPosition(cx, tipY)
  ui.hint.setFontSize('13px')
  ui.hint.setDepth(DEPTH.UI + 270)
  // fix-play-6 P8a: keep frame title at y=28; put fill bar under title (not over it),
  // then pourGame keeps a second read near the mould via `label` only.
  ui.barBg.setY(52)
  ui.bar.setY(52)
  const liquid = opts?.liquid ?? 0xe8c060
  // mini-art-2：pour-bg / mould / bottle / done；缺圖時 fallback art-wire-4 或程式畫。
  const pourBg = addMgBgCover(scene, MINI2_ART.pourBg.key, MINI2_ART.pourBg.url, -1)
  const pourDim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.25).setOrigin(0)
  const g = scene.add.graphics()
  const hasM2Mould = scene.textures.exists(MINI2_ART.pourMould.key)
  const hasM2Bottle = scene.textures.exists(MINI2_ART.pourBottle.key)
  const mould = hasM2Mould
    ? scene.add.image(cx, cy + 56, MINI2_ART.pourMould.key).setDisplaySize(120, 156).setOrigin(0.5, 0.5)
    : addMgSheetSprite(
        scene,
        WAFFLE_ART.iron.key,
        WAFFLE_ART.iron.url,
        WAFFLE_ART.iron.fw,
        WAFFLE_ART.iron.fh,
        cx,
        cy + 56,
        140,
        0,
      ).setOrigin(0.5, 0.5)
  const jugSpr = hasM2Bottle
    ? scene.add.image(cx + 70, cy - 40, MINI2_ART.pourBottle.key).setDisplaySize(66, 72).setOrigin(0.5, 0.85)
    : addMgSheetSprite(
        scene,
        WAFFLE_ART.bottle.key,
        WAFFLE_ART.bottle.url,
        WAFFLE_ART.bottle.fw,
        WAFFLE_ART.bottle.fh,
        cx + 70,
        cy - 40,
        72,
        0,
      ).setOrigin(0.5, 0.5)
  const doneKey = scene.textures.exists(MINI2_ART.pourDone.key) ? MINI2_ART.pourDone : WAFFLE_ART.done
  const doneSpr = addMgImageFit(scene, doneKey.key, doneKey.url, cx, cy + 40, 72, 0.5).setVisible(false)
  const uncle = addMgSheetSprite(
    scene,
    WAFFLE_ART.uncle.key,
    WAFFLE_ART.uncle.url,
    WAFFLE_ART.uncle.fw,
    WAFFLE_ART.uncle.fh,
    72,
    GAME_H - 8,
    110,
    0,
  )
  const medalBadge = mgSprite(scene, 'mg-medal-pour', '/art/minigames/medal-pour.png', GAME_W - 52, 120, 36, 36).setAlpha(0.9)
  // Below title (28) + bar (52); clear of title glyphs.
  const label = scene.add.text(cx, 68, '', { fontFamily: FONT_UI, fontSize: '13px', color: '#ffe08a' }).setOrigin(0.5)
  const lineHint = scene.add
    .text(cx + W / 2 + 8, cy - H / 2 + 4, '◀ 倒到呢條線', {
      fontFamily: FONT_UI,
      fontSize: '12px',
      color: '#80ff90',
      stroke: '#1a2a10',
      strokeThickness: 3,
    })
    .setOrigin(0, 0.5)
  // fix-play-7 follow-up: hold pad bottom-right (after combat pads hidden); ≥8px from pause / mould / bar.
  const padHintX = GAME_W - 58
  const padHintY = GAME_H - 46
  const holdHint = scene.add
    .text(padHintX - 72, padHintY, touch ? '👉 撳住' : '空白／Z', {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#ffe08a',
      stroke: '#1a1008',
      strokeThickness: 3,
    })
    .setOrigin(1, 0.5)
  ui.root.add([pourBg, pourDim, g, mould, jugSpr, doneSpr, uncle, medalBadge, label, lineHint, holdHint])
  attachTextPill(scene, label, ui.root)

  const SEG_TOL = [0.15, 0.1, 0.07] as const
  const SEG_FLOW = [1.0, 1.3, 1.6] as const
  let fill = 0
  let held = false
  let round = 1
  let spilled = false
  let settle = 0
  const res: RoundResult = { good: 0, total: rounds }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  const started = scene.time.now

  const draw = () => {
    g.clear()
    const hasArt = hasM2Mould || scene.textures.exists(WAFFLE_ART.iron.key)
    mould.setVisible(hasArt)
    jugSpr.setVisible(hasM2Bottle || hasArt)
    uncle.setVisible(scene.textures.exists(WAFFLE_ART.uncle.key))
    if (!hasM2Mould && hasArt) {
      const ironFrame = fill < 0.35 ? 0 : fill < 0.92 ? 1 : 2
      setSheetFrame(mould, ironFrame)
    }
    if (!hasM2Bottle && hasArt) setSheetFrame(jugSpr, held ? 1 : 0)
    setSheetFrame(uncle, settle > 0 && fill >= 0.85 && fill <= 1.08 && !spilled ? 1 : 0)
    const targetY = cy - H / 2 + 2
    if (!hasArt) {
      g.fillStyle(0x3a2a20, 1).fillRoundedRect(cx - 100, cy - 48, 200, 100, 8)
      g.fillStyle(0x5a4030, 1).fillRoundedRect(cx - 92, cy - 40, 184, 84, 6)
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          const mx = cx - 70 + col * 32
          const my = cy - 28 + row * 24
          g.fillStyle(0x2a1810, 1).fillRoundedRect(mx, my, 26, 18, 3)
        }
      }
      g.fillStyle(0x1a1210, 0.55).fillRect(cx - W / 2 - 2, cy - H / 2 - 2, W + 4, H + 4)
      const h = Math.min(1.12, fill) * H
      g.fillStyle(spilled ? 0x8a5a2a : liquid, 0.92).fillRect(cx - W / 2 + 2, cy + H / 2 - h, W - 4, Math.min(h, H - 2))
    } else {
      // Soft fill read over mould (judgement band unchanged).
      const h = Math.min(1.12, fill) * H
      g.fillStyle(spilled ? 0x8a5a2a : liquid, 0.35).fillRect(cx - W / 2 + 2, cy + H / 2 - h, W - 4, Math.min(h, H - 2))
    }
    g.fillStyle(0x3a8a40, 0.35).fillRect(cx - W / 2, targetY, W, 10)
    g.lineStyle(3, 0x80ff90, 1).lineBetween(cx - W / 2 - 6, targetY + 5, cx + W / 2 + 6, targetY + 5)
    g.fillStyle(0x80ff90, 1).fillTriangle(cx - W / 2 - 10, targetY + 5, cx - W / 2 - 2, targetY, cx - W / 2 - 2, targetY + 10)
    lineHint.setPosition(cx + W / 2 + 10, targetY + 5)
    lineHint.setAlpha(0.85 + 0.15 * Math.sin(scene.time.now / 200))
    if (fill > 1) {
      g.fillStyle(liquid, 0.75).fillRect(cx - W / 2 - 10, cy + H / 2, 8, (fill - 1) * 60)
      g.fillStyle(liquid, 0.75).fillRect(cx + W / 2 + 2, cy + H / 2, 8, (fill - 1) * 60)
    }
    const jx = held ? cx + 36 : cx + 70
    const jy = held ? cy - 88 : cy - 70
    jugSpr.setAngle(hasArt ? (held ? -28 : 0) : held ? -55 : -25)
    jugSpr.setPosition(jx, jy)
    if (held) {
      g.fillStyle(liquid, 0.95).fillTriangle(cx + 18, cy - H / 2 - 40, cx + 28, cy - H / 2 - 40, cx + 14, cy - H / 2 + 4)
      g.fillStyle(liquid, 0.85).fillRect(cx + 10, cy - H / 2 - 8, 8, 14)
    }
    if (settle > 0 && fill >= 0.85 && fill <= 1.08 && !spilled) {
      doneSpr.setVisible(scene.textures.exists(doneKey.key))
    } else {
      doneSpr.setVisible(false)
    }
    label.setText(`第 ${round} ／ ${rounds} 底　　${Math.round(Math.min(fill, 1.2) * 100)}%`)
    ui.bar.width = 216 * Math.min(1, fill)
  }

  const land = () => {
    const tol = SEG_TOL[Math.min(2, round - 1)] ?? 0.1
    const ok = fill >= 1 - tol && fill <= 1 + tol * 0.5
    if (ok) {
      res.good++
      SFX.coin()
      buzz(HAPTIC.power)
      floatText(scene, cx, cy - 40, '啱啱好！', '#ffd040', { size: 16, dur: 800 })
    } else if (fill > 1.02) {
      SFX.potShatter()
      buzz(40)
      floatText(scene, cx, cy - 40, '瀉咗！', '#ff8a6a', { size: 15, dur: 800 })
    } else {
      SFX.blip(240)
      floatText(scene, cx, cy - 40, '唔夠滿', '#c0b0a0', { size: 14, dur: 800 })
    }
    // mini-art-2: show done waffle ~0.6s
    settle = 600
  }

  let finished = false
  let runStarted = started
  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    if (settle > 0) {
      settle -= dt
      if (settle <= 0) {
        round++
        if (round > rounds) return finish()
        fill = 0
        spilled = false
        void showSegmentBanner(scene, Math.min(3, round) as 1 | 2 | 3)
        draw()
      }
      return
    }
    // fix-play-7: phone only counts the「撳住」pad / attack (not whole-screen pointer on mould).
    const down = touch
      ? TouchInput.isDown('attack') || keyDown
      : scene.input.activePointer.isDown ||
        TouchInput.isDown('attack') ||
        TouchInput.isDown('jump') ||
        keyDown
    if (down && !held) held = true
    if (!down && held) {
      held = false
      land()
    }
    if (held) {
      const flow = SEG_FLOW[Math.min(2, round - 1)] ?? 1
      fill += (dt / 1250) * flow
      if (fill > 1.02) spilled = true
      if (fill > 1.3) {
        held = false
        land()
      }
    }
    draw()
    if (scene.time.now - runStarted > 45000) finish()
  }
  let keyDown = false
  const onDown = (e: KeyboardEvent) => {
    if (pause.frozen()) return
    if (['Space', 'KeyF', 'KeyJ', 'KeyK'].includes(e.code)) keyDown = true
  }
  const onUp = (e: KeyboardEvent) => {
    if (['Space', 'KeyF', 'KeyJ', 'KeyK'].includes(e.code)) keyDown = false
  }
  scene.input.keyboard?.on('keydown', onDown)
  scene.input.keyboard?.on('keyup', onUp)
  scene.events.on('update', tick)

  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    pause.destroy()
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onDown)
    scene.input.keyboard?.off('keyup', onUp)
    ui.root.destroy(true)
    resolve(res)
  }
  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
    onRestart: () => {
      finished = false
      gone = false
      round = 1
      fill = 0
      spilled = false
      held = false
      keyDown = false
      settle = 0
      res.good = 0
      runStarted = scene.time.now
      ui.title.setText(opts?.title ?? '夾餅叔叔：倒啱啱滿')
      draw()
    },
    onHowto: () =>
      showPauseHowto(scene, '倒漿', [
        '撳住＝倒漿　放手＝停',
        '倒到綠線就放手',
        '瀉咗或者唔夠滿都唔計',
      ]),
  })
  const finish = () => {
    finished = true
    ui.title.setText(res.good >= rounds ? '全部啱啱好！' : res.good > 0 ? `整好 ${res.good} 底` : '下次再試過')
    SFX.sparkle()
    Object.assign(res, finishRound(res, 'timing', 'pour'))
    scene.time.delayedCall(800, destroy)
  }
  draw()
  return { done, destroy }
}

// ── 指針條：啱嗰刻撳 ────────────────────────────────────────────────────

/**
 * A pointer sweeps a red-green-red bar; press inside the green (第 3 關・蛋撻出爐,
 * later 第 5 關・落刀). The green band shrinks each round.
 */
export function timingGame(scene: Phaser.Scene, title: string, verb: string, rounds = 36): Mini<RoundResult> {
  const ui = frame(scene, title)
  const touch = isTouchDevice()
  ui.hint.setText(touch ? `指針入到綠色就撳畫面${verb}` : `指針入到綠色就撳 攻擊鍵${verb}`)
  const cx = GAME_W / 2
  const cy = GAME_H / 2 + 10
  const BW = 320
  // mini-art-2: stove + wok under the timing bar (indicator unchanged).
  const fireBg = addMgBgCover(scene, MINI2_ART.fireBg.key, MINI2_ART.fireBg.url, -1)
  const fireDim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.25).setOrigin(0)
  const stove = scene.textures.exists(MINI2_ART.fireStove.key)
    ? scene.add.image(cx, cy + 78, MINI2_ART.fireStove.key).setDisplaySize(200, 100).setOrigin(0.5, 1)
    : null
  const wok = scene.textures.exists(MINI2_ART.fireWok.key)
    ? scene.add.image(cx, cy + 18, MINI2_ART.fireWok.key).setDisplaySize(110, 104).setOrigin(0.5, 0.55)
    : null
  const g = scene.add.graphics()
  const label = scene.add.text(cx, cy - 58, '', { fontFamily: FONT_UI, fontSize: '13px', color: '#ffe08a' }).setOrigin(0.5)
  ui.root.add([fireBg, fireDim, ...(stove ? [stove] : []), ...(wok ? [wok] : []), g, label])
  attachTextPill(scene, label, ui.root)

  let round = 1
  let pos = 0
  let dir = 1
  let settle = 0
  let band = 0.26
  let centre = 0.5
  const res: RoundResult = { good: 0, total: rounds }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  const started = scene.time.now
  let finished = false

  const newRound = () => {
    band = Math.max(0.1, 0.26 - (round - 1) * 0.04)
    centre = Phaser.Math.FloatBetween(0.3, 0.7)
    pos = 0
    dir = 1
  }
  const draw = () => {
    g.clear()
    const x0 = cx - BW / 2
    g.fillStyle(0x1a1210, 1).fillRect(x0 - 4, cy - 18, BW + 8, 36)
    g.fillStyle(0x8a2a22, 1).fillRect(x0, cy - 14, BW, 28)
    g.fillStyle(0x3a8a40, 1).fillRect(x0 + (centre - band / 2) * BW, cy - 14, band * BW, 28)
    const px = x0 + pos * BW
    g.fillStyle(0xfff6e0, 1).fillRect(px - 2, cy - 22, 4, 44)
    g.fillStyle(0x1a1210, 1).fillRect(px - 3, cy - 23, 1, 46).fillRect(px + 2, cy - 23, 1, 46)
    label.setText(`第 ${round} ／ ${rounds} 次`)
    ui.bar.width = (216 * (round - 1)) / rounds
  }
  const press = () => {
    if (finished || settle > 0 || pause.frozen()) return
    const hit = Math.abs(pos - centre) <= band / 2
    if (hit) {
      res.good++
      SFX.coin()
      buzz(HAPTIC.power)
      floatText(scene, cx, cy - 40, '啱！', '#ffd040', { size: 16, dur: 700 })
    } else {
      SFX.blip(220)
      buzz(40)
      floatText(scene, cx, cy - 40, '走咗雞', '#ff8a6a', { size: 14, dur: 700 })
    }
    settle = 520
  }
  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    if (settle > 0) {
      settle -= dt
      if (settle <= 0) {
        round++
        if (round > rounds) return finish()
        newRound()
      }
      draw()
      return
    }
    const elapsed = scene.time.now - started
    // fix-play-8 §1b: phase-scale needle speed (+≤25% per tier from base).
    const speed = mgScale(0.55 + Math.min(round, 12) * 0.08, elapsed)
    pos += dir * speed * (dt / 1000)
    if (pos > 1) {
      pos = 1
      dir = -1
    }
    if (pos < 0) {
      pos = 0
      dir = 1
    }
    if (anyPress()) press()
    draw()
    if (elapsed > MG_TARGET_MS + 15_000) finish()
  }
  const onKey = (e: KeyboardEvent) => {
    if (pause.frozen()) return
    if (['Space', 'KeyF', 'KeyJ', 'KeyK', 'ArrowUp'].includes(e.code)) press()
  }
  const onTap = () => {
    if (pause.frozen()) return
    press()
  }
  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  scene.events.on('update', tick)

  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    try { pause.destroy() } catch { /* */ }
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }
  const finish = () => {
    finished = true
    ui.bar.width = 216
    ui.title.setText(res.good >= rounds ? '次次都啱！' : res.good > 0 ? `啱咗 ${res.good} 次` : '下次再試過')
    SFX.sparkle()
    Object.assign(res, finishRound(res, 'timing', 'lantern'))
    scene.time.delayedCall(800, destroy)
  }
  newRound()
  draw()
  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
    onRestart: () => {
      finished = false
      gone = false
      round = 1
      settle = 0
      res.good = 0
      ui.title.setText(title)
      newRound()
      draw()
    },
    onHowto: () =>
      showPauseHowto(scene, title, [
        `指針入到綠色就撳${verb}`,
        '綠色帶會愈嚟愈窄',
        '手機撳畫面／電腦撳攻擊鍵',
      ]),
  })

  return { done, destroy }
}

// ── 傾斜電話：揈個波入窿 ────────────────────────────────────────────────

type TiltPt = { x: number; y: number }

/**
 * Tray layout for one round of tiltGame (ball starts at 0,0). The hole is far enough away to leave
 * room for a pit on the way, and the first pit is deliberately parked on the straight start→hole
 * line (a few px off-centre, still inside the ball+pit contact distance) so rolling straight in
 * drops the ball: the player has to curve round it. Extra pits (later rounds) are random.
 */
export function tiltLayout(round: number, halfW: number, halfH: number, rand: (a: number, b: number) => number = Phaser.Math.FloatBetween): { hole: TiltPt; pits: TiltPt[] } {
  const START_CLEAR = 32
  const HOLE_CLEAR = 38
  const rnd = (): TiltPt => ({ x: rand(-halfW + 24, halfW - 24), y: rand(-halfH + 18, halfH - 18) })
  const farEnough = (p: TiltPt, pts: TiltPt[], min: number) => pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= min)
  let hole = rnd()
  for (let i = 0; i < 400 && Math.hypot(hole.x, hole.y) < START_CLEAR + HOLE_CLEAR + 6; i++) hole = rnd()
  const len = Math.hypot(hole.x, hole.y)
  const pits: TiltPt[] = []
  if (len >= START_CLEAR + HOLE_CLEAR) {
    const t = rand(START_CLEAR / len, 1 - HOLE_CLEAR / len)
    const nx = -hole.y / len
    const ny = hole.x / len
    const off = rand(-6, 6)
    pits.push({ x: hole.x * t + nx * off, y: hole.y * t + ny * off })
  }
  const n = Math.min(3, 1 + Math.floor((round - 1) / 1.5))
  for (let i = pits.length; i < n; i++) {
    let p = rnd()
    let tries = 0
    while ((Math.hypot(p.x, p.y) < 36 || Math.hypot(p.x - hole.x, p.y - hole.y) < 44 || !farEnough(p, pits, 40)) && tries < 300) {
      p = rnd()
      tries++
    }
    pits.push(p)
  }
  return { hole, pits }
}

/**
 * Tilt the phone (or hold a direction) to roll a ball across a tray into the glowing hole —
 * avoid the dark pits, which drop the ball and cost the round (第 4 關・開椰青嘅泰國人).
 * fix-play-8 §4: round 2+ wood blocks; round 3 trap holes = fail this attempt.
 */
export function tiltGame(scene: Phaser.Scene, rounds = 3): Mini<RoundResult> {
  const ui = frame(scene, '傾斜個電話，揈個波入窿！')
  const touch = isTouchDevice()
  ui.hint.setText(touch ? '揈郁電話（或者撳住畫面方向）' : '方向鍵／WASD 郁個波，避開黑窿')
  void startMotion()
  const cx = GAME_W / 2
  const cy = GAME_H / 2 + 14
  const HALF_W = 108
  const HALF_H = 64
  const BALL_R = 8
  const HOLE_R = 16
  const PIT_R = 15
  const MIN_SEP = 4 * BALL_R // ≥ 2 ball diameters between start / goal / traps
  const BLOCK_W = 36
  const BLOCK_H = 18

  // tilt-block preloaded in BootScene (artWire8) — never mid-game load.start.

  const tiltBg = addMgBgCover(scene, MINI2_ART.tiltBg.key, MINI2_ART.tiltBg.url, -1)
  const tiltDim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.25).setOrigin(0)
  const g = scene.add.graphics()
  const dyn = scene.add.graphics()
  const label = scene.add.text(cx, cy - 92, '', { fontFamily: FONT_UI, fontSize: '13px', color: '#ffe08a' }).setOrigin(0.5)
  ui.root.add([tiltBg, tiltDim, g, label])
  attachTextPill(scene, label, ui.root)

  type Pt = { x: number; y: number }
  type Block = { x: number; y: number; w: number; h: number }
  let round = 1
  let bx = 0
  let by = 0
  let vx = 0
  let vy = 0
  let hole: Pt = { x: 0, y: 0 }
  let pits: Pt[] = []
  let blocks: Block[] = []
  let traps: Pt[] = []
  let settle = 0
  let dropped = false
  const WRONG_HOLES = [2, 4, 6] as const
  let roundMs = 40000 // fix-play-8: ~120s across 3 rounds
  let roundStart = scene.time.now
  const res: RoundResult = { good: 0, total: rounds }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  const started = scene.time.now
  let finished = false
  let boardSkewX = 0
  let boardSkewY = 0

  const farEnough = (p: Pt, pts: Pt[], min: number) => pts.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= min)

  const pathClear = (blks: Block[], goal: Pt): boolean => {
    const cell = 10
    const cols = Math.ceil((HALF_W * 2) / cell)
    const rows = Math.ceil((HALF_H * 2) / cell)
    const blocked = (x: number, y: number) =>
      blks.some(
        (b) => Math.abs(x - b.x) < b.w / 2 + BALL_R - 1 && Math.abs(y - b.y) < b.h / 2 + BALL_R - 1,
      )
    const key = (c: number, r: number) => r * cols + c
    const toCell = (x: number, y: number) => ({
      c: Phaser.Math.Clamp(Math.floor((x + HALF_W) / cell), 0, cols - 1),
      r: Phaser.Math.Clamp(Math.floor((y + HALF_H) / cell), 0, rows - 1),
    })
    const start = toCell(0, 0)
    const goalC = toCell(goal.x, goal.y)
    const seen = new Uint8Array(cols * rows)
    const q: number[] = [key(start.c, start.r)]
    seen[q[0]!] = 1
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    while (q.length) {
      const cur = q.shift()!
      const c = cur % cols
      const r = (cur / cols) | 0
      if (c === goalC.c && r === goalC.r) return true
      const wx = -HALF_W + c * cell + cell / 2
      const wy = -HALF_H + r * cell + cell / 2
      if (blocked(wx, wy) && !(c === start.c && r === start.r)) continue
      for (const [dc, dr] of dirs) {
        const nc = c + dc!
        const nr = r + dr!
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue
        const nk = key(nc, nr)
        if (seen[nk]) continue
        const nx = -HALF_W + nc * cell + cell / 2
        const ny = -HALF_H + nr * cell + cell / 2
        if (blocked(nx, ny) && !(nc === goalC.c && nr === goalC.r)) continue
        seen[nk] = 1
        q.push(nk)
      }
    }
    return false
  }

  const placeBlocks = (n: number, goal: Pt, avoid: Pt[]): Block[] => {
    const out: Block[] = []
    for (let i = 0; i < n; i++) {
      let placed: Block | null = null
      let fallback: Block | null = null
      for (let tries = 0; tries < 120; tries++) {
        const cand: Block = {
          x: Phaser.Math.FloatBetween(-HALF_W + 28, HALF_W - 28),
          y: Phaser.Math.FloatBetween(-HALF_H + 20, HALF_H - 20),
          w: BLOCK_W,
          h: BLOCK_H,
        }
        if (Math.hypot(cand.x, cand.y) < 40) continue
        if (Math.hypot(cand.x - goal.x, cand.y - goal.y) < 40) continue
        if (avoid.some((p) => Math.hypot(cand.x - p.x, cand.y - p.y) < 36)) continue
        if (out.some((b) => Math.hypot(cand.x - b.x, cand.y - b.y) < 40)) continue
        if (!fallback) fallback = cand
        const trial = [...out, cand]
        if (!pathClear(trial, goal)) continue
        placed = cand
        break
      }
      // fix-play-8b: never leave round 2+ empty — prefer path-clear, else any clear of start/goal/pits.
      out.push(placed ?? fallback ?? {
        x: (i % 2 === 0 ? -1 : 1) * (48 + i * 12),
        y: (i % 2 === 0 ? 1 : -1) * 28,
        w: BLOCK_W,
        h: BLOCK_H,
      })
    }
    return out
  }

  const placeTraps = (n: number, goal: Pt, avoid: Pt[]): Pt[] => {
    const out: Pt[] = []
    const anchors: Pt[] = [{ x: 0, y: 0 }, goal, ...avoid]
    for (let i = 0; i < n; i++) {
      let p: Pt = { x: 0, y: 0 }
      for (let tries = 0; tries < 200; tries++) {
        p = {
          x: Phaser.Math.FloatBetween(-HALF_W + 24, HALF_W - 24),
          y: Phaser.Math.FloatBetween(-HALF_H + 18, HALF_H - 18),
        }
        if (farEnough(p, [...anchors, ...out], MIN_SEP)) break
      }
      out.push(p)
    }
    return out
  }

  const newRound = () => {
    roundMs = 40000
    bx = 0
    by = 0
    vx = 0
    vy = 0
    dropped = false
    // Round 1: unchanged pit layout.
    const wantPits = WRONG_HOLES[Math.min(2, round - 1)] ?? 4
    const layout = tiltLayout(round, HALF_W, HALF_H)
    hole = layout.hole
    pits = layout.pits.slice()
    while (pits.length < wantPits) {
      const extra = tiltLayout(round + pits.length, HALF_W, HALF_H).pits[0]
      if (extra && pits.every((p) => Math.hypot(p.x - extra.x, p.y - extra.y) > 36)) pits.push(extra)
      else break
    }
    if (pits.length > wantPits) pits.length = wantPits

    blocks = []
    traps = []
    if (round >= 2) {
      const nBlocks = Phaser.Math.Between(2, 3)
      blocks = placeBlocks(nBlocks, hole, pits)
    }
    if (round >= 3) {
      traps = placeTraps(2, hole, pits)
    }
    roundStart = scene.time.now
    void showSegmentBanner(scene, Math.min(3, round) as 1 | 2 | 3)
  }

  const keys = { up: false, down: false, left: false, right: false }
  const KEYMAP: Record<string, keyof typeof keys> = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (pause.frozen()) return
    const k = KEYMAP[e.code]
    if (k) keys[k] = true
  }
  const onKeyUp = (e: KeyboardEvent) => {
    const k = KEYMAP[e.code]
    if (k) keys[k] = false
  }
  scene.input.keyboard?.on('keydown', onKeyDown)
  scene.input.keyboard?.on('keyup', onKeyUp)

  // mini-art-2 tilt board (fallback aw5 / procedural).
  const boardKey = scene.textures.exists(MINI2_ART.tiltBoard.key)
    ? MINI2_ART.tiltBoard.key
    : scene.textures.exists('aw5-tilt-board')
      ? 'aw5-tilt-board'
      : null
  const boardArt = boardKey
    ? scene.add
        .image(cx, cy, boardKey)
        .setDisplaySize(HALF_W * 2 + 24, HALF_H * 2 + 24)
        .setDepth(ui.root.depth)
    : null
  if (boardArt) ui.root.add(boardArt)
  // fix-play-8b: dyn (fallback blocks / pits / traps) must sit ABOVE boardArt, not under it.
  ui.root.add(dyn)
  const goalArt = scene.textures.exists(MINI2_ART.tiltGoal.key)
    ? scene.add.image(cx, cy, MINI2_ART.tiltGoal.key).setDisplaySize(HOLE_R * 2.2, HOLE_R * 2.2).setVisible(false)
    : null
  if (goalArt) ui.root.add(goalArt)
  const trapArts: Phaser.GameObjects.Image[] = []
  if (scene.textures.exists(MINI2_ART.tiltGoal.key)) {
    for (let i = 0; i < 2; i++) {
      const img = scene.add
        .image(cx, cy, MINI2_ART.tiltGoal.key)
        .setDisplaySize(HOLE_R * 2.2, HOLE_R * 2.2)
        .setTint(0x401010)
        .setVisible(false)
      ui.root.add(img)
      trapArts.push(img)
    }
  }
  const resolveBlockTex = () =>
    scene.textures.exists('tilt-block')
      ? 'tilt-block'
      : scene.textures.exists('m2-tilt-block')
        ? 'm2-tilt-block'
        : null
  const blockArts: Phaser.GameObjects.Image[] = []

  const draw = () => {
    g.clear()
    if (!boardArt) {
      g.fillStyle(0x1a1210, 1).fillRoundedRect(cx - HALF_W - 10, cy - HALF_H - 10, HALF_W * 2 + 20, HALF_H * 2 + 20, 10)
      g.fillStyle(0x3a2a1a, 1).fillRoundedRect(cx - HALF_W, cy - HALF_H, HALF_W * 2, HALF_H * 2, 6)
      g.fillStyle(0x4a3a24, 0.5)
      for (let i = -HALF_W; i < HALF_W; i += 16) g.fillRect(cx + i, cy - HALF_H, 1, HALF_H * 2)
    }
    label.setText(`第 ${round} ／ ${rounds} 次`)
    ui.bar.width = (216 * (round - 1)) / rounds
  }
  const ballKey = scene.textures.exists(MINI2_ART.tiltBall.key)
    ? MINI2_ART.tiltBall.key
    : scene.textures.exists('aw5-tilt-ball')
      ? 'aw5-tilt-ball'
      : null
  const ballArt = ballKey
    ? scene.add.image(cx, cy, ballKey).setDisplaySize(BALL_R * 2.4, BALL_R * 2.4).setVisible(false)
    : null
  if (ballArt) ui.root.add(ballArt)

  const resolveBlockHit = (b: Block) => {
    const hw = b.w / 2 + BALL_R
    const hh = b.h / 2 + BALL_R
    const dx = bx - b.x
    const dy = by - b.y
    if (Math.abs(dx) >= hw || Math.abs(dy) >= hh) return
    const ox = hw - Math.abs(dx)
    const oy = hh - Math.abs(dy)
    if (ox < oy) {
      bx = b.x + Math.sign(dx || 1) * hw
      vx *= -0.45
      if (Math.abs(vx) < 12) vx = 0
    } else {
      by = b.y + Math.sign(dy || 1) * hh
      vy *= -0.45
      if (Math.abs(vy) < 12) vy = 0
    }
  }

  const drawDyn = () => {
    dyn.clear()
    for (const img of blockArts) img.setVisible(false)
    for (const img of trapArts) img.setVisible(false)
    if (boardArt) {
      boardArt.setPosition(cx + boardSkewX * 5, cy + boardSkewY * 4)
      boardArt.setDisplaySize(
        (HALF_W * 2 + 24) * (1 + boardSkewY * 0.04),
        (HALF_H * 2 + 24) * (1 - Math.abs(boardSkewX) * 0.03),
      )
      boardArt.setAngle(boardSkewX * 4)
    }
    // Wood blocks (round 2+). Resolve tex each frame in case Boot finished late.
    const blockTex = resolveBlockTex()
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]!
      const px = cx + b.x
      const py = cy + b.y
      if (blockTex) {
        while (blockArts.length <= i) {
          const img = scene.add.image(0, 0, blockTex).setVisible(false)
          ui.root.add(img)
          blockArts.push(img)
        }
        blockArts[i]!.setTexture(blockTex).setPosition(px, py).setDisplaySize(b.w, b.h).setVisible(true)
      } else {
        dyn.fillStyle(0x9a6a3a, 1).fillRoundedRect(px - b.w / 2, py - b.h / 2, b.w, b.h, 4)
        dyn.lineStyle(1, 0x6a4020, 0.9).strokeRoundedRect(px - b.w / 2, py - b.h / 2, b.w, b.h, 4)
      }
    }
    // Pits: dark holes + inner shadow (positions unchanged).
    for (const p of pits) {
      const px = cx + p.x
      const py = cy + p.y
      dyn.fillStyle(0x050308, 1).fillCircle(px, py, PIT_R)
      dyn.fillStyle(0x1a1018, 0.85).fillCircle(px - 2, py - 2, PIT_R * 0.72)
      dyn.lineStyle(2, 0x2a1a10, 1).strokeCircle(px, py, PIT_R)
    }
    // Trap holes (round 3): tinted goal art; falling in = fail this attempt.
    for (let i = 0; i < traps.length; i++) {
      const t = traps[i]!
      if (trapArts[i]) {
        trapArts[i]!.setVisible(true).setPosition(cx + t.x, cy + t.y).setDisplaySize(HOLE_R * 2.2, HOLE_R * 2.2)
      } else {
        dyn.fillStyle(0x401010, 1).fillCircle(cx + t.x, cy + t.y, HOLE_R)
        dyn.lineStyle(2, 0x6a2020, 0.9).strokeCircle(cx + t.x, cy + t.y, HOLE_R)
      }
    }
    const pulse = 1 + Math.sin(scene.time.now / 160) * 0.12
    if (goalArt) {
      goalArt.setVisible(true).setPosition(cx + hole.x, cy + hole.y).setDisplaySize(HOLE_R * 2.2 * pulse, HOLE_R * 2.2 * pulse)
    } else {
      dyn.lineStyle(3, 0x6adf6a, 0.9).strokeCircle(cx + hole.x, cy + hole.y, HOLE_R * pulse)
      dyn.fillStyle(0x1a4a1a, 1).fillCircle(cx + hole.x, cy + hole.y, HOLE_R * 0.7)
    }
    if (!dropped) {
      if (ballArt) {
        ballArt.setVisible(true).setPosition(cx + bx, cy + by)
      } else {
        dyn.fillStyle(0x2a1408, 0.4).fillCircle(cx + bx + 2, cy + by + 3, BALL_R)
        dyn.fillStyle(0xffb04a, 1).fillCircle(cx + bx, cy + by, BALL_R)
        dyn.fillStyle(0xfff0c0, 0.8).fillCircle(cx + bx - 2, cy + by - 2, BALL_R * 0.4)
      }
    } else if (ballArt) ballArt.setVisible(false)
    const left = Math.max(0, roundMs - (scene.time.now - roundStart))
    dyn.lineStyle(3, left < 1800 ? 0xff8a6a : 0xffe08a, 0.8)
    dyn.beginPath()
    dyn.arc(cx, cy - HALF_H - 22, 10, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * left) / roundMs, false)
    dyn.strokePath()
  }

  const land = (ok: boolean) => {
    if (ok) {
      res.good++
      SFX.coin()
      buzz(HAPTIC.power)
      floatText(scene, cx + hole.x, cy + hole.y - 24, '入咗！', '#ffd040', { size: 15, dur: 700 })
    } else {
      SFX.potShatter()
      buzz(40)
      dropped = true
      floatText(scene, cx + bx, cy + by - 20, dropped ? '跌咗落窿！' : '走雞', '#ff8a6a', { size: 13, dur: 700 })
    }
    settle = 650
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    if (settle > 0) {
      settle -= dt
      drawDyn()
      if (settle <= 0) {
        round++
        if (round > rounds) return finish()
        newRound()
        draw()
      }
      return
    }
    const dtS = Math.min(0.05, dt / 1000)
    const padX = (TouchInput.isDown('right') ? 1 : 0) - (TouchInput.isDown('left') ? 1 : 0)
    const padY = (TouchInput.isDown('down') ? 1 : 0) - (TouchInput.isDown('up') ? 1 : 0)
    // §4e: 20° = max tilt (DeviceOrientation); fallback arrows when no permission.
    let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + padX + Phaser.Math.Clamp(tilt() / 20, -1, 1)
    let iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + padY + Phaser.Math.Clamp(tiltY() / 20, -1, 1)
    ix = Phaser.Math.Clamp(ix, -1, 1)
    iy = Phaser.Math.Clamp(iy, -1, 1)
    boardSkewX = boardSkewX * 0.85 + ix * 0.15
    boardSkewY = boardSkewY * 0.85 + iy * 0.15
    vx += ix * 380 * dtS
    vy += iy * 380 * dtS
    const damp = Math.max(0, 1 - 3.0 * dtS)
    vx *= damp
    vy *= damp
    const sp = Math.hypot(vx, vy)
    const MAXV = 170
    if (sp > MAXV) {
      vx = (vx / sp) * MAXV
      vy = (vy / sp) * MAXV
    }
    bx += vx * dtS
    by += vy * dtS
    if (bx < -HALF_W + BALL_R) {
      bx = -HALF_W + BALL_R
      vx *= -0.4
    }
    if (bx > HALF_W - BALL_R) {
      bx = HALF_W - BALL_R
      vx *= -0.4
    }
    if (by < -HALF_H + BALL_R) {
      by = -HALF_H + BALL_R
      vy *= -0.4
    }
    if (by > HALF_H - BALL_R) {
      by = HALF_H - BALL_R
      vy *= -0.4
    }
    for (const b of blocks) resolveBlockHit(b)
    if (Math.abs(ix) > 0.15 && scene.time.now % 5 < 1) buzz(6)
    for (const t of traps) {
      // Alan: trap hole = fail this attempt → advance / settle.
      if (Math.hypot(bx - t.x, by - t.y) < HOLE_R - BALL_R * 0.5) {
        SFX.potShatter()
        buzz(40)
        floatText(scene, cx + bx, cy + by - 20, '陷阱！失敗', '#ff8a6a', { size: 13, dur: 700 })
        dropped = true
        settle = 650
        drawDyn()
        return
      }
    }
    for (const p of pits) {
      if (Math.hypot(bx - p.x, by - p.y) < PIT_R - 2) return land(false)
    }
    if (Math.hypot(bx - hole.x, by - hole.y) < HOLE_R - BALL_R * 0.5) return land(true)
    drawDyn()
    if (scene.time.now - roundStart > roundMs) land(false)
    // Allow ~40s × 3 rounds (+ settle slack).
    if (scene.time.now - started > 140000) finish()
  }
  scene.events.on('update', tick)

  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    pause.destroy()
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKeyDown)
    scene.input.keyboard?.off('keyup', onKeyUp)
    scene.registry.remove('__tilt')
    ui.root.destroy(true)
    resolve(res)
  }
  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
    onRestart: () => {
      round = 1
      res.good = 0
      finished = false
      settle = 0
      newRound()
      draw()
      drawDyn()
    },
    onHowto: () =>
      showPauseHowto(scene, '斜板滾波', [
        '斜部機／方向鍵滾鐵珠入真窿',
        '第2次起有木積木會彈開珠',
        '第3次有陷阱窿 — 跌落就呢次失敗',
      ]),
  })
  const finish = () => {
    finished = true
    ui.bar.width = 216
    ui.title.setText(res.good >= rounds ? '次次都入咗窿！' : res.good > 0 ? `入咗 ${res.good} 次窿` : '下次再試過')
    SFX.sparkle()
    Object.assign(res, finishRound(res, 'balance', 'tilt'))
    scene.time.delayedCall(800, destroy)
  }
  newRound()
  draw()
  drawDyn()
  // QA / pause helpers: advance rounds without re-opening the scene.
  scene.registry.set('__tilt', {
    getRound: () => round,
    get blocks() {
      return blocks
    },
    get pits() {
      return pits
    },
    gotoRound: (n: number) => {
      if (finished) return
      round = Phaser.Math.Clamp(Math.floor(n), 1, rounds)
      settle = 0
      dropped = false
      newRound()
      draw()
      drawDyn()
    },
  })
  return { done, destroy }
}

// ── 舉旗大賽（第 1 關・咖啡媽媽）flag-redo ───────────────────────────────

export type FlagCmd = 'raise-red' | 'lower-red' | 'raise-blue' | 'lower-blue' | 'trap-red' | 'trap-blue'

const FLAG_LABEL: Record<FlagCmd, string> = {
  'raise-red': '紅旗舉起',
  'lower-red': '紅旗放低',
  'raise-blue': '藍旗舉起',
  'lower-blue': '藍旗放低',
  'trap-red': '紅旗唔好郁',
  'trap-blue': '藍旗唔好郁',
}

/** Reaction window for round `r` (1-based); fix-play-7: +1000ms → 2200 / 1900 / 1700. */
export function flagWindowMs(round: number): number {
  const seg = Math.min(3, Math.ceil(Math.max(1, round) / 4))
  return [2200, 1900, 1700][seg - 1] ?? 1700
}

/** Inter-round prep; fix-play-7: +2000ms. */
const FLAG_GAP_MS = [2500, 2420, 2360] as const
/** fix-play-7: pre-match countdown digit hold. */
const FLAG_COUNTDOWN_MS = 700

type FlagPlayer = {
  red: boolean
  blue: boolean
  red0: boolean
  blue0: boolean
  pressed: boolean
  score: number
  tag: string
  jersey: number
  skin: number
}

/**
 * flag-redo: 圖解→裁判遠／玩家近、紅左手藍右手、明確舉／放、2P 分分、叮啱錯反饋。
 */
export function flagRace(scene: Phaser.Scene, rounds = 40): Mini<RoundResult> & {  // fix-play-8: was 12
  debug: () => {
    round: number
    score: number
    cmd: FlagCmd | null
    red: boolean
    blue: boolean
    trap: boolean
    windowMs: number
    phase: string
    pressed: boolean
  }
  forceCmd: (cmd: FlagCmd) => void
  setFlags: (red: boolean, blue: boolean) => void
  qaPress: (which: 'red' | 'blue') => void
  endWindow: () => void
  /** Test hook: dismiss howto gate. */
  kickHowto: () => void
} {
  const twoP = scene.registry.get('playMode') === '2p'
  const touch = isPhonePlay() || isTouchDevice() || !!scene.registry.get('qaForceTouch')
  const cx = GAME_W / 2
  /** Shared 1P／2P copy — howto gate + in-play hint must match. */
  const controlsHint = touch
    ? twoP
      ? '手機：1P 左下紅▲▼／藍▲▼　｜　2P 右下紅▲▼／藍▲▼'
      : '手機：左下紅色 ▲▼　右下藍色 ▲▼'
    : twoP
      ? '1P：紅 W／S、藍 I／K　｜　2P：紅 ↑／↓、藍 O／L\n手掣：十字上下＝紅旗；Y／A＝藍旗舉／放'
      : '紅旗 W／↑ 舉起、S／↓ 放低；藍旗 I 舉起、K 放低\n手掣：十字上下＝紅旗；Y／A＝藍旗舉／放'
  const ui = frame(scene, '咖啡媽媽：舉旗大賽！', 0.78)
  // Title/hint move out of the playfield — we own the top band.
  ui.title.setVisible(false)
  ui.hint.setText(controlsHint)
  ui.hint.setPosition(cx, GAME_H - 18)
  ui.hint.setFontSize(touch || twoP ? '11px' : '12px')

  const g = scene.add.graphics()
  const bubble = scene.add.graphics()
  // art-wire-4: Manus forest stage + sheet characters (fallback keeps procedural g).
  const flagBg = addMgBg(scene, FLAG_ART.bg.key, FLAG_ART.bg.url, 0)
  // Dim overlay (frame first child) — keep light so stage art reads.
  const flagDim = ui.root.list[0] as Phaser.GameObjects.Rectangle | undefined
  if (flagDim && 'setFillStyle' in flagDim) flagDim.setFillStyle(0x0c0806, 0.28)
  ui.root.addAt(flagBg, 1)
  // Layout (no overlap): 口令頂 → 時間條 → 段數左上／分數右上 → 裁判中上 → 玩家下 → 標籤腳下
  const CMD_Y = 28
  const TIMER_Y = 52
  const segTxt = scene.add
    .text(36, 14, '第 1 段', {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#ffe08a',
      stroke: '#1a0e06',
      strokeThickness: 4,
    })
    .setOrigin(0, 0.5)
  const scoreTxt = scene.add
    .text(GAME_W - 36, 14, '', {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#ffe08a',
      stroke: '#1a0e06',
      strokeThickness: 4,
    })
    .setOrigin(1, 0.5)
  const cmdTxt = scene.add
    .text(cx, CMD_Y, '', {
      fontFamily: FONT_UI,
      fontSize: '20px',
      color: '#fff6e0',
      stroke: '#2a1408',
      strokeThickness: 5,
      align: 'center',
    })
    .setOrigin(0.5)
  const timerBg = scene.add.rectangle(cx, TIMER_Y, 220, 12, 0x2a1a10).setStrokeStyle(2, 0xc8902a)
  const timerBar = scene.add.rectangle(cx - 108, TIMER_Y, 216, 8, 0xffc040).setOrigin(0, 0.5)
  ui.root.add([g, bubble, cmdTxt, segTxt, scoreTxt, timerBg, timerBar])
  // Hide default frame bar — we use the command timer under the bubble.
  ui.bar.setVisible(false)
  // flag-redo fix: only red/blue pads — hide ←→蹲／攻跳換絕 while flag owns the screen.
  setPhoneCombatPadsVisible(scene, false)

  const mkPlayer = (tag: string, jersey: number, skin: number): FlagPlayer => ({
    red: false,
    blue: false,
    red0: false,
    blue0: false,
    pressed: false,
    score: 0,
    tag,
    jersey,
    skin,
  })
  const p1 = mkPlayer(twoP ? '1P' : '你', 0x3a78c8, 0xffe0b8)
  const p2 = twoP ? mkPlayer('2P', 0xe07098, 0xffe0b8) : null
  const players = p2 ? [p1, p2] : [p1]

  let round = 1
  let cmd: FlagCmd | null = null
  let forced: FlagCmd | null = null
  let windowMs = flagWindowMs(1)
  let windowStart = 0
  let settle = 0
  let gapWait = 0
  let phase: 'howto' | 'countdown' | 'play' | 'settle' | 'gap' | 'end' = 'howto'
  let refRed = false
  let refBlue = false
  const res: RoundResult = { good: 0, total: rounds }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let howtoGone = false
  let kickHowtoFn: (() => void) | null = null
  // fix-play-9 D: command stats for balance / 「要郁」 ratio.
  let lastCmd: FlagCmd | null = null
  let lastCmdStreak = 0
  let redAsks = 0
  let blueAsks = 0
  let moveAsks = 0
  let stayAsks = 0
  let refDemoUntil = 0

  // art-wire-4 sizes: fit under timer (y≈52); pads at bottom must not cover feet.
  const PLAYER_Y = 268
  const REF_Y = 148
  // fix-play-7: mama / lunbo ×1.25; keep clear of pads (bottom) and cmd text (top).
  const PLAYER_H = Math.round((twoP ? 118 : 132) * 1.25)
  const REF_H = Math.round(96 * 1.25)
  const p1Mood: { v: 'none' | 'ok' | 'bad' } = { v: 'none' }
  const p2Mood: { v: 'none' | 'ok' | 'bad' } = { v: 'none' }
  // fix-play-9 D: prefer Boot-preloaded referee sheet + hero anims + flag-red/blue.
  const useRef3 =
    scene.textures.exists('flag-referee-3f') &&
    !!(scene.textures.get('flag-referee-3f').frameTotal > 1)
  // Referee sheet frames are 187×160 — keep aspect when sizing to REF_H.
  const mamaSpr = useRef3
    ? scene.add
        .sprite(cx, REF_Y, 'flag-referee-3f', 0)
        .setDisplaySize(Math.round(REF_H * (187 / 160)), REF_H)
    : addMgSheetSprite(
        scene,
        FLAG_ART.mama.key,
        FLAG_ART.mama.url,
        FLAG_ART.mama.fw,
        FLAG_ART.mama.fh,
        cx,
        REF_Y,
        REF_H,
        0,
      )
  // Player sheets (game hero sheets when Manus art present).
  const p1Spr = addMgSheetSprite(
    scene,
    FLAG_ART.lunbo.key,
    FLAG_ART.lunbo.url,
    FLAG_ART.lunbo.fw,
    FLAG_ART.lunbo.fh,
    twoP ? cx - 110 : cx,
    PLAYER_Y,
    PLAYER_H,
    0,
  )
  const p2Spr = twoP
    ? addMgSheetSprite(
        scene,
        FLAG_ART.kibobo.key,
        FLAG_ART.kibobo.url,
        FLAG_ART.kibobo.fw,
        FLAG_ART.kibobo.fh,
        cx + 110,
        PLAYER_Y,
        PLAYER_H,
        0,
      )
    : null
  if (!useRef3) mamaSpr.setFlipX(true)
  p1Spr.setFlipX(true)
  if (p2Spr) p2Spr.setFlipX(true)
  // Native art ≈83–90×120; display scaled to hand size.
  const flagRedImg = scene.textures.exists('flag-red')
    ? scene.add.image(0, 0, 'flag-red').setDisplaySize(28, 40).setOrigin(0.15, 1)
    : null
  const flagBlueImg = scene.textures.exists('flag-blue')
    ? scene.add.image(0, 0, 'flag-blue').setDisplaySize(30, 40).setOrigin(0.85, 1)
    : null
  const flagRed2 = twoP && scene.textures.exists('flag-red')
    ? scene.add.image(0, 0, 'flag-red').setDisplaySize(28, 40).setOrigin(0.15, 1)
    : null
  const flagBlue2 = twoP && scene.textures.exists('flag-blue')
    ? scene.add.image(0, 0, 'flag-blue').setDisplaySize(30, 40).setOrigin(0.85, 1)
    : null
  ui.root.add([mamaSpr, p1Spr])
  if (p2Spr) ui.root.add(p2Spr)
  for (const f of [flagRedImg, flagBlueImg, flagRed2, flagBlue2]) if (f) ui.root.add(f)

  const hasFlagArt = () =>
    useRef3 ||
    (scene.textures.exists(FLAG_ART.mama.key) && scene.textures.exists(FLAG_ART.lunbo.key))

  /** Procedural fallback if Manus sheets not yet cached. */
  const drawBearer = (x: number, y: number, pl: FlagPlayer, scale: number) => {
    const s = scale
    g.fillStyle(0x1a120c, 0.35).fillEllipse(x, y + 6 * s, 36 * s, 10 * s)
    g.fillStyle(0x2a3040, 1)
    g.fillRoundedRect(x - 12 * s, y - 8 * s, 10 * s, 18 * s, 2)
    g.fillRoundedRect(x + 2 * s, y - 8 * s, 10 * s, 18 * s, 2)
    g.fillStyle(pl.jersey, 1).fillRoundedRect(x - 14 * s, y - 36 * s, 28 * s, 30 * s, 5)
    g.fillStyle(pl.skin, 1).fillCircle(x, y - 48 * s, 11 * s)
    g.fillStyle(0x2a1810, 1).fillCircle(x - 4 * s, y - 49 * s, 1.6 * s).fillCircle(x + 4 * s, y - 49 * s, 1.6 * s)
    const redY = pl.red ? y - 78 * s : y - 22 * s
    const lx = x - 16 * s
    g.lineStyle(Math.max(2, 3 * s), 0xc8a060, 1)
    g.lineBetween(lx, y - 28 * s, lx - 10 * s, redY)
    g.fillStyle(0xe01828, 1)
    g.fillTriangle(lx - 10 * s, redY, lx - 10 * s, redY + 18 * s, lx - 34 * s, redY + 8 * s)
    const blueY = pl.blue ? y - 78 * s : y - 22 * s
    const rx = x + 16 * s
    g.lineStyle(Math.max(2, 3 * s), 0xc8a060, 1)
    g.lineBetween(rx, y - 28 * s, rx + 10 * s, blueY)
    g.fillStyle(0x2868e0, 1)
    g.fillTriangle(rx + 10 * s, blueY, rx + 10 * s, blueY + 18 * s, rx + 34 * s, blueY + 8 * s)
  }

  const PLAYER_SCALE = twoP ? 1.35 : 1.55
  const REF_SCALE = PLAYER_SCALE * 0.65

  const drawRef = (x: number, y: number) => {
    const s = REF_SCALE
    g.fillStyle(0xc87040, 1).fillRoundedRect(x - 16 * s, y - 36 * s, 32 * s, 38 * s, 5)
    g.fillStyle(0xfff0d8, 1).fillRoundedRect(x - 14 * s, y - 18 * s, 28 * s, 16 * s, 3)
    g.fillStyle(0xffe0b8, 1).fillCircle(x, y - 48 * s, 12 * s)
    g.fillStyle(0x8a4030, 1).fillEllipse(x, y - 58 * s, 26 * s, 10 * s)
    g.fillStyle(0x2a1810, 1).fillCircle(x - 4 * s, y - 49 * s, 1.8 * s).fillCircle(x + 4 * s, y - 49 * s, 1.8 * s)
    const redY = refRed ? y - 70 * s : y - 14 * s
    const blueY = refBlue ? y - 70 * s : y - 14 * s
    g.lineStyle(Math.max(2, 2.5 * s), 0xc8a060, 1)
    g.lineBetween(x - 14 * s, y - 24 * s, x - 26 * s, redY)
    g.lineBetween(x + 14 * s, y - 24 * s, x + 26 * s, blueY)
    g.fillStyle(0xe01828, 1).fillTriangle(x - 26 * s, redY, x - 26 * s, redY + 20 * s, x - 50 * s, redY + 9 * s)
    g.fillStyle(0x2868e0, 1).fillTriangle(x + 26 * s, blueY, x + 26 * s, blueY + 20 * s, x + 50 * s, blueY + 9 * s)
  }

  const placeFlags = (
    pl: FlagPlayer,
    px: number,
    py: number,
    redImg: Phaser.GameObjects.Image | null,
    blueImg: Phaser.GameObjects.Image | null,
  ) => {
    // Raised = above head; lowered = at waist.
    if (redImg) {
      redImg.setVisible(true)
      redImg.setPosition(px - 22, pl.red ? py - PLAYER_H * 0.55 : py - PLAYER_H * 0.18)
    }
    if (blueImg) {
      blueImg.setVisible(true)
      blueImg.setPosition(px + 22, pl.blue ? py - PLAYER_H * 0.55 : py - PLAYER_H * 0.18)
    }
  }

  const drawScene = () => {
    g.clear()
    const art = hasFlagArt()
    mamaSpr.setVisible(art)
    p1Spr.setVisible(art)
    if (p2Spr) p2Spr.setVisible(art)
    if (art) {
      if (useRef3 && 'setFrame' in mamaSpr) {
        const demo = scene.time.now < refDemoUntil
        let fr = 0
        if (demo && cmd === 'raise-red') fr = 1
        else if (demo && cmd === 'raise-blue') fr = 2
        else if (demo && cmd === 'lower-red') fr = 1
        else if (demo && cmd === 'lower-blue') fr = 2
        ;(mamaSpr as Phaser.GameObjects.Sprite).setFrame(fr)
      } else {
        const shouting = phase === 'play' && !!cmd && !cmd.startsWith('trap')
        setSheetFrame(mamaSpr as Phaser.GameObjects.Image, flagMamaFrame(refRed, refBlue, shouting))
      }
      setSheetFrame(p1Spr, flagPlayerFrame(p1.red, p1.blue, p1Mood.v))
      if (p2 && p2Spr) setSheetFrame(p2Spr, flagPlayerFrame(p2.red, p2.blue, p2Mood.v))
      // Prefer discrete flag sprites when loaded — no graphics people/flags.
      if (flagRedImg || flagBlueImg) {
        placeFlags(p1, twoP ? cx - 110 : cx, PLAYER_Y, flagRedImg, flagBlueImg)
        if (p2) placeFlags(p2, cx + 110, PLAYER_Y, flagRed2, flagBlue2)
      }
      return
    }
    for (const f of [flagRedImg, flagBlueImg, flagRed2, flagBlue2]) f?.setVisible(false)
    // procedural fallback only when Boot art missing
    g.fillStyle(0x1a2838, 1).fillRect(24, 64, GAME_W - 48, 150)
    g.fillStyle(0x3a2a1c, 1).fillRect(24, 200, GAME_W - 48, 90)
    g.fillStyle(0x2a1c12, 1).fillRect(24, 280, GAME_W - 48, 16)
    drawRef(cx, REF_Y)
    if (twoP && p2) {
      drawBearer(cx - 110, PLAYER_Y, p1, PLAYER_SCALE)
      drawBearer(cx + 110, PLAYER_Y, p2, PLAYER_SCALE)
    } else {
      drawBearer(cx, PLAYER_Y, p1, PLAYER_SCALE)
    }
  }

  const tagTexts: Phaser.GameObjects.Text[] = []
  const refreshTags = () => {
    for (const t of tagTexts) t.destroy()
    tagTexts.length = 0
    // 「你／1P／2P」 under feet — clear of heads / referee / command
    const footY = PLAYER_Y + 22
    const places = twoP && p2
      ? [
          { x: cx - 110, y: footY, pl: p1 },
          { x: cx + 110, y: footY, pl: p2 },
        ]
      : [{ x: cx, y: footY, pl: p1 }]
    for (const p of places) {
      const t = scene.add
        .text(p.x, p.y, p.pl.tag, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          color: '#ffe08a',
          stroke: '#1a0e06',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0)
      ui.root.add(t)
      tagTexts.push(t)
    }
  }

  const setRefFromCmd = (c: FlagCmd | null) => {
    // fix-play-9 D: demo pose 0.6s then return to idle (frame 0).
    refDemoUntil = scene.time.now + 600
    if (!c || c.startsWith('trap')) {
      // Trap / already-so: hold still (idle).
      return
    }
    if (c === 'raise-red') refRed = true
    if (c === 'lower-red') refRed = false
    if (c === 'raise-blue') refBlue = true
    if (c === 'lower-blue') refBlue = false
  }

  const drawBubble = () => {
    bubble.clear()
    if (!cmd || phase === 'howto' || phase === 'end') {
      cmdTxt.setText('')
      return
    }
    const w = Math.min(300, 48 + cmdTxt.width)
    const h = 30
    const bx = cx
    const by = CMD_Y
    bubble.fillStyle(0xfff6e8, 1)
    bubble.fillRoundedRect(bx - w / 2, by - h / 2, w, h, 8)
    bubble.fillStyle(0xfff6e8, 1)
    bubble.fillTriangle(bx - 8, by + h / 2 - 1, bx + 8, by + h / 2 - 1, bx, by + h / 2 + 8)
    bubble.lineStyle(2, 0xc8902a, 1)
    bubble.strokeRoundedRect(bx - w / 2, by - h / 2, w, h, 8)
    cmdTxt.setColor(cmd.startsWith('trap') ? '#c04020' : '#2a1408')
    cmdTxt.setStroke('#fff6e0', 0)
  }

  const pickCmd = (): FlagCmd => {
    if (forced) {
      const c = forced
      forced = null
      return c
    }
    // fix-play-9 D: ~80% must-change; ~20% reaction (half already-so, half trap).
    // Never same cmd 3× in a row; keep red/blue asks within ±2.
    const redUp = p1.red
    const blueUp = p1.blue
    const movePool: FlagCmd[] = []
    if (!redUp) movePool.push('raise-red')
    else movePool.push('lower-red')
    if (!blueUp) movePool.push('raise-blue')
    else movePool.push('lower-blue')
    const stayPool: FlagCmd[] = []
    // 「已經係咁」— command matches current state → correct = don't move.
    stayPool.push(redUp ? 'raise-red' : 'lower-red')
    stayPool.push(blueUp ? 'raise-blue' : 'lower-blue')
    const trapPool: FlagCmd[] = ['trap-red', 'trap-blue']

    const preferColor = (pool: FlagCmd[]): FlagCmd[] => {
      if (Math.abs(redAsks - blueAsks) <= 2) return pool
      if (redAsks > blueAsks + 2) {
        const blueOnly = pool.filter((c) => c.includes('blue'))
        return blueOnly.length ? blueOnly : pool
      }
      const redOnly = pool.filter((c) => c.includes('red'))
      return redOnly.length ? redOnly : pool
    }

    const avoidStreak = (pool: FlagCmd[]): FlagCmd[] => {
      if (lastCmdStreak < 2 || !lastCmd) return pool
      const filtered = pool.filter((c) => c !== lastCmd)
      return filtered.length ? filtered : pool
    }

    let pool: FlagCmd[]
    let isMove = false
    // Keep running move% near 80% (accept 75–85 on a finished 40-round set).
    const dealt = moveAsks + stayAsks
    const moveSoFar = dealt ? moveAsks / dealt : 0.8
    let wantMove = Math.random() < 0.8
    if (dealt >= 4) {
      if (moveSoFar > 0.84) wantMove = false
      else if (moveSoFar < 0.76) wantMove = true
    }
    if (wantMove) {
      pool = preferColor(avoidStreak(movePool))
      isMove = true
    } else if (Math.random() < 0.5) {
      pool = preferColor(avoidStreak(stayPool))
      isMove = false
    } else {
      pool = preferColor(avoidStreak(trapPool))
      isMove = false
    }
    const c = pool[Phaser.Math.Between(0, pool.length - 1)]!
    if (c === lastCmd) lastCmdStreak++
    else {
      lastCmd = c
      lastCmdStreak = 1
    }
    if (c.includes('red')) redAsks++
    if (c.includes('blue')) blueAsks++
    if (isMove) moveAsks++
    else stayAsks++
    return c
  }

  const logFlagStats = () => {
    const total = moveAsks + stayAsks
    const movePct = total ? Math.round((1000 * moveAsks) / total) / 10 : 0
    console.log(
      `[flag-stats] dealt=${total}/${rounds} move=${moveAsks} stay=${stayAsks} movePct=${movePct}% red=${redAsks} blue=${blueAsks}`,
    )
  }

  const playerOk = (pl: FlagPlayer): boolean => {
    if (!cmd) return false
    if (cmd.startsWith('trap')) return !pl.pressed && pl.red === pl.red0 && pl.blue === pl.blue0
    if (cmd === 'raise-red') return pl.red === true && pl.blue === pl.blue0
    if (cmd === 'lower-red') return pl.red === false && pl.blue === pl.blue0
    if (cmd === 'raise-blue') return pl.blue === true && pl.red === pl.red0
    if (cmd === 'lower-blue') return pl.blue === false && pl.red === pl.red0
    return false
  }

  const flashOverHead = (_pl: FlagPlayer, x: number, ok: boolean) => {
    // Between referee and player heads — not on the top HUD band
    floatText(scene, x, REF_Y + 36, ok ? '啱！' : '錯！', ok ? '#40e070' : '#ff5050', {
      size: 18,
      dur: 700,
      rise: 16,
    })
    if (!ok) {
      buzz(40)
      scene.cameras.main.shake(90, 0.004)
    } else {
      SFX.coin()
      buzz(HAPTIC.power)
    }
  }

  const refreshHud = () => {
    const seg = Math.min(3, Math.ceil(Math.max(1, round) / 4))
    segTxt.setText(`第 ${seg} 段`)
    scoreTxt.setText(
      twoP && p2
        ? `${round}／${rounds}　1P ${p1.score}　2P ${p2.score}`
        : `${round}／${rounds}　分數 ${p1.score}`,
    )
  }

  const beginRound = () => {
    const segStart = (Math.ceil(round / 4) - 1) * 4 + 1
    // Floating banner only for later segments — avoid stacking on 左上「第 N 段」.
    if (round === segStart && round > 1) void showSegmentBanner(scene, Math.ceil(round / 4) as 1 | 2 | 3)
    cmd = pickCmd()
    windowMs = flagWindowMs(round)
    windowStart = scene.time.now
    for (const pl of players) {
      pl.pressed = false
      pl.red0 = pl.red
      pl.blue0 = pl.blue
    }
    p1Mood.v = 'none'
    p2Mood.v = 'none'
    setRefFromCmd(cmd)
    phase = 'play'
    cmdTxt.setText(FLAG_LABEL[cmd])
    SFX.blip(cmd.startsWith('trap') ? 280 : 660)
    refreshHud()
    timerBar.width = 216
    drawScene()
    drawBubble()
    refreshTags()
    if (round === rounds || round % 10 === 0) logFlagStats()
  }

  const land = () => {
    if (phase !== 'play') return
    const xs = twoP && p2 ? [cx - 110, cx + 110] : [cx]
    players.forEach((pl, i) => {
      const ok = playerOk(pl)
      if (ok) pl.score++
      flashOverHead(pl, xs[i] ?? cx, ok)
      if (pl === p1) p1Mood.v = ok ? 'ok' : 'bad'
      if (pl === p2) p2Mood.v = ok ? 'ok' : 'bad'
    })
    res.good = p1.score + (p2?.score ?? 0)
    phase = 'settle'
    settle = 520
    drawScene()
  }

  const setFlag = (pl: FlagPlayer, which: 'red' | 'blue', up: boolean) => {
    if (phase !== 'play' || finished) return
    pl.pressed = true
    // Clear settle mood so flag pose stays independent (fix-play-7).
    if (pl === p1) p1Mood.v = 'none'
    if (pl === p2) p2Mood.v = 'none'
    if (which === 'red') pl.red = up
    else pl.blue = up
    SFX.blip(up ? (which === 'red' ? 640 : 520) : which === 'red' ? 360 : 300)
    console.log(
      '[flag]',
      pl.tag,
      which,
      up ? 'up' : 'down',
      `red=${pl.red}`,
      `blue=${pl.blue}`,
    )
    drawScene()
  }

  // ── how-to gate (must press 開始) — fix-play-4: above minigame pads (UI+420)
  console.log('[mg] start', 'flagRace-howto-mount')
  const howtoRoot = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 560)
  {
    const dim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x0c0806, 0.94).setOrigin(0).setInteractive()
    // Dim swallows Phaser hits only — no DOM preventDefault (fix-play-5).
    howtoRoot.add(dim)
    const panel = scene.add.graphics()
    panel.fillStyle(0xc8902a, 1).fillRoundedRect(28, 24, GAME_W - 56, GAME_H - 48, 10)
    panel.fillStyle(0x1a1210, 0.98).fillRoundedRect(32, 28, GAME_W - 64, GAME_H - 56, 8)
    howtoRoot.add(panel)
    howtoRoot.add(
      scene.add
        .text(cx, 48, '舉旗大賽・圖解', {
          fontFamily: FONT_UI,
          fontSize: '18px',
          color: '#ffd76a',
          stroke: '#2a1408',
          strokeThickness: 4,
        })
        .setOrigin(0.5),
    )
    // flag legend
    const lg = scene.add.graphics()
    lg.fillStyle(0xe01828, 1).fillTriangle(90, 88, 90, 112, 58, 100)
    lg.fillStyle(0x2868e0, 1).fillTriangle(GAME_W - 90, 88, GAME_W - 90, 112, GAME_W - 58, 100)
    howtoRoot.add(lg)
    howtoRoot.add(
      scene.add.text(110, 92, '紅旗＝左邊', { fontFamily: FONT_UI, fontSize: '13px', color: '#ffc0b0' }).setOrigin(0, 0.5),
    )
    howtoRoot.add(
      scene.add
        .text(GAME_W - 110, 92, '藍旗＝右邊', { fontFamily: FONT_UI, fontSize: '13px', color: '#b0c8ff' })
        .setOrigin(1, 0.5),
    )
    howtoRoot.add(
      scene.add
        .text(cx, 128, controlsHint, {
          fontFamily: FONT_UI,
          fontSize: twoP && !touch ? '12px' : '13px',
          color: '#fff6e0',
          align: 'center',
          lineSpacing: 6,
        })
        .setOrigin(0.5, 0),
    )
    howtoRoot.add(
      scene.add
        .text(cx, 210, '跟住裁判口令做，時間條縮完前要做啱。', {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: '#ffe08a',
        })
        .setOrigin(0.5),
    )
    const startBg = scene.add
      .rectangle(cx, GAME_H - 56, 148, 52, 0x2a6a3a, 0.98)
      .setStrokeStyle(2, 0xffe08a)
      .setScrollFactor(0)
    const startTx = scene.add
      .text(cx, GAME_H - 56, '▶ 開始', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        color: '#fff6e0',
        stroke: '#2a1408',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
    howtoRoot.add([startBg, startTx])
    // Also show 略過 so Esc／略過 can leave without playing.
    const skipBg = scene.add
      .rectangle(cx + 160, GAME_H - 56, 100, 44, 0x4a3020, 0.98)
      .setStrokeStyle(2, 0xffe08a)
      .setScrollFactor(0)
    const skipTx = scene.add
      .text(cx + 160, GAME_H - 56, '略過', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#fff6e0',
        stroke: '#2a1408',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
    howtoRoot.add([skipBg, skipTx])
    // fix-play-8: mirror tutorial — Enter／Space 開始；Esc 略過.
    howtoRoot.add(
      scene.add
        .text(cx, GAME_H - 22, 'Enter／Space 開始　Esc 略過', {
          fontFamily: FONT_UI,
          fontSize: '11px',
          color: '#c8b090',
        })
        .setOrigin(0.5),
    )

    let unbindHowto: (() => void) | null = null
    // 圖解頁出現頭 250ms 唔收任何 tap（承接 party 同一下 tap 嘅殘餘 event）。
    const howtoAcceptAt = performance.now() + 250
    freezeGamePointer(250)
    const clearHowtoInput = () => {
      scene.input.keyboard?.off('keydown', onHowtoKey)
      scene.events.off('update', howtoTick)
      unbindHowto?.()
      unbindHowto = null
    }
    const kick = (source = 'howto-btn-start') => {
      if (howtoGone) return
      howtoGone = true
      SFX.blip(720)
      clearHowtoInput()
      freezeGamePointer(250)
      console.log('[mg] start', source)
      howtoRoot.destroy(true)
      armFlagPause()
      // fix-play-7: big 3-2-1-開始 countdown before first round.
      phase = 'countdown'
      runFlagCountdown()
      refreshHud()
    }

  const runFlagCountdown = () => {
    const steps = ['3', '2', '1', '開始！'] as const
    let i = 0
    const show = () => {
      if (finished) return
      const label = steps[i]!
      const tx = scene.add
        .text(cx, GAME_H / 2 - 20, label, {
          fontFamily: FONT_TITLE,
          fontSize: '56px',
          color: '#ffe08a',
          stroke: '#2a1408',
          strokeThickness: 8,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.UI + 500)
      ui.root.add(tx)
      SFX.blip(i < 3 ? 480 + i * 40 : 720)
      scene.tweens.add({
        targets: tx,
        alpha: 0,
        scale: 1.2,
        duration: FLAG_COUNTDOWN_MS,
        onComplete: () => {
          tx.destroy()
          i++
          if (i < steps.length) show()
          else {
            phase = 'gap'
            gapWait = 200
          }
        },
      })
    }
    show()
  }
    const skipHowto = (source = 'howto-btn-skip') => {
      if (howtoGone) return
      howtoGone = true
      SFX.blip(420)
      clearHowtoInput()
      freezeGamePointer(250)
      console.log('[mg] skip', source)
      try {
        howtoRoot.destroy(true)
      } catch {
        /* */
      }
      destroy()
    }
    const onHowtoKey = (e: KeyboardEvent) => {
      if (howtoGone || e.repeat) return
      if (performance.now() < howtoAcceptAt || gamePointerFrozen()) return
      // fix-play-8: Enter＝開始；only Escape skips (mirror tutorial).
      if (e.code === 'Escape') skipHowto(`howto-key-${e.code}`)
      else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ')
        kick(`howto-key-${e.code}`)
    }
    const howtoTick = () => {
      if (howtoGone) return
      if (performance.now() < howtoAcceptAt || gamePointerFrozen()) return
      if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump'))
        kick('howto-touch-attack')
    }
    // Delay binding taps until the 250ms gate opens (party→howto handoff).
    // Wall-clock timer — do not rely on scene.time while physics may be paused.
    setTimeout(() => {
      if (howtoGone) return
      unbindHowto = bindGamePointer(scene, GAME_W, GAME_H, (gx, gy) => {
        if (howtoGone || performance.now() < howtoAcceptAt || gamePointerFrozen()) return false
        if (hitTestGame(gx, gy, cx, GAME_H - 56, 74, 26)) {
          kick('howto-tap-start')
          return true
        }
        if (hitTestGame(gx, gy, cx + 160, GAME_H - 56, 50, 22)) {
          skipHowto('howto-tap-skip')
          return true
        }
        return false
      })
    }, 250)
    scene.input.keyboard?.on('keydown', onHowtoKey)
    scene.events.on('update', howtoTick)
    kickHowtoFn = () => kick('howto-kickHowto')
  }

  // ── mobile pads (large, bottom corners — clear of characters) ──
  // fix-play-5: DOM CSS→game hit-test (same as combat pads) — no Phaser setInteractive.
  const padRoot = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 310)
  ui.root.add(padRoot)
  const padBtns: { bg: Phaser.GameObjects.Rectangle; act: () => void; x: number; y: number; w: number; h: number; color: number }[] =
    []
  const addPad = (
    x: number,
    y: number,
    label: string,
    color: number,
    act: () => void,
    w = 72,
    h = 56,
  ) => {
    if (!touch && !twoP) {
      // still show on phone only; desktop uses keys
    }
    if (!touch) return
    const bg = scene.add
      .rectangle(x, y, w, h, color, 0.92)
      .setStrokeStyle(2, 0xfff0d0)
      .setScrollFactor(0)
    const tx = scene.add
      .text(x, y, label, {
        fontFamily: FONT_UI,
        fontSize: '18px',
        color: '#fff8f0',
        stroke: '#1a0e06',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
    padRoot.add([bg, tx])
    padBtns.push({ bg, act, x, y, w, h, color })
  }
  let flagPadDomLive = true
  const onFlagPadDown = (ev: Event) => {
    if (!flagPadDomLive || !touch || finished || phase === 'howto' || phase === 'end' || pause.frozen()) return
    const { x: gx, y: gy } = pointerToGame(scene, { x: 0, y: 0, event: ev }, GAME_W, GAME_H)
    for (const p of padBtns) {
      if (!hitTestGame(gx, gy, p.x, p.y, p.w / 2, p.h / 2)) continue
      try {
        ev.preventDefault?.()
      } catch {
        /* */
      }
      p.act()
      p.bg.setFillStyle(0xffe080, 0.95)
      setTimeout(() => {
        try {
          p.bg.setFillStyle(p.color, 0.92)
        } catch {
          /* */
        }
      }, 80)
      return
    }
  }
  if (touch) {
    scene.game.canvas.addEventListener('pointerdown', onFlagPadDown)
    scene.game.canvas.addEventListener('touchstart', onFlagPadDown, { passive: false })
  }
  const detachFlagPads = () => {
    flagPadDomLive = false
    scene.game.canvas.removeEventListener('pointerdown', onFlagPadDown)
    scene.game.canvas.removeEventListener('touchstart', onFlagPadDown)
  }
  // Character feet ~y268; pads sit at very bottom so they don't cover bodies.
  if (touch) {
    if (twoP && p2) {
      // P1 left cluster, P2 right cluster
      // 2P clusters: 64×48 (≥44) with centres ≥52px apart so pads never overlap.
      addPad(54, GAME_H - 90, '紅▲', 0xb02828, () => setFlag(p1, 'red', true), 64, 48)
      addPad(54, GAME_H - 34, '紅▼', 0x801818, () => setFlag(p1, 'red', false), 64, 48)
      addPad(122, GAME_H - 90, '藍▲', 0x2850b0, () => setFlag(p1, 'blue', true), 64, 48)
      addPad(122, GAME_H - 34, '藍▼', 0x183878, () => setFlag(p1, 'blue', false), 64, 48)
      addPad(GAME_W - 122, GAME_H - 90, '紅▲', 0xb02828, () => setFlag(p2, 'red', true), 64, 48)
      addPad(GAME_W - 122, GAME_H - 34, '紅▼', 0x801818, () => setFlag(p2, 'red', false), 64, 48)
      addPad(GAME_W - 54, GAME_H - 90, '藍▲', 0x2850b0, () => setFlag(p2, 'blue', true), 64, 48)
      addPad(GAME_W - 54, GAME_H - 34, '藍▼', 0x183878, () => setFlag(p2, 'blue', false), 64, 48)
    } else {
      addPad(70, GAME_H - 90, '紅▲', 0xb02828, () => setFlag(p1, 'red', true), 78, 54)
      addPad(70, GAME_H - 32, '紅▼', 0x801818, () => setFlag(p1, 'red', false), 78, 54)
      addPad(GAME_W - 70, GAME_H - 90, '藍▲', 0x2850b0, () => setFlag(p1, 'blue', true), 78, 54)
      addPad(GAME_W - 70, GAME_H - 32, '藍▼', 0x183878, () => setFlag(p1, 'blue', false), 78, 54)
    }
  }

  // edge-triggered pad / key state
  const prevPad = { up: false, down: false, y: false, a: false, p2up: false, p2down: false, p2y: false, p2a: false }

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || phase !== 'play' || pause.frozen()) return
    // P1
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (!twoP || e.code === 'KeyW') setFlag(p1, 'red', true)
      else if (p2) setFlag(p2, 'red', true)
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      if (!twoP || e.code === 'KeyS') setFlag(p1, 'red', false)
      else if (p2) setFlag(p2, 'red', false)
    } else if (e.code === 'KeyI') setFlag(p1, 'blue', true)
    else if (e.code === 'KeyK') setFlag(p1, 'blue', false)
    // P2 extras
    else if (e.code === 'KeyO' && p2) setFlag(p2, 'blue', true)
    else if (e.code === 'KeyL' && p2) setFlag(p2, 'blue', false)
  }

  const pollPads = () => {
    if (phase !== 'play' || pause.frozen()) return
    const p = connectedPads()[0] ?? null
    // fix-play-7: on phone, only dedicated 紅／藍 pads drive flags (not TouchInput ↑↓,
    // which used to yank every flag down when any pad was pressed).
    const useTouchDirs = !touch
    const up = padDir(p, false) < -0.5 || (useTouchDirs && TouchInput.isDown('up'))
    const down = padDir(p, false) > 0.5 || (useTouchDirs && TouchInput.isDown('down'))
    const y = btn(p, 3) // Y
    const a = btn(p, 0) // A
    if (up && !prevPad.up) setFlag(p1, 'red', true)
    if (down && !prevPad.down) setFlag(p1, 'red', false)
    if (y && !prevPad.y) setFlag(p1, 'blue', true)
    if (a && !prevPad.a) setFlag(p1, 'blue', false)
    prevPad.up = up
    prevPad.down = down
    prevPad.y = y
    prevPad.a = a
    if (p2) {
      const pB = p2Pad()
      const u2 = padDir(pB, false) < -0.5
      const d2 = padDir(pB, false) > 0.5
      const y2 = btn(pB, 3)
      const a2 = btn(pB, 0)
      if (u2 && !prevPad.p2up) setFlag(p2, 'red', true)
      if (d2 && !prevPad.p2down) setFlag(p2, 'red', false)
      if (y2 && !prevPad.p2y) setFlag(p2, 'blue', true)
      if (a2 && !prevPad.p2a) setFlag(p2, 'blue', false)
      prevPad.p2up = u2
      prevPad.p2down = d2
      prevPad.p2y = y2
      prevPad.p2a = a2
    }
  }

  const tick = () => {
    if (finished) return
    if (pause.frozen()) return
    if (phase === 'howto' || phase === 'countdown') return
    if (phase === 'settle') {
      settle -= scene.game.loop.delta
      if (settle <= 0) {
        round++
        if (round > rounds) return finish()
        const seg = Math.min(3, Math.ceil(round / 4))
        gapWait = FLAG_GAP_MS[seg - 1] ?? 360
        phase = 'gap'
        cmd = null
        drawBubble()
      }
      return
    }
    if (phase === 'gap') {
      gapWait -= scene.game.loop.delta
      if (gapWait <= 0) beginRound()
      return
    }
    if (phase === 'play') {
      pollPads()
      const left = Math.max(0, windowMs - (scene.time.now - windowStart))
      timerBar.width = 216 * (left / windowMs)
      drawScene()
      if (left <= 0) land()
    }
  }

  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    phase = 'end'
    try {
      pause.destroy()
    } catch {
      /* */
    }
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    detachFlagPads()
    setPhoneCombatPadsVisible(scene, true)
    try {
      howtoRoot.destroy(true)
    } catch {
      /* already closed */
    }
    for (const t of tagTexts) t.destroy()
    ui.root.destroy(true)
    resolve(res)
  }
  const finish = () => {
    finished = true
    phase = 'end'
    timerBar.width = 216
    cmd = null
    drawBubble()
    res.good = p1.score + (p2?.score ?? 0)
    ui.title.setVisible(true)
    if (twoP && p2) {
      const who =
        p1.score > p2.score ? '1P 倫寶贏！' : p2.score > p1.score ? '2P 琪寶寶贏！' : '打成平手！'
      ui.title.setText(`${who}　${p1.score}：${p2.score}`)
    } else {
      ui.title.setText(p1.score >= 9 ? '全程啱晒！' : p1.score > 0 ? `得分 ${p1.score}` : '下次再試過')
    }
    SFX.sparkle()
    logFlagStats()
    Object.assign(res, finishRound(res, 'reaction', 'flag'))
    scene.time.delayedCall(1100, destroy)
  }

  scene.input.keyboard?.on('keydown', onKey)
  scene.events.on('update', tick)
  drawScene()
  refreshTags()

  refreshHud()

  let pauseArmed = false
  let pause: { frozen: () => boolean; destroy: () => void } = {
    frozen: () => false,
    destroy: () => {},
  }
  const armFlagPause = () => {
    if (pauseArmed) return
    pauseArmed = true
    pause = wireMinigamePause(scene, {
      onQuit: () => {
        res.good = 0
        p1.score = 0
        if (p2) p2.score = 0
        destroy()
      },
      onRestart: () => {
        if (phase === 'howto' || phase === 'end') return
        round = 1
        p1.score = 0
        p1.red = false
        p1.blue = false
        p1.pressed = false
        if (p2) {
          p2.score = 0
          p2.red = false
          p2.blue = false
          p2.pressed = false
        }
        res.good = 0
        finished = false
        settle = 0
        gapWait = 200
        phase = 'gap'
        cmd = null
        forced = null
        drawBubble()
        drawScene()
        refreshHud()
      },
      onHowto: () =>
        showPauseHowto(scene, '舉旗大賽', [
          controlsHint,
          '跟裁判口令舉／放紅藍旗',
          '時間條完之前要做啱',
        ]),
    })
  }

  const api = {
    done,
    destroy: () => {
      try {
        delete (window as unknown as { __SAKE_FLAG__?: unknown }).__SAKE_FLAG__
      } catch {
        /* */
      }
      destroy()
    },
    debug: () => ({
      round,
      score: p1.score,
      cmd,
      red: p1.red,
      blue: p1.blue,
      trap: !!cmd?.startsWith('trap'),
      windowMs,
      phase,
      pressed: p1.pressed,
    }),
    kickHowto: () => {
      kickHowtoFn?.()
    },
    forceCmd: (c: FlagCmd) => {
      forced = c
      if (phase === 'howto') {
        // QA may call forceCmd before kickHowto — dismiss gate first.
        kickHowtoFn?.()
      }
      if (phase === 'howto' || phase === 'countdown' || phase === 'end') return
      if (phase === 'gap' || phase === 'settle' || phase === 'play') {
        gapWait = 0
        beginRound()
        // Give QA / slow taps a full window after a forced command.
        windowMs = Math.max(windowMs, 4000)
        windowStart = scene.time.now
      }
    },
    setFlags: (r: boolean, b: boolean) => {
      p1.red = r
      p1.blue = b
      p1.pressed = false
      console.log('[flag]', 'setFlags', `red=${r}`, `blue=${b}`)
      drawScene()
    },
    qaPress: (which: 'red' | 'blue') => {
      if (which === 'red') setFlag(p1, 'red', !p1.red)
      else setFlag(p1, 'blue', !p1.blue)
    },
    endWindow: () => land(),
  }
  ;(window as unknown as { __SAKE_FLAG__: typeof api }).__SAKE_FLAG__ = api
  return api
}

// ── 記貨單（第 7 關・Boss 前攤檔）────────────────────────────────────────

export type MemoryItem = 'honey' | 'apple' | 'fish' | 'flower'
export const MEMORY_ITEMS: MemoryItem[] = ['honey', 'apple', 'fish', 'flower']
export const MEMORY_DIRS: Record<MemoryItem, 'up' | 'down' | 'left' | 'right'> = {
  honey: 'up',
  apple: 'down',
  fish: 'left',
  flower: 'right',
}
export const MEMORY_LIT_MS = 600
export const MEMORY_GAP_MS = 200

/** Build a sequence of `len` with no three identical items in a row. */
export function memorySequence(len: number, rand: () => number = Math.random): MemoryItem[] {
  const out: MemoryItem[] = []
  for (let i = 0; i < len; i++) {
    let pick = MEMORY_ITEMS[Math.floor(rand() * MEMORY_ITEMS.length)]!
    let guard = 0
    while (out.length >= 2 && out[out.length - 1] === pick && out[out.length - 2] === pick && guard < 20) {
      pick = MEMORY_ITEMS[Math.floor(rand() * MEMORY_ITEMS.length)]!
      guard++
    }
    out.push(pick)
  }
  return out
}

const CAGE_WATCH_MS = [4000, 4000, 3000] as const
const CAGE_N = [12, 16, 20] as const  // fix-play-8: was [4,6,8]
const CAGE_LABEL: Record<MemoryItem, string> = { honey: '蜜', apple: '蘋', fish: '魚', flower: '花' }

/**
 * 記住每個籠 — 睇動物入籠，再配對返。3 段 4／6／8 籠。
 * QA：`forceSeq` = 每籠動物（按籠序）。
 */
export function memoryGame(scene: Phaser.Scene): Mini<RoundResult> & {
  debug: () => {
    round: number
    seq: MemoryItem[]
    input: MemoryItem[]
    phase: string
    lit: MemoryItem | null
    good: number
  }
  forceSeq: (seq: MemoryItem[]) => void
  tapItem: (item: MemoryItem) => void
} {
  const ui = frame(scene, '記住每個籠！')
  const touch = isTouchDevice()
  ui.hint.setText(touch ? '記住邊隻入邊個籠，再撳籠揀動物' : '方向鍵揀動物，↑↓←→ 對應四種')
  const cx = GAME_W / 2
  const cy = GAME_H / 2 + 8
  const memBg = addMgBgCover(scene, MINI2_ART.memoryBg.key, MINI2_ART.memoryBg.url, -1)
  const memDim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.25).setOrigin(0)
  const g = scene.add.graphics()
  // polish-2 review A: title + hint on separate lines (≥6px clear), above the card grid.
  const LABEL_Y = 82
  const LABEL_SIZE = 14
  const HINT_SIZE = 12
  const TITLE_HINT_GAP = 10
  let hintY = LABEL_Y + LABEL_SIZE / 2 + TITLE_HINT_GAP + HINT_SIZE / 2
  const label = scene.add
    .text(cx, LABEL_Y, '', { fontFamily: FONT_UI, fontSize: `${LABEL_SIZE}px`, color: '#ffe08a' })
    .setOrigin(0.5)
  const pickHint = scene.add
    .text(cx, hintY, '', { fontFamily: FONT_UI, fontSize: `${HINT_SIZE}px`, color: '#8ad0ff' })
    .setOrigin(0.5)
  const syncHintY = () => {
    // Use real glyph bounds so Chinese metrics never collapse into the title.
    const gap = Math.max(TITLE_HINT_GAP, 6)
    hintY = label.y + label.height / 2 + gap + pickHint.height / 2
    pickHint.setY(hintY)
  }
  ui.root.add([memBg, memDim, g, label, pickHint])
  attachTextPill(scene, label, ui.root)
  attachTextPill(scene, pickHint, ui.root)

  let seg = 1
  let cages: MemoryItem[] = []
  let forced: MemoryItem[] | null = null
  let cageIdx = 0
  let phase: 'watch' | 'match' | 'pause' | 'end' = 'watch'
  let phaseT = 0
  let picks = 0
  let segGood = 0
  const res: RoundResult = { good: 0, total: CAGE_N[0]! + CAGE_N[1]! + CAGE_N[2]! }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false

  // mini-art-2 review 2a: keep card-front/back native aspect (339×551); ≥8px gaps; no stretch.
  const CARD_NATIVE_W = 339
  const CARD_NATIVE_H = 551
  const CARD_GAP = 12
  let cardW = 48
  let cardH = Math.round((48 * CARD_NATIVE_H) / CARD_NATIVE_W)
  const hasCards = scene.textures.exists(MINI2_ART.cardBack.key) && scene.textures.exists(MINI2_ART.cardFront.key)

  // polish-2: answer row near bottom; cards need ≥10px clear above the pills.
  // Left touch pads sit ~x0–110; answer pills start clear of that strip.
  const ANSWER_BY = GAME_H - 78
  const ANSWER_H = 36
  const ANSWER_TOP = ANSWER_BY - ANSWER_H / 2
  const CARD_ANSWER_GAP = 20
  const ANSWER_LEFT_CLEAR = 130 // first pill left edge ≥ this (clears ← pads)
  const ANSWER_PILL_W = 80
  const ANSWER_PILL_GAP = 10
  const answerPillX = (i: number) => {
    const rowW = MEMORY_ITEMS.length * ANSWER_PILL_W + (MEMORY_ITEMS.length - 1) * ANSWER_PILL_GAP
    const x0 = Math.max(ANSWER_LEFT_CLEAR + ANSWER_PILL_W / 2, cx - rowW / 2 + ANSWER_PILL_W / 2)
    return x0 + i * (ANSWER_PILL_W + ANSWER_PILL_GAP)
  }

  const cageLayout = (n: number) => {
    // Prefer wider rows so portrait cards stay readable (native 339×551).
    const cols = n <= 4 ? n : n <= 6 ? 3 : 4
    const rows = Math.ceil(n / cols)
    // Cards start below the hint line (≥6px clear of title/hint block).
    const areaTop = hintY + pickHint.height / 2 + 8
    const areaBot = ANSWER_TOP - CARD_ANSWER_GAP
    const areaH = Math.max(90, areaBot - areaTop)
    const areaW = Math.min(520, GAME_W - 48)
    const cellW = (areaW - CARD_GAP * (cols - 1)) / cols
    const cellH = (areaH - CARD_GAP * (rows - 1)) / rows
    const scale = Math.min(cellW / CARD_NATIVE_W, cellH / CARD_NATIVE_H)
    cardW = Math.max(28, Math.floor(CARD_NATIVE_W * scale))
    cardH = Math.max(44, Math.floor(CARD_NATIVE_H * scale))
    // Re-assert native aspect after flooring.
    cardH = Math.round((cardW * CARD_NATIVE_H) / CARD_NATIVE_W)
    const gridW = cols * cardW + (cols - 1) * CARD_GAP
    const x0 = cx - gridW / 2 + cardW / 2
    // Pin grid to the top of the card area so bottoms never crowd the answer row.
    const y0 = areaTop + cardH / 2
    const out: { x: number; y: number }[] = []
    for (let i = 0; i < n; i++) {
      const c = i % cols
      const r = Math.floor(i / cols)
      const y = y0 + r * (cardH + CARD_GAP)
      // Hard clamp: card bottom ≤ answer top − gap
      const maxY = areaBot - cardH / 2
      out.push({ x: x0 + c * (cardW + CARD_GAP), y: Math.min(y, maxY) })
    }
    return out
  }

  const MEM_ICON: Record<MemoryItem, string> = {
    honey: 'aw5-mem-bear',
    apple: 'aw5-mem-fawn',
    fish: 'aw5-mem-bird',
    flower: 'aw5-mem-rabbit',
  }
  const memIcons: Phaser.GameObjects.Image[] = []
  const cardSprs: Phaser.GameObjects.Image[] = []
  const cardFace: boolean[] = []
  const ensureMemIcon = (i: number) => {
    while (memIcons.length <= i) {
      const img = scene.add.image(0, 0, 'aw5-mem-bear').setDisplaySize(22, 22).setVisible(false)
      ui.root.add(img)
      memIcons.push(img)
    }
    return memIcons[i]!
  }
  const ensureCard = (i: number) => {
    while (cardSprs.length <= i) {
      const img = scene.add.image(0, 0, MINI2_ART.cardBack.key).setVisible(false)
      img.setDisplaySize(cardW, cardH)
      ui.root.add(img)
      cardSprs.push(img)
      cardFace.push(false)
    }
    return cardSprs[i]!
  }
  const applyCardSize = (img: Phaser.GameObjects.Image) => {
    // setDisplaySize keeps the requested box; do not call setScale(1,1) afterward.
    img.setDisplaySize(cardW, cardH)
  }
  const flipCard = (i: number, faceUp: boolean, _animate = true) => {
    if (!hasCards) return
    const img = ensureCard(i)
    cardFace[i] = faceUp
    scene.tweens.killTweensOf(img)
    // Instant swap — scaleX flip fights setDisplaySize and stretched cards into strips.
    img.setTexture(faceUp ? MINI2_ART.cardFront.key : MINI2_ART.cardBack.key)
    applyCardSize(img)
  }
  const miniAnimal = (item: MemoryItem, x: number, y: number, a: number, slot = -1) => {
    const key = MEM_ICON[item]
    if (slot >= 0 && scene.textures.exists(key)) {
      const img = ensureMemIcon(slot)
      img.setTexture(key).setPosition(x, y).setAlpha(a).setVisible(true)
      return
    }
    if (item === 'honey') g.fillStyle(0xe8a020, a).fillCircle(x, y, 10)
    else if (item === 'apple') g.fillStyle(0xe03828, a).fillCircle(x, y, 10)
    else if (item === 'fish') g.fillStyle(0xf07888, a).fillEllipse(x, y, 16, 8)
    else g.fillStyle(0xff80b0, a).fillCircle(x, y, 8)
  }

  const draw = () => {
    g.clear()
    for (const img of memIcons) img.setVisible(false)
    for (const img of cardSprs) img.setVisible(false)
    const n = cages.length
    const spots = cageLayout(n)
    const showAnimal = phase === 'watch'
    for (let i = 0; i < n; i++) {
      const p = spots[i]!
      const active = phase === 'match' && i === cageIdx
      const faceUp = showAnimal || i < cageIdx
      if (hasCards) {
        const card = ensureCard(i)
        card.setPosition(p.x, p.y).setVisible(true)
        applyCardSize(card)
        if (cardFace[i] !== faceUp) flipCard(i, faceUp, true)
        else if (!scene.tweens.isTweening(card)) {
          card.setTexture(faceUp ? MINI2_ART.cardFront.key : MINI2_ART.cardBack.key)
          applyCardSize(card)
        }
        g.lineStyle(2, active ? 0xffe08a : 0xc89060, 1).strokeRoundedRect(
          p.x - cardW / 2 - 2,
          p.y - cardH / 2 - 2,
          cardW + 4,
          cardH + 4,
          4,
        )
      } else {
        g.fillStyle(0x2a1a10, 1).fillRoundedRect(p.x - 30, p.y - 26, 60, 52, 6)
        g.lineStyle(2, active ? 0xffe08a : 0xc89060, 1).strokeRoundedRect(p.x - 30, p.y - 26, 60, 52, 6)
        for (let b = 0; b < 4; b++) g.lineStyle(1, 0x8a7060, 0.8).lineBetween(p.x - 22 + b * 12, p.y - 24, p.x - 22 + b * 12, p.y + 22)
      }
      if (showAnimal) miniAnimal(cages[i]!, p.x, p.y + (hasCards ? 2 : 4), 1, i)
      else if (i < cageIdx) miniAnimal(cages[i]!, p.x, p.y + (hasCards ? 2 : 4), 0.55, i)
      else if (active) g.fillStyle(0xffe08a, 0.9).fillCircle(p.x, p.y - 30, 9)
    }
    if (phase === 'match') {
      for (let i = 0; i < MEMORY_ITEMS.length; i++) {
        const item = MEMORY_ITEMS[i]!
        const bx = answerPillX(i)
        const by = ANSWER_BY
        g.fillStyle(0x1a2838, 1).fillRoundedRect(bx - ANSWER_PILL_W / 2, by - ANSWER_H / 2, ANSWER_PILL_W, ANSWER_H, 6)
        g.lineStyle(2, 0x8ad0ff, 1).strokeRoundedRect(bx - ANSWER_PILL_W / 2, by - ANSWER_H / 2, ANSWER_PILL_W, ANSWER_H, 6)
        miniAnimal(item, bx - 14, by, 1)
        g.fillStyle(0xfff6e0, 1)
      }
    }
    label.setText(`第 ${seg} 段　籠 ${n}`)
    pickHint.setText(
      phase === 'match'
        ? `籠 ${cageIdx + 1}／${n}　↑蜜 ↓蘋 ←魚 →花`
        : phase === 'watch'
          ? '記住邊隻入邊個籠…'
          : '',
    )
    syncHintY()
    ui.bar.width = (216 * (seg - 1)) / 3
  }

  const beginSeg = () => {
    const n = CAGE_N[seg - 1] ?? 4
    if (forced && forced.length >= n) {
      cages = forced.slice(0, n)
      forced = null
    } else {
      cages = memorySequence(n)
    }
    cageIdx = 0
    picks = 0
    segGood = 0
    phase = 'watch'
    phaseT = 0
    for (let i = 0; i < cardFace.length; i++) cardFace[i] = false
    for (const c of cardSprs) {
      scene.tweens.killTweensOf(c)
      applyCardSize(c)
    }
    draw()
  }

  const KEYMAP: Record<string, MemoryItem> = {
    ArrowUp: 'honey',
    KeyW: 'honey',
    ArrowDown: 'apple',
    KeyS: 'apple',
    ArrowLeft: 'fish',
    KeyA: 'fish',
    ArrowRight: 'flower',
    KeyD: 'flower',
  }
  const DIR_ITEM: Record<string, MemoryItem> = { up: 'honey', down: 'apple', left: 'fish', right: 'flower' }

  const pickAnimal = (item: MemoryItem) => {
    if (finished || phase !== 'match') return
    picks++
    if (cages[cageIdx] === item) {
      segGood++
      SFX.coin()
      buzz(HAPTIC.power)
    } else {
      SFX.blip(200)
      buzz(40)
      floatText(scene, cx, cy - 90, `應該係${CAGE_LABEL[cages[cageIdx]!]}`, '#ff8a6a', { size: 12, dur: 700 })
    }
    cageIdx++
    if (cageIdx >= cages.length) {
      res.good += segGood
      phase = 'pause'
      phaseT = 0
    }
    draw()
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || pause.frozen()) return
    const it = KEYMAP[e.code]
    if (it) pickAnimal(it)
  }
  const onTap = (p: Phaser.Input.Pointer) => {
    if (phase !== 'match' || pause.frozen()) return
    const wx = typeof p.worldX === 'number' ? p.worldX : p.x / 2
    const wy = typeof p.worldY === 'number' ? p.worldY : p.y / 2
    for (let i = 0; i < MEMORY_ITEMS.length; i++) {
      const bx = answerPillX(i)
      if (Math.abs(wx - bx) <= ANSWER_PILL_W / 2 && Math.abs(wy - ANSWER_BY) <= ANSWER_H / 2) {
        pickAnimal(MEMORY_ITEMS[i]!)
        return
      }
    }
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    if (phase === 'watch') {
      phaseT += dt
      if (phaseT >= (CAGE_WATCH_MS[seg - 1] ?? 4000)) {
        phase = 'match'
        pickHint.setText('揀返每個籠嘅動物')
        draw()
      }
      return
    }
    if (phase === 'pause') {
      phaseT += dt
      if (phaseT >= 600) {
        seg++
        if (seg > 3) return finish()
        void showSegmentBanner(scene, seg as 1 | 2 | 3).then(() => beginSeg())
      }
      return
    }
    if (phase === 'match') {
      for (const d of ['up', 'down', 'left', 'right'] as const) {
        if (TouchInput.justPressed(d)) pickAnimal(DIR_ITEM[d]!)
      }
    }
  }

  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    phase = 'end'
    try {
      pause.destroy()
    } catch {
      /* */
    }
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onTap)
    ui.root.destroy(true)
    resolve(res)
  }
  const finish = () => {
    finished = true
    phase = 'end'
    ui.bar.width = 216
    ui.title.setText(res.good >= res.total ? '每隻都返到籠！' : res.good > 0 ? `記啱 ${res.good} 個` : '下次再試過')
    SFX.sparkle()
    Object.assign(res, finishRound(res, 'memory', 'memory'))
    scene.time.delayedCall(800, destroy)
  }

  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onTap)
  scene.events.on('update', tick)
  let segBooted = false
  void showSegmentBanner(scene, 1).then(() => {
    if (!segBooted) beginSeg()
  })

  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
    onRestart: () => {
      seg = 1
      res.good = 0
      finished = false
      beginSeg()
    },
    onHowto: () =>
      showPauseHowto(scene, '記住每個籠', [
        '先睇清楚邊隻入邊個籠',
        '再按 ↑蜜 ↓蘋 ←魚 →花 配對',
        '手機撳底排答案',
      ]),
  })

  return {
    done,
    destroy,
    debug: () => ({
      round: seg,
      seq: cages.slice(),
      input: [],
      phase,
      lit: null,
      good: res.good,
      hintY,
      labelY: label.y,
      labelH: label.height,
      hintH: pickHint.height,
      titleHintGap: pickHint.y - pickHint.height / 2 - (label.y + label.height / 2),
      cardAnswerGap: CARD_ANSWER_GAP,
    }),
    forceSeq: (s: MemoryItem[]) => {
      forced = s.slice()
      segBooted = true
      beginSeg()
    },
    tapItem: (item: MemoryItem) => pickAnimal(item),
  }
}

// ── 夜市抓抓機：左右移動夾爪，揀準時機落爪 ───────────────────────────────

export type ClawResult = {
  coins: number
  caught: number
  drops: number
  good?: number
  total?: number
  grade?: MiniGrade
  medalId?: string
}
type PrizeKind = 'lobster' | 'shrimp' | 'boot' | 'can' | 'gold'
type Prize = { kind: PrizeKind; spr: Phaser.GameObjects.Image; x: number; vx: number; zone: number; value: number }

/** Coin value, art, size and how often each prize turns up on the belt.
 * mini-art-2: visual tex → bear/fish/honey (values / zones / weights unchanged). */
export const CLAW_PRIZES: Record<PrizeKind, { tex: string; value: number; zone: number; weight: number; label: string }> = {
  lobster: { tex: MINI2_ART.clawPrizeBear.key, value: 6, zone: 15, weight: 22, label: '龍蝦' },
  shrimp: { tex: MINI2_ART.clawPrizeFish.key, value: 3, zone: 12, weight: 32, label: '蝦' },
  boot: { tex: MINI2_ART.clawPrizeHoney.key, value: 1, zone: 11, weight: 24, label: '舊鞋' },
  can: { tex: MINI2_ART.clawPrizeHoney.key, value: 1, zone: 10, weight: 18, label: '罐頭' },
  gold: { tex: MINI2_ART.clawPrizeBear.key, value: 12, zone: 15, weight: 4, label: '金龍蝦' },
}
export const CLAW_TIME_MS = 40000  // fix-play-8: was 15000
const CLAW_SEG_MS = [40000, 36000, 32000] as const  // fix-play-8: was [15,12,10]s
const CLAW_SHAKE = [0, 8, 16] as const
const CLAW_X0 = 92
const CLAW_X1 = 548
const CLAW_RAIL_Y = 124
const CLAW_BELT_Y = 292
const CLAW_BOTTOM_Y = 262

export function clawGame(scene: Phaser.Scene, timeMs = CLAW_TIME_MS) {
  const twoP = scene.registry.get('playMode') === '2p'
  const ui = frame(scene, '舊機夾公仔', 0.4)
  const touch = isTouchDevice()
  ui.hint.setText(
    twoP
      ? 'P1：左右　P2：前後深度　攻擊落爪'
      : touch
        ? '左右移爪，上下調深度，攻擊落爪'
        : '←→ 左右　↑↓ 深度　攻擊鍵落爪',
  )
  for (const k of Object.values(CLAW_PRIZES)) if (scene.textures.exists(k.tex)) markHd(scene.textures.get(k.tex), 2)

  const clawBg = addMgBgCover(scene, MINI2_ART.clawBg.key, MINI2_ART.clawBg.url, -1)
  const clawDim = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 0.25).setOrigin(0)
  const g = scene.add.graphics()
  const gClaw = scene.add.graphics()
  const timeTxt = scene.add.text(GAME_W - 70, 76, '', { fontFamily: FONT_UI, fontSize: '14px', color: '#8ff0ff', stroke: '#06202a', strokeThickness: 3 }).setOrigin(1, 0.5)
  const coinTxt = scene.add.text(70, 76, '', { fontFamily: FONT_UI, fontSize: '14px', color: '#ffe08a', stroke: '#2a1408', strokeThickness: 3 }).setOrigin(0, 0.5)
  ui.root.add([clawBg, clawDim, g, gClaw, timeTxt, coinTxt])

  const pick = (): PrizeKind => {
    const total = Object.values(CLAW_PRIZES).reduce((a, p) => a + p.weight, 0)
    let r = Phaser.Math.FloatBetween(0, total)
    for (const [k, p] of Object.entries(CLAW_PRIZES)) {
      r -= p.weight
      if (r <= 0) return k as PrizeKind
    }
    return 'shrimp'
  }
  const belt: Prize[] = []
  const spawn = (x: number, kind: PrizeKind = pick()): Prize => {
    const def = CLAW_PRIZES[kind]
    const tex = scene.textures.exists(def.tex) ? def.tex : 'claw-lobster'
    const spr = scene.add.image(x, CLAW_BELT_Y, tex).setOrigin(0.5, 1).setDisplaySize(36, 40)
    if (kind === 'gold') spr.setTint(0xffd040)
    ui.root.add(spr)
    const speed = kind === 'gold' ? 82 : Phaser.Math.Between(26, 58)
    return { kind, spr, x, vx: (Phaser.Math.Between(0, 1) ? 1 : -1) * speed, zone: def.zone, value: def.value }
  }
  for (let i = 0; i < 5; i++) belt.push(spawn(CLAW_X0 + 20 + i * 92, i === 0 ? 'lobster' : pick()))

  let clawX = GAME_W / 2
  let clawY = CLAW_RAIL_Y + 8
  let depth = 0.5
  let state: 'idle' | 'down' | 'grab' | 'up' = 'idle'
  let stateT = 0
  let carried: Prize | null = null
  let seg = 1
  let left: number = CLAW_SEG_MS[0]!
  let shakeAmp: number = CLAW_SHAKE[0]!
  let segCaught = 0
  const segWins = [false, false, false]
  let finished = false
  let flip = 0
  const armedAt = scene.time.now + 450
  const res: ClawResult = { coins: 0, caught: 0, drops: 0, good: 0, total: 3 }
  let resolve!: (r: ClawResult) => void
  const done = new Promise<ClawResult>((r) => (resolve = r))
  const keys = new Set<string>()

  // mini-art-2 cabinet + head (fallback aw5 / procedural).
  const clawCab = scene.textures.exists(MINI2_ART.clawMachine.key)
    ? scene.add
        .image(GAME_W / 2, 200, MINI2_ART.clawMachine.key)
        .setDisplaySize(260, 310)
        .setOrigin(0.5, 0.5)
        .setAlpha(1)
    : scene.textures.exists('aw5-claw-machine')
      ? scene.add.image(GAME_W / 2, 200, 'aw5-claw-machine', 0).setDisplaySize(280, 220).setAlpha(0.92)
      : null
  if (clawCab) ui.root.addAt(clawCab, 2)
  const prizePile = scene.textures.exists(MINI2_ART.clawPrizePile.key)
    ? scene.add.image(GAME_W / 2, CLAW_BELT_Y + 6, MINI2_ART.clawPrizePile.key).setDisplaySize(180, 56).setOrigin(0.5, 1).setAlpha(0.95)
    : null
  if (prizePile) ui.root.add(prizePile)
  const hasHead = scene.textures.exists(MINI2_ART.clawHead.key)
  // Soft cover over painted mini-claw in machine art (behind live claw-head).
  const clawCover = hasHead
    ? scene.add.rectangle(GAME_W / 2, 128, 56, 40, 0x121018, 0.92)
    : null
  if (clawCover) ui.root.add(clawCover)
  const clawArm = hasHead
    ? scene.add.image(clawX, clawY, MINI2_ART.clawHead.key).setDisplaySize(44, 62).setOrigin(0.5, 0.12)
    : scene.textures.exists('aw5-claw-machine')
      ? scene.add.image(clawX, clawY, 'aw5-claw-machine', 1).setDisplaySize(40, 40)
      : null
  if (clawArm) ui.root.add(clawArm)
  const draw = () => {
    g.clear()
    if (!clawCab) {
      g.fillStyle(0x0a0818, 0.55).fillRect(58, 98, GAME_W - 116, 210)
      g.lineStyle(3, 0xff4fd8, 1).strokeRect(58, 98, GAME_W - 116, 210)
      g.lineStyle(1, 0x4ff0ff, 0.9).strokeRect(63, 103, GAME_W - 126, 200)
    }
    g.fillStyle(0x4ff0ff, 0.8).fillRect(70, CLAW_RAIL_Y - 4, GAME_W - 140, 3)
    g.fillStyle(0x1a1228, 1).fillRect(66, CLAW_BELT_Y, GAME_W - 132, 12)
    g.fillStyle(0xff4fd8, 0.55)
    for (let x = ((flip * 0.04) % 24) + 70; x < GAME_W - 70; x += 24) g.fillRect(x, CLAW_BELT_Y + 5, 12, 2)
    if (state === 'idle') {
      g.fillStyle(0x8ff0ff, 0.35)
      for (let y = clawY + 30; y < CLAW_BELT_Y; y += 8) g.fillRect(clawX - 1, y, 2, 4)
    }
  }
  const drawClaw = () => {
    gClaw.clear()
    if (clawArm) {
      clawArm.setPosition(clawX, clawY)
      const closed = state === 'grab' || state === 'up'
      // Open/close via scaleX (mini-art-2) — absolute each frame.
      if (hasHead) {
        clawArm.setScale(1, 1)
        clawArm.setDisplaySize(closed ? 28 : 42, 56)
      }
      gClaw.fillStyle(0xc8c8d8, 1).fillRect(clawX - 1, CLAW_RAIL_Y, 2, Math.max(4, clawY - CLAW_RAIL_Y - 12))
      return
    }
    gClaw.fillStyle(0x4ff0ff, 1).fillRect(clawX - 7, CLAW_RAIL_Y - 8, 14, 8)
    gClaw.fillStyle(0xc8c8d8, 1).fillRect(clawX - 1, CLAW_RAIL_Y, 2, clawY - CLAW_RAIL_Y)
    const closed = state === 'grab' || state === 'up'
    const spread = closed ? 5 : 13
    gClaw.fillStyle(0x1a1228, 1).fillRect(clawX - 8, clawY - 2, 16, 8)
    gClaw.fillStyle(0xe0e0f0, 1).fillRect(clawX - 6, clawY - 1, 12, 6)
    for (const sgn of [-1, 1]) {
      gClaw.fillStyle(0x1a1228, 1).fillRect(clawX + sgn * spread - 2, clawY + 4, 5, 22)
      gClaw.fillStyle(0xc8c8d8, 1).fillRect(clawX + sgn * spread - 1, clawY + 5, 3, 20)
      gClaw.fillStyle(0xc8c8d8, 1).fillRect(clawX + sgn * spread - (sgn > 0 ? 4 : -1), clawY + 22, 6, 3)
    }
  }
  const labelText = () => {
    timeTxt.setText(`${Math.ceil(Math.max(0, left) / 1000)} 秒`)
    coinTxt.setText(`◎ ${res.coins}`)
    const segLen = CLAW_SEG_MS[seg - 1] ?? timeMs
    ui.bar.width = 216 * Phaser.Math.Clamp(left / segLen, 0, 1)
  }

  const resolveGrab = () => {
    res.drops++
    let best: Prize | null = null
    let bestD = Infinity
    for (const p of belt) {
      const d = Math.abs(p.x - clawX)
      if (d <= p.zone && d < bestD) {
        best = p
        bestD = d
      }
    }
    if (best) {
      carried = best
      belt.splice(belt.indexOf(best), 1)
      res.caught++
      segCaught++
      SFX.coin()
      buzz(HAPTIC.power)
    } else {
      SFX.blip(200)
      buzz(30)
      floatText(scene, clawX, CLAW_BOTTOM_Y - 30, '落空', '#ff8a6a', { size: 13, dur: 600 })
    }
  }
  const banked = () => {
    if (!carried) return
    const p = carried
    carried = null
    res.coins += p.value
    SFX.sparkle()
    floatText(scene, clawX, CLAW_RAIL_Y + 30, `${CLAW_PRIZES[p.kind].label} ＋${p.value}`, p.kind === 'gold' ? '#ffe040' : '#ffd8a0', { size: p.value >= 6 ? 16 : 13, dur: 900 })
    p.spr.destroy()
    belt.push(spawn(Phaser.Math.Between(0, 1) ? CLAW_X0 + 4 : CLAW_X1 - 4))
  }
  const drop = () => {
    if (finished || pause.frozen() || state !== 'idle' || scene.time.now < armedAt || left <= 0) return
    state = 'down'
    stateT = 0
    SFX.blip(520)
  }

  const tick = (_t: number, dt: number) => {
    if (finished) return
    if (pause.frozen()) return
    flip += dt
    if (scene.time.now >= armedAt) left -= dt
    // Prizes ride the belt and bounce at the ends, so the drop has to be timed.
    for (const p of belt) {
      p.x += p.vx * (dt / 1000)
      if (p.x < CLAW_X0 - 10) {
        p.x = CLAW_X0 - 10
        p.vx = Math.abs(p.vx)
      } else if (p.x > CLAW_X1 + 10) {
        p.x = CLAW_X1 + 10
        p.vx = -Math.abs(p.vx)
      }
      p.spr.setPosition(p.x, CLAW_BELT_Y)
    }
    stateT += dt
    if (state === 'idle') {
      const l = keys.has('ArrowLeft') || keys.has('KeyA') || TouchInput.isDown('left')
      const r = keys.has('ArrowRight') || keys.has('KeyD') || TouchInput.isDown('right')
      const up = keys.has('ArrowUp') || keys.has('KeyW') || TouchInput.isDown('up')
      const dn = keys.has('ArrowDown') || keys.has('KeyS') || TouchInput.isDown('down')
      const lOn = l || TouchInput.isDown('left')
      const rOn = r || TouchInput.isDown('right')
      const upOn = up || TouchInput.isDown('up')
      const dnOn = dn || TouchInput.isDown('down')
      clawX = Phaser.Math.Clamp(
        clawX + ((rOn ? 1 : 0) - (lOn ? 1 : 0)) * 190 * (dt / 1000) + (shakeAmp ? (Math.random() - 0.5) * shakeAmp * 0.08 : 0),
        CLAW_X0,
        CLAW_X1,
      )
      depth = Phaser.Math.Clamp(depth + ((dnOn ? 1 : 0) - (upOn ? 1 : 0)) * (dt / 900), 0.15, 0.95)
      clawY = CLAW_RAIL_Y + 8 + depth * 18
      if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump')) drop()
      // controls-3p-1: 2P 第二手掣 B＝落爪
      if (twoP) {
        const p2 = p2Pad()
        const b2 = btn(p2, 1)
        if (b2 && !prevP2Drop) drop()
        prevP2Drop = b2
      } else {
        prevP2Drop = false
      }
      if (left <= 0) {
        segWins[seg - 1] = segCaught > 0
        if (seg >= 3) return finish()
        seg++
        void showSegmentBanner(scene, seg as 1 | 2 | 3)
        left = CLAW_SEG_MS[seg - 1] ?? 10000
        shakeAmp = CLAW_SHAKE[seg - 1] ?? 16
        segCaught = 0
      }
    } else if (state === 'down') {
      clawY = CLAW_RAIL_Y + 8 + (CLAW_BOTTOM_Y - CLAW_RAIL_Y - 8) * Math.min(1, stateT / 430)
      if (stateT >= 430) {
        state = 'grab'
        stateT = 0
        resolveGrab()
      }
    } else if (state === 'grab') {
      if (stateT >= 190) {
        state = 'up'
        stateT = 0
      }
    } else {
      clawY = CLAW_BOTTOM_Y - (CLAW_BOTTOM_Y - CLAW_RAIL_Y - 8) * Math.min(1, stateT / 430)
      if (stateT >= 430) {
        banked()
        state = 'idle'
        stateT = 0
      }
    }
    if (carried) carried.spr.setPosition(clawX, clawY + 26 + carried.spr.displayHeight * 0.3)
    draw()
    drawClaw()
    labelText()
  }
  let prevP2Drop = false
  const onKeyDown = (e: KeyboardEvent) => {
    if (pause.frozen()) return
    keys.add(e.code)
    // controls-3p-1: Z／Space／J 落爪；2P 亦可用 Period
    if (['Space', 'KeyF', 'KeyJ', 'KeyK', 'KeyZ', 'Period'].includes(e.code) && !e.repeat) drop()
  }
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code)
  scene.input.keyboard?.on('keydown', onKeyDown)
  scene.input.keyboard?.on('keyup', onKeyUp)
  scene.events.on('update', tick)

  let gone = false
  const destroy = () => {
    if (gone) return
    gone = true
    finished = true
    try {
      pause.destroy()
    } catch {
      /* */
    }
    scene.events.off('update', tick)
    scene.input.keyboard?.off('keydown', onKeyDown)
    scene.input.keyboard?.off('keyup', onKeyUp)
    ui.root.destroy(true)
    resolve(res)
  }
  const finish = () => {
    finished = true
    segWins[seg - 1] = segWins[seg - 1] || segCaught > 0
    res.good = segWins.filter(Boolean).length
    res.total = 3
    const graded = finishRound({ good: res.good!, total: res.total! }, 'aim', 'claw')
    res.grade = graded.grade
    res.medalId = graded.medalId
    ui.bar.width = 0
    timeTxt.setText('時間到！')
    ui.title.setText(res.coins >= 20 ? '大豐收！' : res.caught > 0 ? `夾到 ${res.caught} 隻` : '下次再試過')
    SFX.sparkle()
    scene.time.delayedCall(900, destroy)
  }
  draw()
  drawClaw()
  labelText()
  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      res.good = 0
      destroy()
    },
    onRestart: () => {
      seg = 1
      res.good = 0
      res.caught = 0
      res.coins = 0
      finished = false
      left = CLAW_SEG_MS[0]!
      shakeAmp = CLAW_SHAKE[0]!
      segCaught = 0
      segWins[0] = false
      segWins[1] = false
      segWins[2] = false
      state = 'idle'
      draw()
      drawClaw()
      labelText()
    },
    onHowto: () =>
      showPauseHowto(scene, '舊機夾公仔', [
        '←→ 移爪　↑↓ 調深度',
        '攻擊鍵落爪夾獎品',
        '三段時間內盡量夾',
      ]),
  })
  return {
    done,
    destroy,
    /** Read-only view for tests. */
    debug: () => ({ clawX, clawY, state, left, belt: belt.map((p) => ({ kind: p.kind, x: p.x, vx: p.vx, zone: p.zone })), res: { ...res }, carried: carried?.kind ?? null }),
    /** Test hook: move the claw to x. */
    setClawX: (x: number) => {
      clawX = Phaser.Math.Clamp(x, CLAW_X0, CLAW_X1)
    },
    drop,
  }
}
