import { GAME_W, GAME_H } from './display'
import Phaser from 'phaser'
import { unlockAudio, playSong, SFX } from './audio'
import { mountMuteButton } from './muteButton'
import { loadScores } from './score'
import { c2Cleared, maxStage, migrateC3Progress } from './progress'
import { stageTitle } from './stageNames'
import { markHd, STORY_RES } from './heroAnims'
import { c2Enabled, c3Enabled } from './c2Gate'
import { getRun, iconFor, needsStartChoice, restartWarning, resumeMain, startNewRun, startSideTrip } from './run'

/** Published stages only. C2-1 is a separate new-game entry, not permission to skip C1. */
const LAST_STAGE = 5
function pickableStages(): number[] {
  const stages = Array.from({ length: Math.min(LAST_STAGE, maxStage()) }, (_, i) => i + 1)
  if (c2Enabled()) stages.push(6)
  if (c2Enabled() && (maxStage() >= 7 || (getRun()?.nextStage ?? 0) >= 7)) stages.push(7)
  if (c3Enabled() && (maxStage() >= 8 || (getRun()?.nextStage ?? 0) >= 8)) stages.push(8)
  if (c3Enabled() && (maxStage() >= 9 || (getRun()?.nextStage ?? 0) >= 9)) stages.push(9)
  if (c3Enabled() && (maxStage() >= 10 || (getRun()?.nextStage ?? 0) >= 10)) stages.push(10)
  return stages
}
function pickable(): number { return Math.max(...pickableStages()) }
import { TouchInput } from './touchInput'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { buildStampLabel } from './version'

type Mode = '1p' | '2p'
type SoloCast = 'boy' | 'girl'
type CastId = 'boy' | 'girl' | 'bear'
type MenuChoice = { mode: Mode; solo?: SoloCast; text: string; info: string; lit: CastId[] }

/** Where each hero stands in the cover still (art-src/story/cover.png, 640×360). */
const CAST_BOX: Record<CastId, { x: number; y: number; w: number; h: number }> = {
  boy: { x: 136, y: 78, w: 124, h: 248 },
  girl: { x: 256, y: 82, w: 108, h: 246 },
  bear: { x: 390, y: 136, w: 108, h: 188 },
}

/** ui-kit-1: unselected cast tint / alpha (噗噗 never dims). */
const CAST_DIM_TINT = 0x555555
const CAST_DIM_ALPHA = 0.7
const CAST_DIM_MS = 150

const PLAQUE_W = 148
const PLAQUE_H = 28

/**
 * Character select over the cover illustration: the chosen heroes stay lit,
 * the others sink into shadow; three lacquered plaques along the bottom.
 */
export class MainMenuScene extends Phaser.Scene {
  private cursor = 0
  private choices: MenuChoice[] = []
  private plaques: {
    bg: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle
    label: Phaser.GameObjects.Text
    x: number
  }[] = []
  private shade: Partial<Record<CastId, Phaser.GameObjects.Image>> = {}
  private info!: Phaser.GameObjects.Text
  private arrows: Phaser.GameObjects.Text[] = []
  private arrowBox!: Phaser.GameObjects.Container
  /** Ignore Enter/Space/click-start until this time — same key that left the previous screen. */
  private inputReadyAt = 0
  private starting = false
  /** Start stage (2 only once stage 1 has been cleared in this browser). */
  private stageSel = 1
  private stageText: Phaser.GameObjects.Text | null = null
  private stageRedrawBox: (() => void) | null = null
  private continentButtons: Array<{ stage: number; bg: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }> = []
  private startDialog: { root: Phaser.GameObjects.Container; choices: Array<{ label: Phaser.GameObjects.Text; action: () => void }>; selected: number } | null = null
  /** Secret code progress (↑↑↓↓←→←→BA). */
  private code: string[] = []

  constructor() {
    super('menu')
  }

  create() {
    const width = GAME_W
    const height = GAME_H
    this.cameras.main.setBackgroundColor('#000000')
    this.cameras.main.fadeIn(300, 0, 0, 0)
    this.cursor = 0
    this.starting = false
    this.plaques = []
    this.arrows = []
    this.shade = {}
    this.registry.set('leavingToMenu', false)
    this.inputReadyAt = this.time.now + 450
    migrateC3Progress()
    const savedStage = getRun()?.nextStage
    this.stageSel = savedStage && pickableStages().includes(savedStage) ? savedStage : savedStage && savedStage > 7 && !c3Enabled() ? 7 : savedStage && savedStage > 10 && c3Enabled() ? 10 : savedStage && savedStage > 9 && c3Enabled() ? 9 : savedStage && savedStage > 8 && c3Enabled() ? 8 : Math.min(maxStage(), LAST_STAGE)
    this.stageText = null
    this.stageRedrawBox = null
    this.continentButtons = []
    this.startDialog = null
    this.code = []

    // lit: selected heroes; 噗噗 (bear) always stays lit (ui-kit-1).
    this.choices = [
      { mode: '1p', solo: 'boy', text: '單人・倫寶', info: '倫寶：遠距離射三文魚子　食金鮭升級散射', lit: ['boy', 'bear'] },
      { mode: '1p', solo: 'girl', text: '單人・琪寶寶', info: '琪寶寶：近身劍擊三連斬　背上扇可以乘風', lit: ['girl', 'bear'] },
      { mode: '2p', text: '雙人合作', info: '兩個人一齊玩：倫寶（WASD）＋琪寶寶（方向鍵）', lit: ['boy', 'girl', 'bear'] },
    ]

    this.buildBackdrop(width, height)
    this.buildTitle(width)
    this.buildPlaques(width, height)
    this.buildScores(width)
    this.buildStagePicker(width)
    this.buildContinentPicker(width)
    this.buildEndingEntry()
    this.buildPracticeEntry()
    this.wireInput()
    // ui-kit-1 G: no combat / pause pads on main menu (options stay pointer-tappable).
    // polish-2: mute hit is 40×40 centered — keep whole control ≥8px from screen edges.
    // Icon-sound art has a circular frame; nudge further in so the ring is never clipped.
    mountMuteButton(this, 36, 36)
    // ui-kit-1: version stamp bottom-left, clear of mode plaques + phone d-pad.
    this.add
      .text(8, height - 118, buildStampLabel(), {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#ffffff',
        stroke: '#1a1008',
        strokeThickness: 3,
      })
      .setOrigin(0, 1)
      .setDepth(30)
    this.refresh(true)
  }

  update() {
    if (this.startDialog) {
      if (TouchInput.justPressed('up') || TouchInput.justPressed('left')) this.moveStartDialog(-1)
      if (TouchInput.justPressed('down') || TouchInput.justPressed('right')) this.moveStartDialog(1)
      if (TouchInput.justPressed('start') || TouchInput.justPressed('jump') || TouchInput.justPressed('attack')) this.activateStartDialog()
      return
    }
    if (TouchInput.justPressed('up')) this.onUp()
    if (TouchInput.justPressed('down')) this.onDown()
    if (TouchInput.justPressed('left')) this.onLeft()
    if (TouchInput.justPressed('right')) this.onRight()
    const b = TouchInput.justPressed('attack')
    const a = TouchInput.justPressed('jump')
    if (b && this.feedCode('B')) return
    if (a && this.feedCode('A')) return
    if (TouchInput.justPressed('start') || a || b) this.confirmStart()
  }

  private onUp() {
    if (this.startDialog) return this.moveStartDialog(-1)
    this.feedCode('U')
    if (pickable() >= 2) this.toggleStage(-1)
    else this.move(-1)
  }
  private onDown() {
    if (this.startDialog) return this.moveStartDialog(1)
    this.feedCode('D')
    if (pickable() >= 2) this.toggleStage(1)
    else this.move(1)
  }
  private onLeft() {
    if (this.startDialog) return this.moveStartDialog(-1)
    this.feedCode('L')
    this.move(-1)
  }
  private onRight() {
    if (this.startDialog) return this.moveStartDialog(1)
    this.feedCode('R')
    this.move(1)
  }

  /** ↑↑↓↓←→←→BA → 秘技: 金鮭 Lv3 from the start and unlimited 絕招. Returns true when it fires. */
  private feedCode(sym: string): boolean {
    const SEQ = ['U', 'U', 'D', 'D', 'L', 'R', 'L', 'R', 'B', 'A']
    this.code.push(sym)
    if (this.code.length > SEQ.length) this.code.shift()
    if (this.code.join() !== SEQ.join()) return false
    this.code = []
    const on = !this.registry.get('cheat')
    this.registry.set('cheat', on)
    SFX.powerUp()
    SFX.sparkle()
    this.cameras.main.flash(300, 255, 230, 140)
    const t = this.add
      .text(GAME_W / 2, 120, on ? '★ 秘技成功！金鮭滿級・無限絕招 ★' : '秘技已關閉', {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#ffe08a',
        stroke: '#1a0e06',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
    this.tweens.add({ targets: t, y: 108, alpha: 0, delay: 1600, duration: 600, onComplete: () => t.destroy() })
    this.inputReadyAt = this.time.now + 300
    return true
  }

  /** "從 第一關 / 第二關 開始" — only shown once stage 1 has been cleared. */
  private buildStagePicker(width: number) {
    if (pickable() < 2) return
    // Alan: make this read clearly as "continue / load progress" rather than
    // an unlabelled stage-picker a returning player might not recognise as
    // their save. The pill below still works the same way (◀▶ cycles every
    // unlocked stage) — this just names what it is.
    this.add
      .text(width / 2, 94, '── 讀取進度 ──', { fontFamily: FONT_UI, fontSize: '9px', color: '#e8d8b0', stroke: '#1a0e06', strokeThickness: 2 })
      .setOrigin(0.5)
      .setAlpha(0.85)
    // Gold-bordered pill (matches the plaques below) so this reads as a real,
    // clickable control rather than a caption easy to miss.
    const y = 112
    const box = this.add.graphics()
    const label = this.add
      .text(width / 2, y, '', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        color: '#ffe9a8',
        stroke: '#1a0e06',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
    const redraw = () => {
      const w = Math.ceil(label.width) + 28
      box.clear()
      box.fillStyle(0x1c120c, 0.92).fillRoundedRect(Math.round(width / 2 - w / 2), y - 12, w, 24, 6)
      box.lineStyle(2, 0xc8902a, 1).strokeRoundedRect(Math.round(width / 2 - w / 2), y - 12, w, 24, 6)
    }
    label.on('pointerdown', () => this.toggleStage(1))
    this.stageText = label
    this.stageRedrawBox = redraw
    // Draws under the text but was created after it — fix the order.
    box.setDepth(label.depth - 1)
    this.drawStage()
    // Briefly pulse on first appearance so a returning player notices there's
    // a stage choice now, not just the character picker.
    this.tweens.add({ targets: [box, label], scale: { from: 1.12, to: 1 }, duration: 260, ease: 'Back.out' })
  }

  private drawStage() {
    const name = stageTitle(this.stageSel)
    const icon = iconFor(this.stageSel)
    this.stageText?.setText(`◀ ${icon} ${icon === '✅' ? '繼續' : '選關'}：${name} ▶`)
    this.stageRedrawBox?.()
    this.drawContinents()
  }

  private toggleStage(dir: 1 | -1) {
    const stages = pickableStages()
    if (stages.length < 2) return
    const index = stages.indexOf(this.stageSel)
    this.stageSel = stages[(index + dir + stages.length) % stages.length]!
    SFX.blip(520)
    this.drawStage()
  }

  /** First-release continent entry is public. */
  private buildContinentPicker(width: number) {
    const available = c2Enabled() ? [1, 6] : [1]
    available.forEach((stage, i) => {
      const x = available.length === 1 ? width / 2 : width / 2 + (i === 0 ? -62 : 62)
      const bg = this.add.rectangle(x, 143, 112, 28, 0x241810, 0.94)
        .setStrokeStyle(2, 0x8a7048).setInteractive({ useHandCursor: true })
      const label = this.add.text(x, 143, stage === 1 ? '1 大陸1' : '2 大陸2', {
        fontFamily: FONT_UI, fontSize: '13px', color: '#ffe9a8', stroke: '#1a0e06', strokeThickness: 2,
      }).setOrigin(0.5)
      bg.on('pointerdown', () => this.chooseContinent(stage))
      this.continentButtons.push({ stage, bg, label })
    })
    this.drawContinents()
  }

  private drawContinents() {
    for (const b of this.continentButtons) {
      const selected = b.stage === 1 ? this.stageSel < 6 : this.stageSel >= 6
      b.bg.setFillStyle(selected ? 0x5a341b : 0x241810, 0.94)
      b.bg.setStrokeStyle(2, selected ? 0xffd76a : 0x8a7048)
      b.label.setColor(selected ? '#fff2d0' : '#cdbb9c')
    }
  }

  private chooseContinent(stage: number) {
    if (this.starting || this.startDialog || this.time.now < this.inputReadyAt || (stage === 6 && !c2Enabled())) return
    // Continent 2: if the main run is already waiting on ST-07, land on 7 — not always 6.
    if (stage === 6) {
      const next = getRun()?.nextStage ?? 0
      this.stageSel =
        next >= 10 && pickableStages().includes(10)
          ? 10
          : next >= 9 && pickableStages().includes(9)
            ? 9
            : next >= 8 && pickableStages().includes(8)
              ? 8
              : next >= 7 && pickableStages().includes(7)
                ? 7
                : 6
    } else {
      this.stageSel = stage
    }
    SFX.blip(520)
    this.drawStage()
  }

  private buildEndingEntry() {
    const unlocked = c2Cleared()
    const x = 96
    const bg = this.add.rectangle(x, 143, 158, 28, unlocked ? 0x4a2a14 : 0x282828, 0.94)
      .setStrokeStyle(2, unlocked ? 0xc8902a : 0x696969)
    const label = this.add.text(x, 143, unlocked ? '重溫快樂結局 [R]' : '重溫快樂結局（鎖住）', {
      fontFamily: FONT_UI, fontSize: '11px', color: unlocked ? '#ffe9a8' : '#aaaaaa', stroke: '#1a0e06', strokeThickness: 2,
    }).setOrigin(0.5)
    if (unlocked) bg.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openEnding())
    label.setAlpha(unlocked ? 1 : 0.7)
  }

  private openEnding() {
    if (this.starting || this.startDialog || this.time.now < this.inputReadyAt || !c2Cleared()) return
    this.starting = true
    unlockAudio()
    this.scene.start('ending-c2')
  }

  /** fix-play-7: 「小遊戲練習」 entry. */
  private buildPracticeEntry() {
    const x = GAME_W - 96
    const bg = this.add
      .rectangle(x, 143, 158, 28, 0x2a4a28, 0.94)
      .setStrokeStyle(2, 0x8ad070)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openPractice())
    this.add
      .text(x, 143, '小遊戲練習 [P]', {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#d8ffc0',
        stroke: '#1a0e06',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
    void bg
  }

  private openPractice() {
    if (this.starting || this.startDialog || this.time.now < this.inputReadyAt) return
    this.starting = true
    unlockAudio()
    this.scene.start('practice')
  }

  private buildBackdrop(width: number, height: number) {
    if (!this.textures.exists('story-cover')) {
      this.add.rectangle(width / 2, height / 2, width, height, 0x2a3a18)
      return
    }
    this.add.image(width / 2, height / 2, 'story-cover')
    for (const id of Object.keys(CAST_BOX) as CastId[]) {
      // 噗噗 never dims — skip shade bake.
      if (id === 'bear') continue
      const key = `menu-shade-${id}`
      this.bakeShade(key, CAST_BOX[id])
      if (this.textures.exists(key)) {
        this.shade[id] = this.add
          .image(width / 2, height / 2, key)
          .setAlpha(0)
          .setTint(CAST_DIM_TINT)
          .setDepth(5)
      }
    }
    // Dark band top (logo) and bottom (plaques) so text stays readable.
    const g = this.add.graphics()
    for (let i = 0; i < 20; i++) {
      g.fillStyle(0x0c0804, 0.6 * (1 - i / 20))
      g.fillRect(0, i * 5, width, 5)
      g.fillStyle(0x0c0804, 0.7 * (1 - i / 20))
      g.fillRect(0, height - (i + 1) * 3, width, 3)
    }
    // Light motes drifting in the sunbeam.
    for (let i = 0; i < 16; i++) {
      const m = this.add.circle(Phaser.Math.Between(140, 500), Phaser.Math.Between(110, 300), 1, 0xfff0b0, 0.8)
      this.tweens.add({
        targets: m,
        y: m.y - Phaser.Math.Between(30, 70),
        alpha: { from: 0, to: 0.9 },
        duration: Phaser.Math.Between(2600, 4200),
        delay: i * 180,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      })
    }
  }

  /**
   * Full-screen cover copy, darkened to ~tint 0x555555, feathered to one hero box.
   * Pixel bake (no CSS filter) so Canvas/WebGL both show the dim.
   */
  private bakeShade(key: string, box: { x: number; y: number; w: number; h: number }) {
    if (this.textures.exists(key)) this.textures.remove(key)
    const src = this.textures.get('story-cover').getSourceImage() as HTMLImageElement | HTMLCanvasElement
    const W = GAME_W * STORY_RES
    const H = GAME_H * STORY_RES
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(src, 0, 0, W, H)
    const img = ctx.getImageData(0, 0, W, H)
    const d = img.data
    // Mix toward 0x555555 (~0.45 brightness grey) so unselected cast reads dim.
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]!
      const g = d[i + 1]!
      const b = d[i + 2]!
      const lum = 0.299 * r + 0.587 * g + 0.114 * b
      const grey = lum * 0.42
      d[i] = Math.round(grey * 0.55 + 0x55 * 0.45)
      d[i + 1] = Math.round(grey * 0.55 + 0x55 * 0.45)
      d[i + 2] = Math.round(grey * 0.55 + 0x55 * 0.45)
    }
    ctx.putImageData(img, 0, 0)
    // Soft elliptical mask (hard fill → blur → destination-in).
    const hard = document.createElement('canvas')
    hard.width = W
    hard.height = H
    const hc = hard.getContext('2d')!
    hc.fillStyle = '#fff'
    hc.beginPath()
    hc.ellipse(
      (box.x + box.w / 2) * STORY_RES,
      (box.y + box.h / 2) * STORY_RES,
      (box.w / 2 + 6) * STORY_RES,
      (box.h / 2 + 14) * STORY_RES,
      0,
      0,
      Math.PI * 2,
    )
    hc.fill()
    const m = document.createElement('canvas')
    m.width = W
    m.height = H
    const mc = m.getContext('2d')!
    mc.imageSmoothingEnabled = true
    mc.filter = `blur(${4 * STORY_RES}px)`
    mc.drawImage(hard, 0, 0)
    mc.filter = 'none'
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(m, 0, 0)
    markHd(this.textures.addCanvas(key, c)!, STORY_RES)
  }

  private buildTitle(width: number) {
    // ui-kit review 1a: plaque as logo backdrop only (depth below text).
    if (this.textures.exists('ui2-title-plaque')) {
      this.add
        .image(width / 2, 30, 'ui2-title-plaque')
        .setDisplaySize(268, 42)
        .setOrigin(0.5)
        .setDepth(10)
      this.textures.get('ui2-title-plaque').setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
    this.add
      .text(width / 2 + 2, 30 + 2, '鮭鮭熊', { fontFamily: FONT_TITLE, fontSize: '34px', color: '#5a1808' })
      .setOrigin(0.5)
      .setDepth(20)
    const logo = this.add
      .text(width / 2, 30, '鮭鮭熊', {
        fontFamily: FONT_TITLE,
        fontSize: '34px',
        color: '#ffd76a',
        stroke: '#3a1408',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(21)
    this.tweens.add({ targets: logo, y: 28, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
    this.add
      .text(width / 2, 58, '— 揀角色 —', { fontFamily: FONT_UI, fontSize: '10px', color: '#fff2d0', stroke: '#1a0e06', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(21)
    this.info = this.add
      .text(width / 2, 78, '', { fontFamily: FONT_UI, fontSize: '11px', color: '#fff2d0', stroke: '#1a0e06', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(21)
  }

  private buildPlaques(width: number, height: number) {
    const y = height - 28
    const gap = 178
    const hasSel = this.textures.exists('ui2-btn-selected')
    const hasNorm = this.textures.exists('ui2-btn-normal')
    this.choices.forEach((c, i) => {
      const x = width / 2 + (i - 1) * gap
      const bg = hasNorm
        ? this.add
            .image(x, y, 'ui2-btn-normal')
            .setDisplaySize(PLAQUE_W, PLAQUE_H)
            .setDepth(20)
        : this.add
            .rectangle(x, y, PLAQUE_W, PLAQUE_H, 0x4a2a14, 1)
            .setStrokeStyle(2, 0xc8902a)
            .setDepth(20)
      void hasSel
      const label = this.add
        .text(x, y, c.text, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          color: '#fff',
          stroke: '#1a0e06',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setDepth(21)
      const hit = this.add.zone(x, y, PLAQUE_W, PLAQUE_H + 6).setInteractive({ useHandCursor: true }).setDepth(22)
      hit.on('pointerover', () => {
        if (this.cursor !== i) {
          this.cursor = i
          this.refresh()
        }
      })
      hit.on('pointerdown', () => {
        unlockAudio()
        this.cursor = i
        this.refresh()
        this.confirmStart()
      })
      this.plaques.push({ bg, label, x })
    })
    // Bouncing arrows either side of the chosen plaque (children of a box that follows the cursor).
    this.arrowBox = this.add.container(0, y).setDepth(23)
    for (const dir of [-1, 1]) {
      // Alan: arrow sat right on top of the plaque text — pushed out further (10 → 17px).
      const a = this.add
        .text(dir * (PLAQUE_W / 2 + 17), 0, dir < 0 ? '▶' : '◀', {
          fontFamily: FONT_UI,
          fontSize: '11px',
          color: '#ffd76a',
          stroke: '#1a0e06',
          strokeThickness: 2,
        })
        .setOrigin(0.5)
      this.arrowBox.add(a)
      this.tweens.add({ targets: a, x: `+=${-dir * 3}`, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
      this.arrows.push(a)
    }
    this.add
      .text(width / 2, height - 6, '←→ 揀　Enter／F／手掣 A 開始', {
        fontFamily: FONT_UI,
        fontSize: '9px',
        color: '#e8d8b0',
      })
      .setOrigin(0.5, 1)
      .setAlpha(0.8)
      .setDepth(20)
  }

  private buildScores(width: number) {
    const scores = loadScores()
    if (scores.length === 0) return
    const lines = scores
      .slice(0, 3)
      .map((s, i) => `${i + 1}. ${s.score}分 ${s.timeSec.toFixed(0)}秒 ${s.mode === '1p' ? '單' : '雙'}`)
      .join('\n')
    this.add
      .text(width - 8, 8, `★ 最佳紀錄\n${lines}`, {
        fontFamily: FONT_UI,
        fontSize: '9px',
        color: '#f7e7c0',
        backgroundColor: '#1c120ccc',
        padding: { x: 6, y: 4 },
        align: 'left',
      })
      .setOrigin(1, 0)
  }

  private drawPlaque(i: number, on: boolean) {
    const p = this.plaques[i]
    if (!p) return
    const { bg } = p
    // ui-kit-1: selected → btn-selected; unselected → btn-normal @ alpha 0.6.
    if (bg instanceof Phaser.GameObjects.Image) {
      const key = on
        ? this.textures.exists('ui2-btn-selected')
          ? 'ui2-btn-selected'
          : 'ui2-btn-normal'
        : this.textures.exists('ui2-btn-normal')
          ? 'ui2-btn-normal'
          : 'ui2-btn-selected'
      if (this.textures.exists(key)) bg.setTexture(key).setDisplaySize(PLAQUE_W, PLAQUE_H)
      bg.setAlpha(on ? 1 : 0.6)
    } else if (bg instanceof Phaser.GameObjects.Rectangle) {
      bg.setFillStyle(on ? 0x4a2a14 : 0x241810, on ? 1 : 0.6)
      bg.setStrokeStyle(2, on ? 0xffe08a : 0x5a4020)
      bg.setAlpha(on ? 1 : 0.6)
    }
    p.label.setColor(on ? '#ffe9a8' : '#9a8a78')
    p.label.setAlpha(on ? 1 : 0.6)
  }

  private move(d: number) {
    unlockAudio()
    playSong('title')
    this.cursor = (this.cursor + this.choices.length + d) % this.choices.length
    SFX.blip(660)
    this.refresh()
  }

  private wireInput() {
    const kb = this.input.keyboard!
    const onStart = (e: KeyboardEvent) => { if (!e.repeat) this.confirmStart() }
    const map: [string, (e: KeyboardEvent) => void][] = [
      ['keydown-UP', () => this.onUp()],
      ['keydown-W', () => this.onUp()],
      ['keydown-DOWN', () => this.onDown()],
      ['keydown-S', () => this.onDown()],
      ['keydown-LEFT', () => this.onLeft()],
      ['keydown-RIGHT', () => this.onRight()],
      ['keydown-D', () => this.onRight()],
      // A is also "left" (WASD) — but as the last key of the code it fires the secret instead.
      ['keydown-A', () => (this.startDialog ? this.moveStartDialog(-1) : this.feedCode('A') ? undefined : this.move(-1))],
      ['keydown-B', () => void this.feedCode('B')],
      ['keydown-ONE', () => this.chooseContinent(1)],
      ['keydown-TWO', () => this.chooseContinent(6)],
      ['keydown-R', () => this.openEnding()],
      ['keydown-P', () => this.openPractice()],
      ['keydown-ENTER', onStart],
      ['keydown-SPACE', onStart],
      ['keydown-F', onStart],
      ['keydown-J', onStart],
      ['keydown-ESC', () => this.closeStartDialog()],
    ]
    for (const [ev, fn] of map) kb.on(ev, fn)
    this.events.once('shutdown', () => {
      for (const [ev, fn] of map) kb?.off(ev, fn)
    })
    kb.once('keydown', () => {
      unlockAudio()
      playSong('title')
    })
    this.input.once('pointerdown', () => {
      unlockAudio()
      playSong('title')
    })
  }

  private refresh(instant = false) {
    const choice = this.choices[this.cursor]
    if (!choice) return
    this.plaques.forEach((_, i) => this.drawPlaque(i, i === this.cursor))
    const p = this.plaques[this.cursor]
    if (p) {
      this.arrowBox.setX(p.x)
      this.tweens.add({ targets: p.label, scale: { from: 1.15, to: 1 }, duration: 160, ease: 'Back.out' })
    }
    this.info.setText(choice.info)
    // ui-kit-1: dim unselected cast (tint 0x555555 @ alpha 0.7); 噗噗 has no shade.
    for (const id of Object.keys(CAST_BOX) as CastId[]) {
      const img = this.shade[id]
      if (!img) continue
      const dim = !choice.lit.includes(id)
      const alpha = dim ? CAST_DIM_ALPHA : 0
      img.setTint(CAST_DIM_TINT)
      this.tweens.killTweensOf(img)
      if (instant) img.setAlpha(alpha)
      else this.tweens.add({ targets: img, alpha, duration: CAST_DIM_MS, ease: 'Sine.out' })
    }
  }

  private confirmStart() {
    if (this.starting) return
    if (this.time.now < this.inputReadyAt) return
    if (this.startDialog) return this.activateStartDialog()
    const choice = this.choices[this.cursor]
    if (!choice) return
    if (this.stageSel === 1 || this.stageSel === 6) {
      if (needsStartChoice()) this.openStartDialog(choice)
      else this.begin(choice, 'baseline')
      return
    }
    const current = getRun()
    if (current && current.nextStage === this.stageSel) this.begin(choice, 'continue')
    else this.begin(choice, 'side')
  }

  private openStartDialog(choice: MenuChoice) {
    const stage = this.stageSel as 1 | 6
    const warning = restartWarning(stage)
    const root = this.add.container(0, 0).setDepth(1000)
    const cover = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.75).setInteractive()
    cover.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e?.stopPropagation?.())
    root.add(cover)
    root.add(this.add.rectangle(GAME_W / 2, GAME_H / 2, 360, 190, 0x241810, 0.98).setStrokeStyle(2, 0xc8902a))
    root.add(this.add.text(GAME_W / 2, GAME_H / 2 - 76, '開新局：帶唔帶之前嘅裝備同成長？', { fontFamily: FONT_UI, fontSize: '13px', color: '#ffe9a8' }).setOrigin(0.5))
    if (warning) root.add(this.add.text(GAME_W / 2, GAME_H / 2 - 60, warning, { fontFamily: FONT_UI, fontSize: '11px', color: '#ffba99' }).setOrigin(0.5))
    const items: Array<{ text: string; action: () => void }> = []
    if (getRun()?.nextStage === stage) items.push({ text: '✅ 繼續本局', action: () => this.begin(choice, 'continue') })
    items.push({ text: '⚪ 開新局：帶', action: () => this.begin(choice, 'carry') })
    items.push({ text: '⚪ 開新局：唔帶', action: () => this.begin(choice, 'baseline') })
    items.push({ text: '取消', action: () => this.closeStartDialog() })
    const choices = items.map((item, i) => {
      const y = GAME_H / 2 - (warning ? 40 : 48) + i * 31
      const bg = this.add.rectangle(GAME_W / 2, y, 300, 27, 0x4a2a14, 1).setStrokeStyle(1, 0xc8902a).setInteractive({ useHandCursor: true })
      const label = this.add.text(GAME_W / 2, y, item.text, { fontFamily: FONT_UI, fontSize: '13px', color: '#ffe9a8' }).setOrigin(0.5)
      bg.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e?.stopPropagation?.()
        this.startDialog!.selected = i
        this.activateStartDialog()
      })
      root.add([bg, label])
      return { label, action: item.action }
    })
    this.startDialog = { root, choices, selected: choices.length - 1 }
    this.drawStartDialog()
    this.inputReadyAt = this.time.now + 250
  }

  private drawStartDialog() {
    this.startDialog?.choices.forEach((c, i) => c.label.setColor(i === this.startDialog?.selected ? '#ffffff' : '#cdbb9c'))
  }
  private moveStartDialog(dir: number) {
    const d = this.startDialog
    if (!d) return
    d.selected = (d.selected + dir + d.choices.length) % d.choices.length
    SFX.blip(520)
    this.drawStartDialog()
  }
  private activateStartDialog() {
    if (!this.startDialog || this.time.now < this.inputReadyAt) return
    this.startDialog.choices[this.startDialog.selected]?.action()
  }
  private closeStartDialog() {
    if (!this.startDialog) return
    this.startDialog.root.destroy()
    this.startDialog = null
    this.inputReadyAt = this.time.now + 250
  }

  private begin(choice: MenuChoice, path: 'continue' | 'side' | 'carry' | 'baseline') {
    if (this.startDialog) { this.startDialog.root.destroy(); this.startDialog = null }
    this.starting = true
    unlockAudio()
    SFX.powerUp()
    const p = this.plaques[this.cursor]
    if (p) this.tweens.add({ targets: p.label, alpha: 0.2, duration: 70, yoyo: true, repeat: 3 })
    this.registry.set('playMode', choice.mode)
    this.registry.set('soloCast', choice.solo ?? 'boy')
    this.registry.set('stageRound', 1)
    this.registry.set('stageNo', this.stageSel)
    if (path === 'continue') resumeMain(this.registry)
    else if (path === 'side') startSideTrip(this.registry)
    else startNewRun(this.stageSel as 1 | 6, path === 'carry', choice.mode, choice.solo ?? 'boy', this.registry)
    // Only a true new run (starting from stage 1) draws a fresh charm —
    // picking up at a later-cleared stage keeps whatever this run already rolled.
    const next = this.stageSel === 1 && (path !== 'continue' || !getRun()?.charm) ? 'gacha' : 'worldmap'
    this.time.delayedCall(360, () => this.cameras.main.fadeOut(300, 0, 0, 0))
    this.time.delayedCall(680, () =>
      next === 'gacha'
        ? this.scene.start('gacha')
        : this.scene.start('worldmap', { from: this.stageSel, to: this.stageSel, next: 'play' }),
    )
  }
}
