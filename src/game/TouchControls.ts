import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { TouchInput, isPhonePlay, type TouchBtn } from './touchInput'
import { GAME_H, GAME_W } from './engine/constants'
import { FONT_UI } from './ui/fonts'
import { hitTestGame, pointerToGame } from './fitCanvas'

const ALPHA = 0.72
/** ui-kit-1: shrink combat pads to 85% of prior size. */
const SCALE = 0.85
const EDGE = 8
const MIN_HIT = 40

type PadSpec = {
  btn: TouchBtn
  x: number
  y: number
  label: string
  w: number
  h: number
  round: boolean
}
type PadHit = {
  btn: TouchBtn
  x: number
  y: number
  w: number
  h: number
  setDown: (down: boolean) => void
}

/**
 * Hide / show UIScene combat pads while a minigame owns the screen.
 */
export function setPhoneCombatPadsVisible(fromScene: Phaser.Scene, visible: boolean) {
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

/** Clamp pad center so visual+hit stay ≥EDGE from screen edges. */
function clampPad(x: number, y: number, w: number, h: number) {
  const hw = Math.max(w, MIN_HIT) / 2
  const hh = Math.max(h, MIN_HIT) / 2
  return {
    x: Phaser.Math.Clamp(x, EDGE + hw, GAME_W - EDGE - hw),
    y: Phaser.Math.Clamp(y, EDGE + hh, GAME_H - EDGE - hh),
  }
}

export function mountTouchControls(scene: Phaser.Scene): Phaser.GameObjects.Container | null {
  if (!isPhonePlay()) return null

  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 400)
  root.setName('touch-controls')
  root.setAlpha(ALPHA)

  const hits: PadHit[] = []
  const held = new Map<TouchBtn, boolean>()

  const mkBtn = (spec: PadSpec) => {
    const bw = Math.max(MIN_HIT, Math.round(spec.w * SCALE))
    const bh = Math.max(MIN_HIT, Math.round(spec.h * SCALE))
    const pos = clampPad(spec.x, spec.y, bw, bh)
    const round = spec.round
    const nKey = round ? 'ui2-touch-round-normal' : 'ui2-touch-square-normal'
    const pKey = round ? 'ui2-touch-round-pressed' : 'ui2-touch-square-pressed'
    let bg: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle
    if (scene.textures.exists(nKey)) {
      bg = scene.add.image(pos.x, pos.y, nKey).setDisplaySize(bw, bh).setScrollFactor(0)
      scene.textures.get(nKey).setFilter(Phaser.Textures.FilterMode.NEAREST)
    } else {
      bg = scene.add
        .rectangle(pos.x, pos.y, bw, bh, 0x1a1420, 0.85)
        .setStrokeStyle(2, 0xffe08a, 0.9)
        .setScrollFactor(0)
    }
    const tx = scene.add
      .text(pos.x, pos.y, spec.label, {
        fontFamily: FONT_UI,
        fontSize: '12px',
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
          if (bg instanceof Phaser.GameObjects.Image && scene.textures.exists(nKey)) bg.setTexture(nKey)
          else if (bg instanceof Phaser.GameObjects.Rectangle) bg.setFillStyle(0x1a1420, 0.85)
        }
        return
      }
      held.set(spec.btn, down)
      TouchInput.set(spec.btn, down)
      if (bg instanceof Phaser.GameObjects.Image) {
        const key = down && scene.textures.exists(pKey) ? pKey : nKey
        if (scene.textures.exists(key)) bg.setTexture(key)
      } else {
        bg.setFillStyle(down ? 0xe07a4f : 0x1a1420, 0.85)
      }
    }
    hits.push({ btn: spec.btn, x: pos.x, y: pos.y, w: bw, h: bh, setDown })
  }

  // Prior layout × 0.85, then clamp to EDGE.
  const lx = 56
  const ly = GAME_H - 42
  mkBtn({ btn: 'left', x: lx - 50, y: ly, label: '←', w: 52, h: 48, round: true })
  mkBtn({ btn: 'right', x: lx + 50, y: ly, label: '→', w: 52, h: 48, round: true })
  mkBtn({ btn: 'crouch', x: lx, y: ly - 54, label: '蹲', w: 54, h: 48, round: false })

  const rx = GAME_W - 58
  const ry = GAME_H - 46
  mkBtn({ btn: 'jump', x: rx, y: ry, label: '跳', w: 56, h: 56, round: true })
  mkBtn({ btn: 'attack', x: rx - 60, y: ry - 6, label: '攻', w: 52, h: 52, round: true })
  mkBtn({ btn: 'special', x: rx, y: ry - 64, label: '絕', w: 50, h: 48, round: false })
  mkBtn({ btn: 'weaponSwitch', x: rx - 60, y: ry - 64, label: '換', w: 50, h: 48, round: false })
  // Pause — top-right, clear of stage plaque / place labels.
  mkBtn({ btn: 'start', x: GAME_W - 28, y: 48, label: '', w: 48, h: 48, round: false })
  // Swap last pad label with pause icon if available.
  const pauseHit = hits[hits.length - 1]!
  const pauseKids = root.list.slice(-2)
  const pauseBg = pauseKids[0]
  const pauseTx = pauseKids[1]
  if (pauseTx && 'setText' in pauseTx) {
    if (scene.textures.exists('ui2-icon-pause')) {
      ;(pauseTx as Phaser.GameObjects.Text).setVisible(false)
      const ic = scene.add
        .image(pauseHit.x, pauseHit.y, 'ui2-icon-pause')
        .setDisplaySize(28, 28)
        .setScrollFactor(0)
      scene.textures.get('ui2-icon-pause').setFilter(Phaser.Textures.FilterMode.NEAREST)
      root.add(ic)
    } else {
      ;(pauseTx as Phaser.GameObjects.Text).setText('Ⅱ')
    }
  }
  void pauseBg

  const canvas = scene.game.canvas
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
