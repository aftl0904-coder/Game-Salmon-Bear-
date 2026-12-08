import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { GAME_H, GAME_W } from './engine/constants'
import { FONT_UI } from './ui/fonts'
import { TouchInput, isPhonePlay, type TouchBtn } from './touchInput'

export type PadLayout = 'lr' | 'ud' | 'dir4' | 'confirm' | 'lr-confirm' | 'dir4-confirm' | 'mash' | 'none'

type Spec = { btn: TouchBtn; x: number; y: number; label: string; w?: number; h?: number }

/**
 * Dedicated on-screen pads for minigames (fix-play-2).
 * Always mounts on phone; optional force for QA screenshots.
 * Labels match the tutorial glyphs so phone players never see A/D prompts alone.
 */
export function mountMinigamePads(
  scene: Phaser.Scene,
  layout: PadLayout = 'dir4-confirm',
  opts?: { force?: boolean },
): Phaser.GameObjects.Container | null {
  if (!opts?.force && !isPhonePlay()) return null

  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 420)
  root.setAlpha(0.62)

  const mk = (spec: Spec) => {
    const bw = spec.w ?? 54
    const bh = spec.h ?? 48
    const bg = scene.add
      .rectangle(spec.x, spec.y, bw, bh, 0x1a1420, 0.9)
      .setStrokeStyle(2, 0xffe08a, 0.95)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: false })
    const tx = scene.add
      .text(spec.x, spec.y, spec.label, {
        fontFamily: FONT_UI,
        fontSize: '14px',
        color: '#fff4d0',
        stroke: '#2a1810',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
    root.add([bg, tx])
    const setDown = (down: boolean) => {
      TouchInput.set(spec.btn, down)
      bg.setFillStyle(down ? 0xe07a4f : 0x1a1420, 0.9)
    }
    bg.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.preventDefault?.()
      setDown(true)
    })
    bg.on('pointerup', () => setDown(false))
    bg.on('pointerout', () => setDown(false))
    bg.on('pointerupoutside', () => setDown(false))
  }

  const lx = 58
  const ly = GAME_H - 42
  const rx = GAME_W - 58
  const ry = GAME_H - 44

  const leftRight = () => {
    mk({ btn: 'left', x: lx - 46, y: ly, label: '←', w: 54, h: 50 })
    mk({ btn: 'right', x: lx + 46, y: ly, label: '→', w: 54, h: 50 })
  }
  const upDown = () => {
    mk({ btn: 'up', x: lx, y: ly - 52, label: '↑', w: 54, h: 44 })
    mk({ btn: 'down', x: lx, y: ly, label: '↓', w: 54, h: 44 })
  }
  const dir4 = () => {
    mk({ btn: 'left', x: lx - 46, y: ly, label: '←', w: 52, h: 48 })
    mk({ btn: 'right', x: lx + 46, y: ly, label: '→', w: 52, h: 48 })
    mk({ btn: 'up', x: lx, y: ly - 50, label: '↑', w: 52, h: 44 })
    mk({ btn: 'down', x: lx, y: ly + 2, label: '↓', w: 52, h: 40 })
  }
  const confirm = () => {
    mk({ btn: 'attack', x: rx, y: ry, label: '確定', w: 64, h: 56 })
  }
  const mash = () => {
    mk({ btn: 'attack', x: rx, y: ry, label: '連撳', w: 68, h: 58 })
    mk({ btn: 'jump', x: rx - 62, y: ry - 4, label: '跳', w: 54, h: 52 })
  }

  switch (layout) {
    case 'none':
      break
    case 'lr':
      leftRight()
      break
    case 'ud':
      upDown()
      break
    case 'dir4':
      dir4()
      break
    case 'confirm':
      confirm()
      break
    case 'lr-confirm':
      leftRight()
      confirm()
      break
    case 'dir4-confirm':
      dir4()
      confirm()
      break
    case 'mash':
      mash()
      leftRight()
      break
  }

  // Start stays reachable during play for pause/skip flows.
  mk({ btn: 'start', x: GAME_W - 34, y: 54, label: 'Ⅱ', w: 48, h: 36 })

  scene.events.once('shutdown', () => {
    TouchInput.clearAll()
    root.destroy(true)
  })
  return root
}

/** Pad layout for each of the 20 minigame ids (stall / transit / scene). */
export function padLayoutFor(id: string): PadLayout {
  const key = id.replace(/^(stall-|transit-|bike-)/, '')
  switch (key) {
    case 'gacha':
    case 'pour':
    case 'sashimi':
    case 'shake':
    case 'timing':
      return 'mash'
    case 'flag':
      return 'none'
    case 'lantern':
    case 'goldfish':
    case 'recipe':
    case 'claw':
      return 'lr-confirm'
    case 'tilt':
    case 'memory':
    case 'umbrella':
    case 'kite':
    case 'ferry':
    case 'memory-pics':
    case 'stealth':
    case 'coffee-tray':
    case 'photo':
      return 'dir4-confirm'
    case 'bike-climb':
    case 'climb':
    case 'ride':
    case 'cage-chase':
      return 'mash'
    default:
      return 'dir4-confirm'
  }
}
