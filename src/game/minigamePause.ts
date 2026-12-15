/**
 * fix-play-8 §2: in-minigame pause overlay — Continue / Quit.
 * Practice quit → caller returns to list; story quit → same as tutorial skip.
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput, isPhonePlay } from './touchInput'
import { connectedPads, btn as padBtn } from './gamepadBridge'
import { bindGamePointer, hitTestGame } from './fitCanvas'

export type MinigamePauseCtl = {
  /** True while the pause overlay is open — freeze gameplay. */
  frozen: () => boolean
  destroy: () => void
}

type Opts = {
  /** Called when player chooses 退出. */
  onQuit: () => void
  depth?: number
}

const BTN_W = 128
const BTN_H = 52

/**
 * Wire Esc / Start / Ⅱ → pause panel with 繼續 / 退出 (≥120×48 each on phone).
 */
export function wireMinigamePause(scene: Phaser.Scene, opts: Opts): MinigamePauseCtl {
  let frozen = false
  let gone = false
  let overlay: Phaser.GameObjects.Container | null = null
  let unbindPtr: (() => void) | null = null
  let prevStart = false

  const depth = opts.depth ?? DEPTH.UI + 800

  const closeOverlay = () => {
    frozen = false
    unbindPtr?.()
    unbindPtr = null
    try {
      overlay?.destroy(true)
    } catch {
      /* */
    }
    overlay = null
  }

  const openOverlay = () => {
    if (gone || frozen) return
    frozen = true
    SFX.blip(480)
    const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(depth)
    root.add(scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.55))
    root.add(
      scene.add
        .text(GAME_W / 2, GAME_H / 2 - 70, '暫停', {
          fontFamily: FONT_UI,
          fontSize: '22px',
          color: '#ffe08a',
          stroke: '#2a1408',
          strokeThickness: 4,
        })
        .setOrigin(0.5),
    )

    type Hit = { x: number; y: number; w: number; h: number; go: () => void }
    const hits: Hit[] = []
    const mk = (x: number, y: number, label: string, color: number, go: () => void) => {
      const w = Math.max(BTN_W, isPhonePlay() ? 120 : BTN_W)
      const h = Math.max(BTN_H, isPhonePlay() ? 48 : BTN_H)
      const bg = scene.add.rectangle(x, y, w, h, color, 0.95).setStrokeStyle(2, 0xc8902a)
      const tx = scene.add
        .text(x, y, label, { fontFamily: FONT_UI, fontSize: '16px', color: '#fff8e8' })
        .setOrigin(0.5)
      root.add([bg, tx])
      hits.push({ x, y, w, h, go })
    }

    mk(GAME_W / 2, GAME_H / 2 - 8, '繼續', 0x2a6a3a, () => {
      SFX.blip(640)
      closeOverlay()
    })
    mk(GAME_W / 2, GAME_H / 2 + 56, '退出', 0x6a3020, () => {
      SFX.blip(360)
      closeOverlay()
      opts.onQuit()
    })

    unbindPtr = bindGamePointer(scene, GAME_W, GAME_H, (px, py) => {
      if (!frozen || gone) return false
      for (const a of hits) {
        if (hitTestGame(px, py, a.x, a.y, a.w / 2, a.h / 2)) {
          a.go()
          return true
        }
      }
      return false
    })
    overlay = root
  }

  const onKey = (e: KeyboardEvent) => {
    if (gone || e.repeat) return
    if (e.code === 'Escape') {
      e.preventDefault?.()
      if (frozen) closeOverlay()
      else openOverlay()
    }
  }

  const tick = () => {
    if (gone) return
    const start =
      TouchInput.justPressed('start') ||
      (!!connectedPads()[0] && padBtn(connectedPads()[0]!, 9) && !prevStart)
    const pad = connectedPads()[0] ?? null
    const startDown = padBtn(pad, 9)
    if (TouchInput.justPressed('start') || (startDown && !prevStart)) {
      if (frozen) closeOverlay()
      else openOverlay()
    }
    prevStart = startDown
    void start
  }

  scene.input.keyboard?.on('keydown', onKey)
  scene.events.on('update', tick)

  return {
    frozen: () => frozen,
    destroy: () => {
      if (gone) return
      gone = true
      closeOverlay()
      scene.input.keyboard?.off('keydown', onKey)
      scene.events.off('update', tick)
    },
  }
}
