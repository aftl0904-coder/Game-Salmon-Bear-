import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { TouchInput, isPhonePlay, type TouchBtn } from './touchInput'
import { GAME_H, GAME_W } from './engine/constants'
import { FONT_UI } from './ui/fonts'

const ALPHA = 0.55

type PadSpec = { btn: TouchBtn; x: number; y: number; label: string; w?: number; h?: number }

/**
 * Landscape phone HUD — stage 1 single-lane:
 * Left: ← → + 蹲；Right: 跳 / 攻 / 絕.
 * Pads sit in bottom corners so they don't cover mid-screen hero.
 */

/**
 * Hide / show UIScene combat pads (←→蹲／攻跳換絕) while a minigame owns the screen.
 * pads-hide: minigames mount their own pads; restore when they finish.
 */
export function setPhoneCombatPadsVisible(fromScene: Phaser.Scene, visible: boolean) {
  const ui = fromScene.scene.get('UIScene') as Phaser.Scene | undefined
  if (!ui?.sys?.settings || ui.sys.settings.status === Phaser.Scenes.SHUTDOWN) return
  let root =
    (ui.children.getByName('touch-controls') as Phaser.GameObjects.Container | null) ?? null
  if (!root) {
    root =
      (ui.children.list.find((c) => c.name === 'touch-controls') as
        | Phaser.GameObjects.Container
        | undefined) ?? null
  }
  if (!root) return
  root.setVisible(visible)
  root.setActive(visible)
  // fix-play-4: invisible alone is not enough on some WebViews — tear down hit areas so
  // UIScene (launched above `play`) cannot steal taps from party tutorials / minigames.
  const walk = (objs: Phaser.GameObjects.GameObject[] | undefined) => {
    for (const o of objs ?? []) {
      const any = o as Phaser.GameObjects.GameObject & {
        input?: unknown
        disableInteractive?: () => void
        setInteractive?: (cfg?: unknown) => void
        list?: Phaser.GameObjects.GameObject[]
      }
      if (!visible) {
        if (typeof any.disableInteractive === 'function' && any.input) any.disableInteractive()
      } else if (typeof any.setInteractive === 'function' && any.type === 'Rectangle') {
        // Only re-arm pad rectangles (labels stay non-hit).
        any.setInteractive({ useHandCursor: false })
      }
      if (any.list) walk(any.list)
    }
  }
  walk(root.list as Phaser.GameObjects.GameObject[] | undefined)
  if (!visible) {
    root.setAlpha(0)
    TouchInput.clearAll()
  } else {
    root.setAlpha(ALPHA)
  }
}

export function mountTouchControls(scene: Phaser.Scene): Phaser.GameObjects.Container | null {
  if (!isPhonePlay()) return null

  // Above transit/minigame frames (UI+260) so phone pads stay tappable (fix-play-1).
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 400)
  root.setName('touch-controls')
  root.setAlpha(ALPHA)

  const mkBtn = (spec: PadSpec) => {
    // fix-play-2 手機掣：加大 hit area（隱形 padding）＋略放大可見掣，低解像度易撳中。
    const bw = spec.w ?? 52
    const bh = spec.h ?? 52
    const bg = scene.add
      .rectangle(spec.x, spec.y, bw, bh, 0x1a1420, 0.85)
      .setStrokeStyle(2, 0xffe08a, 0.9)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: false })
    const tx = scene.add
      .text(spec.x, spec.y, spec.label, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        color: '#fff4d0',
        stroke: '#2a1810',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
    root.add([bg, tx])

    const setDown = (down: boolean) => {
      TouchInput.set(spec.btn, down)
      bg.setFillStyle(down ? 0xe07a4f : 0x1a1420, 0.85)
    }
    bg.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event?.preventDefault?.()
      setDown(true)
    })
    bg.on('pointerup', () => setDown(false))
    bg.on('pointerout', () => setDown(false))
    bg.on('pointerupoutside', () => setDown(false))
  }

  // Bottom-left cluster — clear of centre playfield (≥44×44, no overlap)
  const lx = 56
  const ly = GAME_H - 42
  mkBtn({ btn: 'left', x: lx - 50, y: ly, label: '←', w: 52, h: 48 })
  mkBtn({ btn: 'right', x: lx + 50, y: ly, label: '→', w: 52, h: 48 })
  mkBtn({ btn: 'crouch', x: lx, y: ly - 54, label: '蹲', w: 54, h: 48 })

  // Bottom-right actions
  const rx = GAME_W - 58
  const ry = GAME_H - 46
  mkBtn({ btn: 'jump', x: rx, y: ry, label: '跳', w: 56, h: 56 })
  mkBtn({ btn: 'attack', x: rx - 60, y: ry - 6, label: '攻', w: 52, h: 52 })
  mkBtn({ btn: 'special', x: rx, y: ry - 64, label: '絕', w: 50, h: 48 })
  // Weapon-switch (倫寶 連射/重擊, 琪寶寶 快劍/重劍) — 4th corner of the face-button
  // fan, between 攻 and 絕 so the cluster keeps the same "4 action keys" shape as the
  // keyboard/gamepad bindings (H / pad index 6, L2 on a standard layout — NOT R1, see
  // gamepadBridge.ts).
  mkBtn({ btn: 'weaponSwitch', x: rx - 60, y: ry - 64, label: '換', w: 50, h: 48 })
  // Start: pause in play, insert coin on the continue screen, skip in menus (≥44×44).
  mkBtn({ btn: 'start', x: GAME_W - 36, y: 56, label: 'Ⅱ', w: 48, h: 48 })

  scene.events.once('shutdown', () => {
    TouchInput.clearAll()
    root.destroy(true)
  })

  return root
}
