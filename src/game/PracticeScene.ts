/**
 * fix-play-7: 「小遊戲練習」— list all 23 minigames; play with tutorial; no coins/save/progress.
 * Follow-up: no combat pads on list; scrollable list (↑↓ / swipe / on-screen arrows).
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { SFX, unlockAudio } from './audio'
import { TouchInput } from './touchInput'
import { setPhoneCombatPadsVisible } from './TouchControls'
import { allMinigameControlEntries, type MinigameControlEntry } from './minigameControls'
import { mountMinigamePads, padLayoutFor, releaseMinigamePads } from './minigamePads'
import {
  showTutorial,
  flagRace,
  pourGame,
  tiltGame,
  timingGame,
  memoryGame,
  clawGame,
  shakeHoney,
} from './minigames'
import { goldfishQuiz } from './membershipQuiz'
import { lanternPickGame, sashimiCutGame, recipeMatchGame } from './stallMinigamesV2'
import {
  bikeClimbGame,
  umbrellaGame,
  kiteGame,
  ferryGame,
  memoryPicsGame,
  stealthGame,
  photoGame,
} from './transitMinigames'

type MiniDone = { done: Promise<unknown>; destroy: () => void }

export class PracticeScene extends Phaser.Scene {
  private entries: readonly MinigameControlEntry[] = []
  private cursor = 0
  private listTexts: Phaser.GameObjects.Text[] = []
  private playing = false
  private scroll = 0
  private readonly visibleRows = 9
  private activeMini: MiniDone | null = null
  private abortPlay: (() => void) | null = null
  private chrome: Phaser.GameObjects.GameObject[] = []
  private dragY0 = 0
  private dragScroll0 = 0
  /** True once finger moved ≥12px — suppress tap-to-start for this gesture. */
  private listDragged = false

  constructor() {
    super('practice')
  }

  create() {
    this.playing = false
    this.activeMini = null
    this.abortPlay = null
    this.cursor = 0
    this.scroll = 0
    this.listDragged = false
    this.entries = allMinigameControlEntries()
    unlockAudio()
    this.cameras.main.setBackgroundColor('#1a1210')
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x1a1210, 1)

    // fix-play-7 follow-up: list must NOT show combat pads (←→攻跳換絕蹲).
    setPhoneCombatPadsVisible(this, false)

    const title = this.add
      .text(GAME_W / 2, 22, '小遊戲練習', {
        fontFamily: FONT_TITLE,
        fontSize: '22px',
        color: '#ffe08a',
        stroke: '#2a1408',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
    const sub = this.add
      .text(GAME_W / 2, 44, '練習唔影響金幣／存檔／進度　↑↓／滑動 揀　空白 開始　Esc 返', {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#c8b090',
      })
      .setOrigin(0.5)
    this.chrome = [title, sub]

    // practice-touch-1: scroll zone UNDER list text (depth -1) so taps hit names.
    const listZone = this.add
      .zone(GAME_W / 2, 68 + ((this.visibleRows - 1) * 28) / 2, GAME_W - 100, this.visibleRows * 28)
      .setInteractive()
      .setDepth(-1)
    listZone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragY0 = p.y
      this.dragScroll0 = this.scroll
      this.listDragged = false
    })
    listZone.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.playing || !p.isDown) return
      const dy = p.y - this.dragY0
      if (Math.abs(dy) < 12) return
      this.listDragged = true
      const row = Math.round(-dy / 28)
      const maxScroll = Math.max(0, this.entries.length - this.visibleRows)
      this.scroll = Phaser.Math.Clamp(this.dragScroll0 + row, 0, maxScroll)
      if (this.cursor < this.scroll) this.cursor = this.scroll
      if (this.cursor >= this.scroll + this.visibleRows) this.cursor = this.scroll + this.visibleRows - 1
      this.refreshList()
    })
    this.chrome.push(listZone)

    this.listTexts = []
    for (let i = 0; i < this.visibleRows; i++) {
      const tx = this.add
        .text(48, 68 + i * 28, '', {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: '#fff6e0',
          stroke: '#1a1008',
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5)
        .setDepth(2)
        .setInteractive({ useHandCursor: true })
      tx.on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.dragY0 = p.y
        this.dragScroll0 = this.scroll
        this.listDragged = false
      })
      tx.on('pointermove', (p: Phaser.Input.Pointer) => {
        if (this.playing || !p.isDown) return
        const dy = p.y - this.dragY0
        if (Math.abs(dy) < 12) return
        this.listDragged = true
        const row = Math.round(-dy / 28)
        const maxScroll = Math.max(0, this.entries.length - this.visibleRows)
        this.scroll = Phaser.Math.Clamp(this.dragScroll0 + row, 0, maxScroll)
        if (this.cursor < this.scroll) this.cursor = this.scroll
        if (this.cursor >= this.scroll + this.visibleRows) this.cursor = this.scroll + this.visibleRows - 1
        this.refreshList()
      })
      tx.on('pointerup', () => {
        if (this.playing || this.listDragged) return
        const idx = this.scroll + i
        if (idx < 0 || idx >= this.entries.length) return
        this.cursor = idx
        this.ensureCursorVisible()
        this.refreshList()
        void this.launchSelected()
      })
      this.listTexts.push(tx)
    }

    // Top-right 返回 → goMenu
    const backBg = this.add
      .rectangle(GAME_W - 40, 22, 64, 28, 0x1a1420, 0.92)
      .setStrokeStyle(2, 0xffe08a)
      .setInteractive({ useHandCursor: true })
      .setDepth(DEPTH.UI + 60)
    const backTx = this.add
      .text(GAME_W - 40, 22, '返回', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#ffe08a',
        stroke: '#1a1008',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.UI + 61)
    backBg.on('pointerdown', () => this.goMenu())
    this.chrome.push(backBg, backTx)

    // On-screen ↑↓ for phone (not combat pads)
    const mkArrow = (y: number, label: string, dir: number) => {
      const bg = this.add
        .rectangle(GAME_W - 36, y, 48, 44, 0x1a1420, 0.92)
        .setStrokeStyle(2, 0xffe08a)
        .setInteractive({ useHandCursor: true })
        .setDepth(DEPTH.UI + 50)
      const tx = this.add
        .text(GAME_W - 36, y, label, {
          fontFamily: FONT_UI,
          fontSize: '16px',
          color: '#ffe08a',
          stroke: '#1a1008',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.UI + 51)
      bg.on('pointerdown', () => {
        if (!this.playing) this.move(dir)
      })
      this.chrome.push(bg, tx)
    }
    mkArrow(100, '↑', -1)
    mkArrow(156, '↓', 1)

    const foot = this.add
      .text(GAME_W - 12, GAME_H - 10, `共 ${this.entries.length} 個　Esc＝返主選單`, {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#a09080',
      })
      .setOrigin(1, 1)
    this.chrome.push(foot)

    this.refreshList()

    this.input.keyboard?.on('keydown-ESC', this.goMenu, this)
    this.input.keyboard?.on('keydown', this.onKey, this)
    this.events.once('shutdown', () => {
      this.input.keyboard?.off('keydown-ESC', this.goMenu, this)
      this.input.keyboard?.off('keydown', this.onKey, this)
    })
  }

  private onKey = (e: KeyboardEvent) => {
    if (this.playing || e.repeat) return
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'PageUp') this.move(-1)
    else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'PageDown') this.move(1)
    else if (e.code === 'Home') {
      this.cursor = 0
      this.ensureCursorVisible()
      this.refreshList()
    } else if (e.code === 'End') {
      this.cursor = this.entries.length - 1
      this.ensureCursorVisible()
      this.refreshList()
    } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ') {
      void this.launchSelected()
    }
  }

  update() {
    if (this.playing) return
    // Only use TouchInput if something else set it — we don't mount combat pads.
    if (TouchInput.justPressed('up')) this.move(-1)
    if (TouchInput.justPressed('down')) this.move(1)
    if (TouchInput.justPressed('attack') || TouchInput.justPressed('jump') || TouchInput.justPressed('start')) {
      void this.launchSelected()
    }
    if (TouchInput.justPressed('special')) this.goMenu()
  }

  private move(dir: number) {
    this.cursor = Phaser.Math.Clamp(this.cursor + dir, 0, this.entries.length - 1)
    this.ensureCursorVisible()
    SFX.blip(dir < 0 ? 520 : 480)
    this.refreshList()
  }

  private ensureCursorVisible() {
    if (this.cursor < this.scroll) this.scroll = this.cursor
    if (this.cursor >= this.scroll + this.visibleRows) this.scroll = this.cursor - this.visibleRows + 1
    const maxScroll = Math.max(0, this.entries.length - this.visibleRows)
    this.scroll = Phaser.Math.Clamp(this.scroll, 0, maxScroll)
  }

  private refreshList() {
    for (let i = 0; i < this.visibleRows; i++) {
      const idx = this.scroll + i
      const e = this.entries[idx]
      const tx = this.listTexts[i]!
      if (!e) {
        tx.setText('')
        continue
      }
      const sel = idx === this.cursor
      tx.setText(`${sel ? '▶ ' : '  '}${idx + 1}. ${e.name}`)
      tx.setColor(sel ? '#ffe08a' : '#fff6e0')
    }
  }

  private goMenu = () => {
    // fix-play-8 §2: while a mini is playing, Esc opens that mini's pause overlay
    // (wireMinigamePause) — do NOT abort here. Quit from pause destroys the mini.
    if (this.playing) return
    this.scene.start('menu')
  }

  private stopActiveMini() {
    try {
      this.activeMini?.destroy()
    } catch {
      /* */
    }
    this.activeMini = null
    this.abortPlay?.()
    this.abortPlay = null
    releaseMinigamePads(null)
    setPhoneCombatPadsVisible(this, false)
    this.playing = false
    this.scene.restart()
  }

  private async launchSelected() {
    if (this.playing) return
    const entry = this.entries[this.cursor]
    if (!entry) return
    this.playing = true
    this.setChromeVisible(false)
    for (const tx of this.listTexts) tx.setVisible(false)
    setPhoneCombatPadsVisible(this, false)
    unlockAudio()
    SFX.blip(640)

    const pages = [
      {
        title: entry.name,
        lines: [entry.howTo, ...entry.actions.map((a) => `${a.action}：${a.phone}／${a.keyboard}`)],
        tip: '練習模式：唔影響金幣同進度',
      },
    ]
    const choice = await showTutorial(this, entry.id, pages)
    if (!this.scene.isActive()) return
    if (choice === 'skip') {
      this.playing = false
      this.setChromeVisible(true)
      for (const tx of this.listTexts) tx.setVisible(true)
      setPhoneCombatPadsVisible(this, false)
      this.refreshList()
      return
    }

    // art-wire-8 F: gacha / bike are full Scenes (not timingGame overlays).
    if (entry.id === 'gacha' || entry.id === 'bike-cage-chase' || entry.id === 'bike-ride') {
      this.registry.set('practiceReturn', true)
      // Stop leftover play/worldmap so they cannot cover the launched scene.
      for (const key of ['play', 'worldmap', 'transit', 'pause']) {
        try {
          if (this.scene.isActive(key) || this.scene.isSleeping(key)) this.scene.stop(key)
        } catch {
          /* */
        }
      }
      if (entry.id === 'gacha') this.scene.start('gacha', { practiceReturn: true })
      else if (entry.id === 'bike-cage-chase') this.scene.start('bike', { to: 7, practiceReturn: true })
      else this.scene.start('bike', { to: 2, practiceReturn: true })
      return
    }

    const pads = mountMinigamePads(this, padLayoutFor(entry.id), {
      confirmLabel: entry.id.includes('pour')
        ? '撳住'
        : entry.id.includes('sashimi')
          ? '落刀'
          : undefined,
      ...(entry.id === 'stall-pour' ? { confirmX: GAME_W - 58, confirmY: GAME_H - 46 } : {}),
    })
    setPhoneCombatPadsVisible(this, false)

    let mini: MiniDone | null = null
    try {
      mini = this.makeMini(entry.id)
    } catch (err) {
      console.warn('[practice] launch failed', entry.id, err)
    }
    if (!mini) {
      releaseMinigamePads(pads)
      this.add
        .text(GAME_W / 2, GAME_H / 2, '呢個暫時練唔到', {
          fontFamily: FONT_UI,
          fontSize: '16px',
          color: '#ffb0a0',
        })
        .setOrigin(0.5)
        .setDepth(9000)
      this.time.delayedCall(900, () => {
        this.playing = false
        this.setChromeVisible(true)
        for (const tx of this.listTexts) tx.setVisible(true)
        setPhoneCombatPadsVisible(this, false)
        this.children.list
          .filter((c) => (c as Phaser.GameObjects.Text).text === '呢個暫時練唔到')
          .forEach((c) => c.destroy())
        this.refreshList()
      })
      return
    }

    this.activeMini = mini
    let aborted = false
    this.abortPlay = () => {
      aborted = true
    }
    await Promise.race([
      mini.done.catch(() => null),
      new Promise<null>((resolve) => {
        const check = () => {
          if (aborted || !this.scene.isActive()) resolve(null)
          else this.time.delayedCall(120, check)
        }
        check()
      }),
    ])
    releaseMinigamePads(pads)
    try {
      mini.destroy()
    } catch {
      /* */
    }
    this.activeMini = null
    this.abortPlay = null
    if (!this.scene.isActive() || aborted) return
    this.playing = false
    this.setChromeVisible(true)
    for (const tx of this.listTexts) tx.setVisible(true)
    setPhoneCombatPadsVisible(this, false)
    this.refreshList()
  }

  private setChromeVisible(v: boolean) {
    for (const c of this.chrome) {
      const any = c as { setVisible?: (vis: boolean) => unknown }
      any.setVisible?.(v)
    }
  }

  private makeMini(id: string): MiniDone | null {
    // Practice: never write coins/save — callers discard results.
    switch (id) {
      case 'stall-flag':
        return flagRace(this)
      case 'stall-pour':
        return pourGame(this)
      case 'stall-tilt':
        return tiltGame(this)
      case 'stall-timing':
        return timingGame(this, '練習・睇火候', '出爐')
      case 'stall-memory':
        return memoryGame(this)
      case 'stall-goldfish':
      case 'transit-coffee-tray':
        return goldfishQuiz(this, { title: id === 'transit-coffee-tray' ? '電視搶答・練習' : undefined })
      case 'stall-claw':
      case 'claw':
        return clawGame(this)
      case 'stall-shake':
        return shakeHoney(this)
      case 'stall-lantern':
        return lanternPickGame(this)
      case 'stall-sashimi':
        return sashimiCutGame(this)
      case 'stall-recipe':
        return recipeMatchGame(this)
      case 'transit-bike-climb':
        return bikeClimbGame(this)
      case 'transit-umbrella':
        return umbrellaGame(this)
      case 'transit-kite':
        return kiteGame(this)
      case 'transit-ferry':
        return ferryGame(this)
      case 'transit-memory-pics':
        return memoryPicsGame(this)
      case 'transit-stealth':
        return stealthGame(this)
      case 'transit-photo':
        return photoGame(this)
      case 'bike-cage-chase':
      case 'bike-ride':
      case 'gacha':
        // Full scenes — launched via scene.start in launchSelected (art-wire-8 F).
        return null
      default:
        return null
    }
  }
}
