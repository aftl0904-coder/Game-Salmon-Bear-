/**
 * fix-play-8 §2: in-minigame pause — 繼續 / 重新開始 / 睇教學 / 退出.
 * Practice quit → list; story quit → same as tutorial skip (no fail/HP).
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
  frozen: () => boolean
  destroy: () => void
}

type Opts = {
  onQuit: () => void
  /** Reset scores/timer and replay this mini from the start. */
  onRestart: () => void
  /**
   * Show the how-to / tutorial card. Must resolve when the player dismisses it
   * (「返回」) so we can reopen the pause panel.
   */
  onHowto: () => Promise<void> | void
  depth?: number
}

const BTN_W = 128
const BTN_H = 52

export function wireMinigamePause(scene: Phaser.Scene, opts: Opts): MinigamePauseCtl {
  let frozen = false
  let gone = false
  let overlay: Phaser.GameObjects.Container | null = null
  let unbindPtr: (() => void) | null = null
  let prevStart = false
  let howtoOpen = false

  const depth = opts.depth ?? DEPTH.UI + 800
  const btnW = Math.max(BTN_W, isPhonePlay() ? 120 : BTN_W)
  const btnH = Math.max(BTN_H, isPhonePlay() ? 48 : BTN_H)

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
    if (gone || frozen || howtoOpen) return
    frozen = true
    SFX.blip(480)
    const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(depth)
    root.add(scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.55))

    type Hit = { x: number; y: number; w: number; h: number; go: () => void }
    const hits: Hit[] = []
    const mk = (x: number, y: number, label: string, color: number, go: () => void) => {
      const bg = scene.add.rectangle(x, y, btnW, btnH, color, 0.95).setStrokeStyle(2, 0xc8902a)
      const tx = scene.add
        .text(x, y, label, { fontFamily: FONT_UI, fontSize: '15px', color: '#fff8e8' })
        .setOrigin(0.5)
      root.add([bg, tx])
      hits.push({ x, y, w: btnW, h: btnH, go })
    }

    const gap = btnH + 10
    const y0 = GAME_H / 2 - gap * 1.5
    // fix-play-8b: 「暫停」above first button with ≥16px gap (never covered by 繼續).
    const titleY = y0 - btnH / 2 - 16 - 14
    root.add(
      scene.add
        .text(GAME_W / 2, titleY, '暫停', {
          fontFamily: FONT_UI,
          fontSize: '22px',
          color: '#ffe08a',
          stroke: '#2a1408',
          strokeThickness: 4,
        })
        .setOrigin(0.5),
    )
    mk(GAME_W / 2, y0, '繼續', 0x2a6a3a, () => {
      SFX.blip(640)
      closeOverlay()
    })
    mk(GAME_W / 2, y0 + gap, '重新開始', 0x3a5a8a, () => {
      SFX.blip(560)
      closeOverlay()
      opts.onRestart()
    })
    mk(GAME_W / 2, y0 + gap * 2, '睇教學', 0x5a4a2a, () => {
      SFX.blip(520)
      void (async () => {
        howtoOpen = true
        closeOverlay()
        frozen = true // keep gameplay frozen while howto shows
        try {
          await opts.onHowto()
        } finally {
          howtoOpen = false
          frozen = false
          openOverlay()
        }
      })()
    })
    mk(GAME_W / 2, y0 + gap * 3, '退出', 0x6a3020, () => {
      SFX.blip(360)
      closeOverlay()
      opts.onQuit()
    })

    unbindPtr = bindGamePointer(scene, GAME_W, GAME_H, (px, py) => {
      if (!frozen || gone || howtoOpen) return false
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
    if (gone || e.repeat || howtoOpen) return
    if (e.code === 'Escape') {
      e.preventDefault?.()
      if (frozen && overlay) closeOverlay()
      else openOverlay()
    }
  }

  const tick = () => {
    if (gone || howtoOpen) return
    const pad = connectedPads()[0] ?? null
    const startDown = padBtn(pad, 9)
    if (TouchInput.justPressed('start') || (startDown && !prevStart)) {
      if (frozen && overlay) closeOverlay()
      else openOverlay()
    }
    prevStart = startDown
  }

  scene.input.keyboard?.on('keydown', onKey)
  scene.events.on('update', tick)

  return {
    frozen: () => frozen || howtoOpen,
    destroy: () => {
      if (gone) return
      gone = true
      closeOverlay()
      scene.input.keyboard?.off('keydown', onKey)
      scene.events.off('update', tick)
    },
  }
}

/** Tiny howto card used from pause 「睇教學」— returns when 返回 is pressed. */
export function showPauseHowto(
  scene: Phaser.Scene,
  title: string,
  lines: string[],
): Promise<void> {
  return new Promise((resolve) => {
    const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 820)
    root.add(scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x000000, 0.6))
    root.add(
      scene.add
        .rectangle(GAME_W / 2, GAME_H / 2, Math.min(420, GAME_W - 40), Math.min(260, GAME_H - 40), 0x1a1210, 0.96)
        .setStrokeStyle(2, 0xc8902a),
    )
    root.add(
      scene.add
        .text(GAME_W / 2, GAME_H / 2 - 100, title, {
          fontFamily: FONT_UI,
          fontSize: '18px',
          color: '#ffe08a',
          stroke: '#2a1408',
          strokeThickness: 3,
        })
        .setOrigin(0.5),
    )
    root.add(
      scene.add
        .text(GAME_W / 2, GAME_H / 2 - 60, lines.join('\n'), {
          fontFamily: FONT_UI,
          fontSize: '13px',
          color: '#fff6e0',
          align: 'center',
          lineSpacing: 6,
          wordWrap: { width: Math.min(380, GAME_W - 80) },
        })
        .setOrigin(0.5, 0),
    )
    const bw = Math.max(120, isPhonePlay() ? 120 : 128)
    const bh = Math.max(48, isPhonePlay() ? 48 : 52)
    const bx = GAME_W / 2
    const by = GAME_H / 2 + 100
    root.add(scene.add.rectangle(bx, by, bw, bh, 0x2a6a3a, 0.95).setStrokeStyle(2, 0xc8902a))
    root.add(
      scene.add.text(bx, by, '返回', { fontFamily: FONT_UI, fontSize: '15px', color: '#fff8e8' }).setOrigin(0.5),
    )
    let done = false
    const finish = () => {
      if (done) return
      done = true
      unbind?.()
      scene.input.keyboard?.off('keydown', onKey)
      try {
        root.destroy(true)
      } catch {
        /* */
      }
      resolve()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') finish()
    }
    scene.input.keyboard?.on('keydown', onKey)
    const unbind = bindGamePointer(scene, GAME_W, GAME_H, (px, py) => {
      if (hitTestGame(px, py, bx, by, bw / 2, bh / 2)) {
        finish()
        return true
      }
      return false
    })
  })
}
