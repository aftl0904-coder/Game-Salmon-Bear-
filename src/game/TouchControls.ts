import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { TouchInput, isPhonePlay, type TouchBtn } from './touchInput'
import { GAME_H, GAME_W } from './engine/constants'
import { FONT_UI } from './ui/fonts'
import { hitTestGame, pointerToGame } from './fitCanvas'

const ALPHA = 0.55

type PadSpec = { btn: TouchBtn; x: number; y: number; label: string; w?: number; h?: number }
type PadHit = {
  btn: TouchBtn
  x: number
  y: number
  w: number
  h: number
  setDown: (down: boolean) => void
}

/**
 * Landscape phone HUD — stage 1 single-lane:
 * Left: ← → + 蹲；Right: 跳 / 攻 / 絕.
 * Pads sit in bottom corners so they don't cover mid-screen hero.
 *
 * fix-play-5: hit-test via live CSS→GAME_W×GAME_H (pointerToGame), NOT Phaser
 * setInteractive. UIScene HD camera midPoint can desync from CSS letterbox and
 * miss every pad; DOM mapping stays correct without touching ScaleManager /
 * displaySize / refresh / disableInteractive.
 */

/**
 * Hide / show UIScene combat pads (←→蹲／攻跳換絕) while a minigame owns the screen.
 * pads-hide: minigames mount their own pads; restore when they finish.
 * Never tear down / rebuild hit areas (that broke hold-jump after #219).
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

  const hits: PadHit[] = []
  const held = new Map<TouchBtn, boolean>()

  const mkBtn = (spec: PadSpec) => {
    const bw = spec.w ?? 52
    const bh = spec.h ?? 52
    const bg = scene.add
      .rectangle(spec.x, spec.y, bw, bh, 0x1a1420, 0.85)
      .setStrokeStyle(2, 0xffe08a, 0.9)
      .setScrollFactor(0)
    // Visual only — no Phaser interactive (fix-play-5).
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
      if (!root.visible || !root.active) {
        if (held.get(spec.btn)) {
          held.set(spec.btn, false)
          TouchInput.set(spec.btn, false)
          bg.setFillStyle(0x1a1420, 0.85)
        }
        return
      }
      held.set(spec.btn, down)
      TouchInput.set(spec.btn, down)
      bg.setFillStyle(down ? 0xe07a4f : 0x1a1420, 0.85)
    }
    hits.push({ btn: spec.btn, x: spec.x, y: spec.y, w: bw, h: bh, setDown })
  }

  const lx = 56
  const ly = GAME_H - 42
  mkBtn({ btn: 'left', x: lx - 50, y: ly, label: '←', w: 52, h: 48 })
  mkBtn({ btn: 'right', x: lx + 50, y: ly, label: '→', w: 52, h: 48 })
  mkBtn({ btn: 'crouch', x: lx, y: ly - 54, label: '蹲', w: 54, h: 48 })

  const rx = GAME_W - 58
  const ry = GAME_H - 46
  mkBtn({ btn: 'jump', x: rx, y: ry, label: '跳', w: 56, h: 56 })
  mkBtn({ btn: 'attack', x: rx - 60, y: ry - 6, label: '攻', w: 52, h: 52 })
  mkBtn({ btn: 'special', x: rx, y: ry - 64, label: '絕', w: 50, h: 48 })
  mkBtn({ btn: 'weaponSwitch', x: rx - 60, y: ry - 64, label: '換', w: 50, h: 48 })
  mkBtn({ btn: 'start', x: GAME_W - 36, y: 56, label: 'Ⅱ', w: 48, h: 48 })

  const canvas = scene.game.canvas
  let active: PadHit | null = null

  const hitAt = (gx: number, gy: number): PadHit | null => {
    if (!root.visible || !root.active) return null
    for (const h of hits) {
      if (hitTestGame(gx, gy, h.x, h.y, h.w / 2, h.h / 2)) return h
    }
    return null
  }

  const onDown = (ev: Event) => {
    if (!root.active || !root.visible) return
    const { x, y } = pointerToGame(scene, { x: 0, y: 0, event: ev }, GAME_W, GAME_H)
    const h = hitAt(x, y)
    if (!h) return
    // Only claim the gesture when we actually hit a pad — never block cutscene / tutorials.
    try {
      ev.preventDefault?.()
    } catch {
      /* */
    }
    if (active && active !== h) active.setDown(false)
    active = h
    h.setDown(true)
  }

  const onUp = () => {
    if (!active) return
    active.setDown(false)
    active = null
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('touchstart', onDown, { passive: false })
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('touchend', onUp)
  canvas.addEventListener('touchcancel', onUp)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('blur', onUp)

  const detach = () => {
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('touchstart', onDown)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('touchend', onUp)
    canvas.removeEventListener('touchcancel', onUp)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('blur', onUp)
    onUp()
    TouchInput.clearAll()
  }

  scene.events.once('shutdown', () => {
    detach()
    root.destroy(true)
  })

  return root
}
