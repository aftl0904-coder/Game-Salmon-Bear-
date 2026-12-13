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
  // Hide combat pads on UIScene *and* the caller (PracticeScene mounts its own).
  const seen = new Set<Phaser.Scene>()
  const scenes: Phaser.Scene[] = []
  const push = (s: Phaser.Scene | undefined | null) => {
    if (!s || seen.has(s)) return
    if (!s.sys?.settings || s.sys.settings.status === Phaser.Scenes.SHUTDOWN) return
    seen.add(s)
    scenes.push(s)
  }
  push(fromScene.scene.get('UIScene') as Phaser.Scene | undefined)
  push(fromScene)
  try {
    for (const s of fromScene.game.scene.getScenes(true)) push(s)
  } catch {
    /* */
  }
  let any = false
  for (const sc of scenes) {
    let root =
      (sc.children.getByName('touch-controls') as Phaser.GameObjects.Container | null) ?? null
    if (!root) {
      root =
        (sc.children.list.find((c) => c.name === 'touch-controls') as
          | Phaser.GameObjects.Container
          | undefined) ?? null
    }
    if (!root) continue
    any = true
    root.setVisible(visible)
    root.setActive(visible)
    root.setAlpha(visible ? ALPHA : 0)
  }
  if (!visible && any) TouchInput.clearAll()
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
  // Multi-touch: → + 跳 must stay held together (hold-jump / pit clears).
  // Single `active` pad (pre–fix-play-5 regression) released → when 跳 went down.
  const byPointer = new Map<string, PadHit>()
  const pressCount = new Map<TouchBtn, number>()

  const hitAt = (gx: number, gy: number): PadHit | null => {
    if (!root.visible || !root.active) return null
    for (const h of hits) {
      if (hitTestGame(gx, gy, h.x, h.y, h.w / 2, h.h / 2)) return h
    }
    return null
  }

  const clientToGame = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * GAME_W,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * GAME_H,
    }
  }

  const press = (h: PadHit, key: string) => {
    if (byPointer.has(key)) return
    byPointer.set(key, h)
    const n = (pressCount.get(h.btn) ?? 0) + 1
    pressCount.set(h.btn, n)
    if (n === 1) h.setDown(true)
  }

  const release = (key: string) => {
    const h = byPointer.get(key)
    if (!h) return
    byPointer.delete(key)
    const n = Math.max(0, (pressCount.get(h.btn) ?? 1) - 1)
    pressCount.set(h.btn, n)
    if (n === 0) h.setDown(false)
  }

  const releaseAll = () => {
    for (const key of [...byPointer.keys()]) release(key)
    pressCount.clear()
    TouchInput.clearAll()
  }

  const onTouchStart = (ev: TouchEvent) => {
    if (!root.active || !root.visible) return
    let hit = false
    for (let i = 0; i < ev.changedTouches.length; i++) {
      const t = ev.changedTouches.item(i)
      if (!t) continue
      const { x, y } = clientToGame(t.clientX, t.clientY)
      const h = hitAt(x, y)
      if (!h) continue
      hit = true
      press(h, `t:${t.identifier}`)
    }
    if (hit) {
      try {
        ev.preventDefault()
      } catch {
        /* */
      }
    }
  }

  const onTouchEnd = (ev: TouchEvent) => {
    for (let i = 0; i < ev.changedTouches.length; i++) {
      const t = ev.changedTouches.item(i)
      if (!t) continue
      release(`t:${t.identifier}`)
    }
  }

  // Mouse / pen only — touch already handled above (avoid double press on hybrid).
  const onPointerDown = (ev: PointerEvent) => {
    if (!root.active || !root.visible) return
    if (ev.pointerType === 'touch') return
    const { x, y } = pointerToGame(scene, { x: 0, y: 0, event: ev }, GAME_W, GAME_H)
    const h = hitAt(x, y)
    if (!h) return
    try {
      ev.preventDefault()
    } catch {
      /* */
    }
    press(h, `p:${ev.pointerId}`)
  }

  const onPointerUp = (ev: PointerEvent) => {
    if (ev.pointerType === 'touch') return
    release(`p:${ev.pointerId}`)
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('touchstart', onTouchStart, { passive: false })
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('touchend', onTouchEnd)
  canvas.addEventListener('touchcancel', onTouchEnd)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('blur', releaseAll)

  const detach = () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('touchstart', onTouchStart)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('touchend', onTouchEnd)
    canvas.removeEventListener('touchcancel', onTouchEnd)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('blur', releaseAll)
    releaseAll()
  }

  scene.events.once('shutdown', () => {
    detach()
    root.destroy(true)
  })

  return root
}
