import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { GAME_H, GAME_W } from './engine/constants'
import { FONT_UI } from './ui/fonts'
import { TouchInput, isPhonePlay, type TouchBtn } from './touchInput'
import { setPhoneCombatPadsVisible } from './TouchControls'

export type PadLayout =
  | 'lr'
  | 'ud'
  | 'dir4'
  | 'confirm'
  | 'lr-confirm'
  | 'ud-confirm'
  | 'dir4-confirm'
  | 'mash'
  /** Gacha wheel timing — one large「停！」 (alias: stop). */
  | 'tap1'
  | 'stop'
  /** Gold charm pick — ← → 確定 only, ≥64×64 each. */
  | 'pick2'
  /** Minigame draws its own controls (flag red/blue, quiz 搶／A–D); only Start remains. */
  | 'own'

type Spec = { btn: TouchBtn; x: number; y: number; label: string; w?: number; h?: number }

const RELEASE_KEY = 'releaseMinigamePads'

/**
 * Dedicated on-screen pads for minigames (fix-play-2 / pads-hide).
 * Hides UIScene combat pads for the duration; call releaseMinigamePads when done
 * (or rely on scene shutdown).
 */
export function mountMinigamePads(
  scene: Phaser.Scene,
  layout: PadLayout = 'dir4-confirm',
  opts?: {
    force?: boolean
    confirmLabel?: string
    /** Override confirm pad position (fix-play-7 pour: keep clear of mould). */
    confirmX?: number
    confirmY?: number
    /** Override left-stick cluster (umbrella-scroll-1b: keep clear of 琪寶寶). */
    leftX?: number
    leftY?: number
  },
): Phaser.GameObjects.Container | null {
  if (!opts?.force && !isPhonePlay()) return null

  // pads-hide: never stack ←→蹲／攻跳換絕 under minigame pads.
  setPhoneCombatPadsVisible(scene, false)

  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 420)
  root.setName('minigame-pads')
  root.setAlpha(0.62)

  // controls-audit: every tappable pad ≥ 44×44 and no shared centre (no overlap).
  const MIN = 44
  const mk = (spec: Spec) => {
    const bw = Math.max(MIN, spec.w ?? 54)
    const bh = Math.max(MIN, spec.h ?? 48)
    const bg = scene.add
      .rectangle(spec.x, spec.y, bw, bh, 0x1a1420, 0.9)
      .setStrokeStyle(2, 0xffe08a, 0.95)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: false })
    const tx = scene.add
      .text(spec.x, spec.y, spec.label, {
        fontFamily: FONT_UI,
        fontSize: spec.label.length >= 2 && (spec.w ?? 0) >= 80 ? '18px' : '14px',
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

  const lx = opts?.leftX ?? 64
  const ly = opts?.leftY ?? GAME_H - 48
  const rx = opts?.confirmX ?? GAME_W - 58
  const ry = opts?.confirmY ?? GAME_H - 46
  const confirmLabel = opts?.confirmLabel ?? '確定'

  const leftRight = () => {
    mk({ btn: 'left', x: lx - 54, y: ly, label: '←', w: 54, h: 50 })
    mk({ btn: 'right', x: lx + 54, y: ly, label: '→', w: 54, h: 50 })
  }
  const upDown = () => {
    mk({ btn: 'up', x: lx, y: ly - 56, label: '↑', w: 54, h: 48 })
    mk({ btn: 'down', x: lx, y: ly, label: '↓', w: 54, h: 48 })
  }
  // Diamond D-pad: ←→ sit mid-height so they never overlap ↑↓ (≥44, centres clear).
  const dir4 = () => {
    mk({ btn: 'up', x: lx, y: ly - 56, label: '↑', w: 52, h: 48 })
    mk({ btn: 'down', x: lx, y: ly + 4, label: '↓', w: 52, h: 48 })
    mk({ btn: 'left', x: lx - 56, y: ly - 26, label: '←', w: 52, h: 48 })
    mk({ btn: 'right', x: lx + 56, y: ly - 26, label: '→', w: 52, h: 48 })
  }
  const confirm = () => {
    mk({ btn: 'attack', x: rx, y: ry, label: confirmLabel, w: 64, h: 56 })
  }
  const mash = () => {
    mk({ btn: 'attack', x: rx, y: ry, label: '連撳', w: 68, h: 58 })
    mk({ btn: 'jump', x: rx - 66, y: ry - 4, label: '跳', w: 54, h: 52 })
  }
  /** Gacha timing: one large 96×96 stop — no 連撳／跳／←→ clutter. */
  const tap1 = () => {
    mk({ btn: 'attack', x: GAME_W - 64, y: GAME_H - 56, label: '停！', w: 96, h: 96 })
  }
  /** Gold pick-2: left ←, mid-left →, right 確定 — each ≥64×64. */
  const pick2 = () => {
    mk({ btn: 'left', x: 48, y: ly, label: '←', w: 64, h: 64 })
    mk({ btn: 'right', x: 48 + 72, y: ly, label: '→', w: 64, h: 64 })
    mk({ btn: 'attack', x: GAME_W - 56, y: ly, label: '確定', w: 72, h: 64 })
  }

  switch (layout) {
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
    case 'ud-confirm':
      upDown()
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
    case 'tap1':
    case 'stop':
      tap1()
      break
    case 'pick2':
      pick2()
      break
    case 'own':
      // Flag / quiz draw their own hit targets — do not overlay ←→／攻／跳.
      break
  }

  // Start stays reachable during play for pause/skip flows (≥44×44).
  mk({ btn: 'start', x: GAME_W - 36, y: 56, label: 'Ⅱ', w: 48, h: 48 })

  let released = false
  const release = () => {
    if (released) return
    released = true
    TouchInput.clearAll()
    setPhoneCombatPadsVisible(scene, true)
    try {
      root.destroy(true)
    } catch {
      /* ignore */
    }
  }
  root.setData(RELEASE_KEY, release)
  scene.events.once('shutdown', release)
  return root
}

/** End minigame pads early (stall overlay finished; scene stays on play). */
export function releaseMinigamePads(root: Phaser.GameObjects.Container | null | undefined) {
  if (!root) return
  const fn = root.getData(RELEASE_KEY) as (() => void) | undefined
  if (typeof fn === 'function') fn()
  else {
    try {
      root.destroy(true)
    } catch {
      /* ignore */
    }
  }
}

/** Pad layout for each of the 20 minigame ids (stall / transit / scene). */
export function padLayoutFor(id: string): PadLayout {
  const key = id.replace(/^(stall-|transit-|bike-)/, '')
  switch (key) {
    case 'gacha':
      // Timing stop on the wheel — single「停！」 (not mash／跳). Charm pick mounts 'pick2' separately.
      return 'tap1'
    case 'pour':
      // Hold to pour — one confirm pad (label overridden to 撳住 at mount).
      return 'confirm'
    case 'sashimi':
    case 'timing':
      // Single press when pointer hits green — not mash.
      return 'confirm'
    case 'shake':
      // Alternate ←→ on the beat (Space also works as “current side”).
      return 'lr'
    case 'flag':
    case 'goldfish':
    case 'coffee-tray':
      // Own on-screen targets (紅／藍 or 搶／A–D) — never cover them with combat pads.
      return 'own'
    case 'lantern':
    case 'recipe':
    case 'claw':
      return 'lr-confirm'
    case 'umbrella':
      // fix-play-9 F: ←→ walk + 跳 (confirm renamed); no ↑↓ cluttering the path.
      return 'lr-confirm'
    case 'tilt':
    case 'memory':
    case 'kite':
    case 'ferry':
    case 'memory-pics':
    case 'stealth':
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
