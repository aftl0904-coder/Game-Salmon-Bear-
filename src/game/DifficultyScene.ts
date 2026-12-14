import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { unlockAudio, playSong, SFX } from './audio'
import { TouchInput } from './touchInput'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { difficultyLabel, difficultyOrder, getDifficulty, setDifficulty, type Difficulty } from './difficulty'
import { addUi2MenuButton, addUi2MenuCursor, addUi2Panel } from './ui2'

/**
 * Pick 簡單 / 普通 / 挑戰.
 * ui-kit-1: options in a centred panel-dark (~160px), 0.6 dim behind; no combat pads.
 */
export class DifficultyScene extends Phaser.Scene {
  private cursor = 0
  private btns: ReturnType<typeof addUi2MenuButton>[] = []
  private menuCursor!: ReturnType<typeof addUi2MenuCursor>
  private starting = false
  private inputReadyAt = 0
  private readonly order = difficultyOrder()

  constructor() {
    super('difficulty')
  }

  create() {
    const width = GAME_W
    const height = GAME_H
    this.cameras.main.setBackgroundColor('#140c08')
    this.cameras.main.fadeIn(260, 0, 0, 0)
    this.starting = false
    this.inputReadyAt = this.time.now + 350
    this.btns = []

    if (this.textures.exists('story-cover')) {
      this.add.image(width / 2, height / 2, 'story-cover')
    } else {
      this.add.rectangle(width / 2, height / 2, width, height, 0x2a3a18)
    }
    // 0.6 dim so 琪寶寶 stays readable behind the options panel.
    this.add.rectangle(width / 2, height / 2, width, height, 0x0a0603, 0.6)

    const cur = getDifficulty()
    this.cursor = Math.max(0, this.order.indexOf(cur))

    if (this.textures.exists('ui2-title-plaque')) {
      this.add
        .image(width / 2, 28, 'ui2-title-plaque')
        .setDisplaySize(200, 36)
        .setOrigin(0.5)
        .setDepth(10)
      this.textures.get('ui2-title-plaque').setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
    this.add
      .text(width / 2, 28, '鮭鮭熊', {
        fontFamily: FONT_TITLE,
        fontSize: '22px',
        color: '#ffd76a',
        stroke: '#3a1408',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(21)
    this.add
      .text(width / 2, 52, '— 揀難度 —', {
        fontFamily: FONT_UI,
        fontSize: '10px',
        color: '#fff2d0',
        stroke: '#1a0e06',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(21)

    // ui-kit review 1b: clear NineSlice metal corners (UI2_PANEL_CORNER=48) + ≥12px pad;
    // hint fully below panel (never covered).
    const btnW = 136
    const btnH = 24
    const btnGap = 6
    const pad = 48
    const n = this.order.length
    const panelW = Math.max(btnW + pad * 2, 168)
    const panelH = pad * 2 + n * btnH + (n - 1) * btnGap
    const panelY = height / 2 + 12
    addUi2Panel(this, width / 2, panelY, panelW, panelH, true)

    this.menuCursor = addUi2MenuCursor(this)
    const rowY0 = panelY - panelH / 2 + pad + btnH / 2
    this.order.forEach((d, i) => {
      const y = rowY0 + i * (btnH + btnGap)
      const b = addUi2MenuButton(this, width / 2, y, difficultyLabel(d), { w: btnW, h: btnH })
      b.bg.setInteractive({ useHandCursor: true })
      b.bg.on('pointerover', () => {
        if (this.cursor !== i) {
          this.cursor = i
          this.refresh()
        }
      })
      b.bg.on('pointerdown', () => {
        unlockAudio()
        this.cursor = i
        this.refresh()
        b.flashPressed()
        this.confirm()
      })
      this.btns.push(b)
    })

    const hintY = panelY + panelH / 2 + 14
    this.add
      .text(width / 2, hintY, 'Enter／F／手掣 A 揀定　↑↓ 揀難度', {
        fontFamily: FONT_UI,
        fontSize: '9px',
        color: '#e8d8b0',
      })
      .setOrigin(0.5)
      .setAlpha(0.85)
      .setDepth(40)

    this.wireInput()
    this.refresh()
  }

  private wireInput() {
    const kb = this.input.keyboard!
    const onConfirm = () => this.confirm()
    const map: [string, () => void][] = [
      ['keydown-UP', () => this.move(-1)],
      ['keydown-W', () => this.move(-1)],
      ['keydown-DOWN', () => this.move(1)],
      ['keydown-S', () => this.move(1)],
      ['keydown-ENTER', onConfirm],
      ['keydown-SPACE', onConfirm],
      ['keydown-F', onConfirm],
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

  update() {
    if (TouchInput.justPressed('up')) this.move(-1)
    if (TouchInput.justPressed('down')) this.move(1)
    if (TouchInput.justPressed('start') || TouchInput.justPressed('jump') || TouchInput.justPressed('attack')) this.confirm()
  }

  private move(d: number) {
    unlockAudio()
    this.cursor = (this.cursor + this.order.length + d) % this.order.length
    SFX.blip(660)
    this.refresh()
  }

  private refresh() {
    this.btns.forEach((b, i) => b.setSelected(i === this.cursor))
    const b = this.btns[this.cursor]
    if (b) this.menuCursor.place(b.root.x - 136 / 2 - 16, b.root.y)
  }

  private confirm() {
    if (this.starting) return
    if (this.time.now < this.inputReadyAt) return
    const d: Difficulty = this.order[this.cursor] ?? 'normal'
    this.starting = true
    unlockAudio()
    SFX.powerUp()
    this.btns[this.cursor]?.flashPressed()
    setDifficulty(d)
    this.registry.set('difficulty', d)
    this.time.delayedCall(260, () => this.cameras.main.fadeOut(260, 0, 0, 0))
    this.time.delayedCall(520, () => this.scene.start('menu'))
  }
}
