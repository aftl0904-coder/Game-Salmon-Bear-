/**
 * art-wire-7 — fullscreen stage title splash between map dive and next scene.
 * Missing texture → onDone immediately. Never throws.
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { FONT_TITLE } from './ui/fonts'
import { DEPTH } from './engine/depth'
import { stageTitle } from './stageNames'
import { btn } from './gamepadBridge'

const FADE_IN = 300
const HOLD = 1600
const FADE_OUT = 300
const SKIP_ARM_MS = 500

/**
 * Show title-s{n} fullscreen with dim overlay + stage name, then call onDone.
 * Skip after 500ms via pointer / Enter / Space / gamepad A.
 */
export function showTitleSplash(scene: Phaser.Scene, stageNo: number, onDone: () => void): void {
  const key = `title-s${stageNo}`
  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    try {
      cleanup()
    } catch {
      /* never throw */
    }
    try {
      onDone()
    } catch (err) {
      console.warn('[titleSplash] onDone failed', err)
    }
  }

  if (!scene.textures.exists(key)) {
    finish()
    return
  }

  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 400)
  const bg = scene.add
    .image(GAME_W / 2, GAME_H / 2, key)
    .setDisplaySize(GAME_W, GAME_H)
    .setScrollFactor(0)
  const overlay = scene.add
    .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.35)
    .setScrollFactor(0)
  const titleX = stageNo === 2 || stageNo === 5 ? GAME_W * 0.62 : GAME_W / 2
  const title = scene.add
    .text(titleX, GAME_H * 0.38, stageTitle(stageNo), {
      fontFamily: FONT_TITLE,
      fontSize: '32px',
      color: '#ffd76a',
      stroke: '#3a1408',
      strokeThickness: 5,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
  root.add([bg, overlay, title])
  root.setAlpha(0)

  const armedAt = scene.time.now + SKIP_ARM_MS
  let fadingOut = false
  let padPrev = false

  const beginFadeOut = () => {
    if (finished || fadingOut) return
    fadingOut = true
    scene.tweens.killTweensOf(root)
    scene.tweens.add({
      targets: root,
      alpha: 0,
      duration: FADE_OUT,
      onComplete: () => {
        try {
          root.destroy(true)
        } catch {
          /* */
        }
        finish()
      },
    })
  }

  const trySkip = () => {
    if (finished || fadingOut) return
    if (scene.time.now < armedAt) return
    beginFadeOut()
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat) return
    if (e.code === 'Enter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ') trySkip()
  }
  const onPointer = () => trySkip()

  const onUpdate = () => {
    if (finished || fadingOut) return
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
    if (down && !padPrev) trySkip()
    padPrev = down
  }

  const cleanup = () => {
    scene.input.keyboard?.off('keydown', onKey)
    scene.input.off('pointerdown', onPointer)
    scene.events.off('update', onUpdate)
    scene.tweens.killTweensOf(root)
    try {
      if (root.active) root.destroy(true)
    } catch {
      /* */
    }
  }

  scene.input.keyboard?.on('keydown', onKey)
  scene.input.on('pointerdown', onPointer)
  scene.events.on('update', onUpdate)
  scene.events.once('shutdown', cleanup)

  scene.tweens.add({
    targets: root,
    alpha: 1,
    duration: FADE_IN,
    onComplete: () => {
      if (finished || fadingOut) return
      scene.time.delayedCall(HOLD, () => beginFadeOut())
    },
  })
}
