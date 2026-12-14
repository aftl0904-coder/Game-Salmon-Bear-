/**
 * art-wire-7 — independent Scene for stage title splash (above faded map camera).
 * Missing texture → onDone immediately. Never throws.
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { FONT_TITLE } from './ui/fonts'
import { stageTitle } from './stageNames'
import { btn } from './gamepadBridge'

const FADE_IN = 300
const HOLD = 1600
const FADE_OUT = 300
const SKIP_ARM_MS = 500

export type TitleSplashData = {
  stageNo: number
  onDone?: () => void
}

/**
 * Launch as its own Scene so WorldMap camera fade/zoom/rotation cannot wash it out.
 * Caller: `this.scene.launch('titleSplash', { stageNo, onDone })` then stop when done.
 */
export class TitleSplashScene extends Phaser.Scene {
  private stageNo = 1
  private onDone: (() => void) | null = null
  private finished = false
  private fadingOut = false
  private armedAt = 0
  private padPrev = false
  private root: Phaser.GameObjects.Container | null = null

  constructor() {
    super('titleSplash')
  }

  init(data?: TitleSplashData) {
    this.stageNo = data?.stageNo ?? 1
    this.onDone = data?.onDone ?? null
    this.finished = false
    this.fadingOut = false
    this.padPrev = false
    this.root = null
  }

  create() {
    const key = `title-s${this.stageNo}`
    this.cameras.main.setBackgroundColor('#000000')
    this.cameras.main.setAlpha(1)
    this.cameras.main.fadeIn(0)

    if (!this.textures.exists(key)) {
      this.finish()
      return
    }

    const root = this.add.container(0, 0)
    this.root = root
    const bg = this.add.image(GAME_W / 2, GAME_H / 2, key).setDisplaySize(GAME_W, GAME_H)
    const overlay = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.35)
    const titleX = this.stageNo === 2 || this.stageNo === 5 ? GAME_W * 0.62 : GAME_W / 2
    const title = this.add
      .text(titleX, GAME_H * 0.38, stageTitle(this.stageNo), {
        fontFamily: FONT_TITLE,
        fontSize: '32px',
        color: '#ffd76a',
        stroke: '#3a1408',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
    root.add([bg, overlay, title])
    root.setAlpha(0)

    this.armedAt = this.time.now + SKIP_ARM_MS
    this.input.keyboard?.on('keydown', this.onKey, this)
    this.input.on('pointerdown', this.onPointer, this)
    this.events.on('update', this.onUpdate, this)
    this.events.once('shutdown', this.cleanup, this)

    this.tweens.add({
      targets: root,
      alpha: 1,
      duration: FADE_IN,
      onComplete: () => {
        if (this.finished || this.fadingOut) return
        this.time.delayedCall(HOLD, () => this.beginFadeOut())
      },
    })
  }

  private beginFadeOut() {
    if (this.finished || this.fadingOut) return
    this.fadingOut = true
    const root = this.root
    if (!root) {
      this.finish()
      return
    }
    this.tweens.killTweensOf(root)
    this.tweens.add({
      targets: root,
      alpha: 0,
      duration: FADE_OUT,
      onComplete: () => this.finish(),
    })
  }

  private trySkip() {
    if (this.finished || this.fadingOut) return
    if (this.time.now < this.armedAt) return
    this.beginFadeOut()
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.repeat) return
    if (e.code === 'Enter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ') this.trySkip()
  }

  private onPointer = () => this.trySkip()

  private onUpdate = () => {
    if (this.finished || this.fadingOut) return
    let down = false
    try {
      const pads = navigator.getGamepads?.() ?? []
      for (const p of pads) {
        if (p && btn(p, 0)) {
          down = true
          break
        }
      }
    } catch {
      /* gamepad optional */
    }
    if (down && !this.padPrev) this.trySkip()
    this.padPrev = down
  }

  private cleanup = () => {
    this.input.keyboard?.off('keydown', this.onKey, this)
    this.input.off('pointerdown', this.onPointer, this)
    this.events.off('update', this.onUpdate, this)
    if (this.root) {
      this.tweens.killTweensOf(this.root)
      try {
        this.root.destroy(true)
      } catch {
        /* */
      }
      this.root = null
    }
  }

  private finish() {
    if (this.finished) return
    this.finished = true
    const cb = this.onDone
    this.onDone = null
    try {
      this.cleanup()
    } catch {
      /* never throw */
    }
    try {
      this.scene.stop('titleSplash')
    } catch {
      /* */
    }
    try {
      cb?.()
    } catch (err) {
      console.warn('[titleSplash] onDone failed', err)
    }
  }
}

/**
 * Compatibility helper: launch the independent titleSplash Scene above `host`.
 */
export function showTitleSplash(scene: Phaser.Scene, stageNo: number, onDone: () => void): void {
  try {
    scene.scene.launch('titleSplash', { stageNo, onDone })
  } catch (err) {
    console.warn('[titleSplash] launch failed', err)
    try {
      onDone()
    } catch (e) {
      console.warn('[titleSplash] onDone failed', e)
    }
  }
}
