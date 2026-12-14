import { GAME_W, GAME_H } from './display'
import Phaser from 'phaser'
import { SFX, setBgmDucked } from './audio'
import { TouchInput, isPhonePlay } from './touchInput'
import { connectedPads } from './gamepadBridge'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { addUi2MenuButton, addUi2MenuCursor, addUi2Panel, UI2_BTN_W } from './ui2'
import { setPhoneCombatPadsVisible } from './TouchControls'

export type PauseData = {
  mode: '1p' | '2p'
  honey: number
  onResume: () => void
  onRestart: () => void
  onMenu: () => void
}

const ITEMS = ['繼續', '重新開始本關', '返回選單'] as const

/** Pause overlay launched above GameScene (which is paused underneath). */
export class PauseScene extends Phaser.Scene {
  private cursor = 0
  private btns: ReturnType<typeof addUi2MenuButton>[] = []
  private menuCursor!: ReturnType<typeof addUi2MenuCursor>
  private data_!: PauseData
  private closing = false
  private readyAt = 0

  constructor() {
    super('pause')
  }

  create(data: PauseData) {
    this.data_ = data
    this.cursor = 0
    this.closing = false
    this.btns = []
    this.readyAt = this.time.now + 180
    setBgmDucked(true)
    SFX.blip(440)
    setPhoneCombatPadsVisible(this, false)

    const W = GAME_W
    const H = GAME_H

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x06040a, 0.62).setInteractive()
    dim.on('pointerdown', () => undefined)

    const pw = 260
    const ph = 168
    addUi2Panel(this, W / 2, H / 2 - 12, pw, ph, true)

    // Inner padding so title/options clear the gold NineSlice trim.
    const titleY = H / 2 - ph / 2 + 28
    this.add
      .text(W / 2, titleY, '暫　停', {
        fontFamily: FONT_TITLE,
        fontSize: '18px',
        color: '#ffd76a',
        stroke: '#3a1408',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
    this.add
      .text(W / 2, titleY + 20, `真蜂蜜　${data.honey} / 3`, {
        fontFamily: FONT_UI,
        fontSize: '10px',
        color: '#e8d8b0',
      })
      .setOrigin(0.5)

    this.menuCursor = addUi2MenuCursor(this)
    ITEMS.forEach((s, i) => {
      const y = titleY + 48 + i * 32
      const b = addUi2MenuButton(this, W / 2, y, s, { w: UI2_BTN_W })
      b.root.setSize(UI2_BTN_W, 28)
      b.bg.setInteractive({ useHandCursor: true })
      b.bg.on('pointerover', () => this.select(i))
      b.bg.on('pointerdown', () => {
        this.select(i)
        b.flashPressed()
        this.confirm()
      })
      this.btns.push(b)
    })

    const pads = connectedPads().length
    const keys = isPhonePlay()
      ? '直接撳選項　或者用畫面按鈕：← → 揀，攻／跳 確認'
      : data.mode === '2p'
        ? 'P1　A D 行　G 跳　S 蹲　F 攻　T 絕招　H 換武器\nP2　← → 行　． 跳　↓ 蹲　， 攻　； 絕招　／ 換武器'
        : 'A D 行　G 跳　S 蹲\nF 攻擊　T 絕招（食蜂蜜充滿）　H 換武器'
    const help = pads || isPhonePlay() ? `${keys}\n手掣　A 跳　B／X 攻　Y／LB／RB 絕招　LT 換武器　Start 暫停` : keys
    this.add
      .text(W / 2, H / 2 + ph / 2 + 10, help, {
        fontFamily: FONT_UI,
        fontSize: '9px',
        color: '#e8d8b0',
        align: 'center',
        lineSpacing: 3,
        backgroundColor: '#1c120ccc',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(0.5, 0)

    const kb = this.input.keyboard!
    const map: [string, () => void][] = [
      ['keydown-UP', () => this.select(this.cursor - 1, true)],
      ['keydown-W', () => this.select(this.cursor - 1, true)],
      ['keydown-DOWN', () => this.select(this.cursor + 1, true)],
      ['keydown-S', () => this.select(this.cursor + 1, true)],
      ['keydown-ENTER', () => this.confirm()],
      ['keydown-SPACE', () => this.confirm()],
      ['keydown-F', () => this.confirm()],
      ['keydown-J', () => this.confirm()],
      ['keydown-ESC', () => this.close(0)],
      ['keydown-P', () => this.close(0)],
    ]
    for (const [ev, fn] of map) kb.on(ev, fn)
    this.events.once('shutdown', () => {
      for (const [ev, fn] of map) kb.off(ev, fn)
      setBgmDucked(false)
      setPhoneCombatPadsVisible(this, true)
    })
    this.select(0)
  }

  update() {
    if (TouchInput.justPressed('up') || TouchInput.justPressed('left')) this.select(this.cursor - 1, true)
    if (TouchInput.justPressed('down') || TouchInput.justPressed('right')) this.select(this.cursor + 1, true)
    if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump')) this.confirm()
    if (TouchInput.justPressed('start')) this.close(0)
  }

  private select(i: number, sound = false) {
    const n = ITEMS.length
    const next = ((i % n) + n) % n
    if (sound && next !== this.cursor) SFX.blip(660)
    this.cursor = next
    this.btns.forEach((b, j) => b.setSelected(j === this.cursor))
    const b = this.btns[this.cursor]
    if (b) this.menuCursor.place(b.root.x - UI2_BTN_W / 2 - 18, b.root.y)
  }

  private confirm() {
    if (this.time.now < this.readyAt) return
    this.btns[this.cursor]?.flashPressed()
    this.close(this.cursor)
  }

  private close(choice: number) {
    if (this.closing) return
    this.closing = true
    SFX.blip(choice === 0 ? 520 : 360)
    const d = this.data_
    this.scene.stop()
    if (choice === 1) d.onRestart()
    else if (choice === 2) d.onMenu()
    else d.onResume()
  }
}
