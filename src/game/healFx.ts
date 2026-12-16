/**
 * Shared heal VFX (fx-heal-1) — programmatic, pixel-friendly, honey-gold + white.
 *
 * Tiers (do not change heal amounts — callers apply HP, then play):
 *  small  → Rising Pluses + Heal Number + Bar Fill
 *  medium → small + Glow
 *  large  → medium + Ground Circles + Light Pillar
 *
 * 2P: call once per healed hero. Mobile: hard cap on concurrent FX + plus count.
 */
import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { FONT_UI } from './ui/fonts'
import { EventBus, GameEvents } from './EventBus'

export const HEAL_GOLD = 0xf6c445
export const HEAL_GOLD_HEX = '#f6c445'
export const HEAL_WHITE = 0xffffff

export type HealTier = 'small' | 'medium' | 'large'

export type HealFxTarget = {
  x: number
  y: number
  /** Feet Y for ground circles / pillar (defaults to y). */
  feetY?: number
  /** Optional tintable sprite (hero) for Glow. */
  sprite?: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | null
  role?: 'boy' | 'girl'
}

export type HealFxOpts = {
  amount: number
  tier: HealTier
  /** HP before / after for HUD bar fill (optional — skips bar when omitted). */
  fromHp?: number
  toHp?: number
  maxHp?: number
  /**
   * Honey-jar / non-HP pickup juice: play world layers for the tier but skip
   * heal number + HP bar (amount may be 0).
   */
  visualOnly?: boolean
}

/** Concurrent world FX budget (2P both healing + double-tap pickup). */
const MAX_ACTIVE = 4
let activeFx = 0

const PLUS_COUNT = 8
const PLUS_RISE = 96
const NUM_RISE = 40
const NUM_DUR = 700
const GLOW_WHITE_MS = 60
const GLOW_GOLD_MS = 500
const CIRCLE_R = 130
const CIRCLE_DUR = 500
const BAR_DUR = 400
const PILLAR_W0 = 120
const PILLAR_DUR = 450

type Tintable = {
  active?: boolean
  setTint?: (c: number) => unknown
  clearTint?: () => unknown
  setTintMode?: (m: number) => unknown
}

function makePlus(scene: Phaser.Scene, x: number, y: number, color: number) {
  const c = scene.add.container(x, y).setDepth(DEPTH.FX + 6)
  const armH = scene.add.rectangle(0, 0, 9, 3, color, 1).setOrigin(0.5)
  const armV = scene.add.rectangle(0, 0, 3, 9, color, 1).setOrigin(0.5)
  c.add([armH, armV])
  return c
}

function risingPluses(scene: Phaser.Scene, x: number, y: number) {
  for (let i = 0; i < PLUS_COUNT; i++) {
    const ang = (Math.PI * 2 * i) / PLUS_COUNT + (Math.random() - 0.5) * 0.25
    const rad = 18 + Math.random() * 14
    const px = x + Math.cos(ang) * rad
    const py = y - 28 + Math.sin(ang) * rad * 0.35
    const color = i % 2 === 0 ? HEAL_GOLD : HEAL_WHITE
    const plus = makePlus(scene, px, py, color)
    plus.setAlpha(0.95)
    scene.tweens.add({
      targets: plus,
      y: py - PLUS_RISE,
      alpha: 0,
      duration: 520 + Math.random() * 180,
      ease: 'Cubic.out',
      onComplete: () => plus.destroy(),
    })
  }
}

function healNumber(scene: Phaser.Scene, x: number, y: number, amount: number) {
  const n = Math.max(1, Math.round(amount))
  const t = scene.add
    .text(x + 22, y - 48, `＋${n}`, {
      fontFamily: FONT_UI,
      fontSize: '18px',
      color: HEAL_GOLD_HEX,
      stroke: '#fff8e8',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
    .setDepth(DEPTH.FX + 8)
  scene.tweens.add({
    targets: t,
    y: t.y - NUM_RISE,
    alpha: 0,
    duration: NUM_DUR,
    ease: 'Cubic.out',
    onComplete: () => t.destroy(),
  })
}

function glowHero(scene: Phaser.Scene, sprite: Tintable | null | undefined) {
  const setTint = sprite?.setTint
  if (!sprite || typeof setTint !== 'function') return
  const tint = setTint.bind(sprite)
  sprite.setTintMode?.(Phaser.TintModes.FILL)
  tint(HEAL_WHITE)
  if (!scene.sys?.isActive?.() || !scene.time) return
  scene.time.delayedCall(GLOW_WHITE_MS, () => {
    if (!scene.sys?.isActive?.() || sprite.active === false) return
    tint(HEAL_GOLD)
    if (!scene.tweens) return
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: GLOW_GOLD_MS,
      onUpdate: (tw) => {
        if (!scene.sys?.isActive?.() || sprite.active === false) return
        // Ease gold → clear by switching to multiply mid-way, then clear.
        const v = tw.getValue() ?? 0
        if (v < 0.55) tint(HEAL_GOLD)
        else {
          sprite.setTintMode?.(Phaser.TintModes.MULTIPLY)
          sprite.clearTint?.()
        }
      },
      onComplete: () => {
        if (!scene.sys?.isActive?.() || sprite.active === false) return
        sprite.setTintMode?.(Phaser.TintModes.MULTIPLY)
        sprite.clearTint?.()
      },
    })
  })
}

function groundCircles(scene: Phaser.Scene, x: number, feetY: number) {
  for (let i = 0; i < 2; i++) {
    const ring = scene.add.ellipse(x, feetY + 1, 10, 4, HEAL_GOLD, 0).setDepth(DEPTH.FX - 1)
    ring.setStrokeStyle(2, i === 0 ? HEAL_GOLD : HEAL_WHITE, 0.95)
    ring.setScale(0.15)
    scene.tweens.add({
      targets: ring,
      scaleX: (CIRCLE_R * 2) / 10,
      scaleY: (CIRCLE_R * 0.55) / 4,
      alpha: 0,
      duration: CIRCLE_DUR + i * 60,
      delay: i * 50,
      ease: 'Cubic.out',
      onComplete: () => ring.destroy(),
    })
  }
}

function lightPillar(scene: Phaser.Scene, x: number, feetY: number) {
  const h = 160
  const g = scene.add.graphics().setDepth(DEPTH.FX + 1)
  const state = { w: PILLAR_W0, a: 0.55 }
  const draw = () => {
    g.clear()
    if (state.w < 1 || state.a <= 0.02) return
    g.fillStyle(HEAL_WHITE, state.a * 0.35)
    g.fillRect(x - state.w / 2, feetY - h, state.w, h)
    g.fillStyle(HEAL_GOLD, state.a * 0.55)
    g.fillRect(x - state.w * 0.22, feetY - h, state.w * 0.44, h)
  }
  draw()
  scene.tweens.add({
    targets: state,
    w: 0,
    a: 0,
    duration: PILLAR_DUR,
    ease: 'Cubic.in',
    onUpdate: draw,
    onComplete: () => g.destroy(),
  })
}

/** Emit HUD bar-fill request (UIScene owns the bars). */
function emitBarFill(opts: HealFxOpts & { role?: 'boy' | 'girl' }) {
  if (opts.fromHp === undefined || opts.toHp === undefined || opts.maxHp === undefined) return
  if (!opts.role) return
  if (opts.toHp <= opts.fromHp) return
  EventBus.emit(GameEvents.HEAL_BAR_FX, {
    role: opts.role,
    fromHp: opts.fromHp,
    toHp: opts.toHp,
    maxHp: opts.maxHp,
    duration: BAR_DUR,
  })
}

/**
 * Play heal VFX on one hero. Safe no-op when over budget.
 * Does not mutate HP — call after applying the heal.
 */
export function playHealFx(scene: Phaser.Scene, target: HealFxTarget, opts: HealFxOpts) {
  if (!scene?.sys?.isActive?.()) return
  const hpGain =
    opts.toHp !== undefined && opts.fromHp !== undefined ? opts.toHp - opts.fromHp : 0
  const hasHeal = opts.amount > 0 || hpGain > 0
  if (!hasHeal && !opts.visualOnly) return
  if (activeFx >= MAX_ACTIVE) {
    // Still show the number + bar so the heal reads; skip heavy particles.
    if (!opts.visualOnly && opts.amount > 0) healNumber(scene, target.x, target.y, opts.amount)
    if (!opts.visualOnly) emitBarFill({ ...opts, role: target.role })
    return
  }
  activeFx++
  const release = () => {
    activeFx = Math.max(0, activeFx - 1)
  }
  if (scene.sys?.isActive?.() && scene.time) {
    scene.time.delayedCall(
      Math.max(NUM_DUR, CIRCLE_DUR, PILLAR_DUR, GLOW_WHITE_MS + GLOW_GOLD_MS) + 40,
      () => {
        if (!scene.sys?.isActive?.()) {
          release()
          return
        }
        release()
      },
    )
  } else {
    window.setTimeout(release, Math.max(NUM_DUR, CIRCLE_DUR, PILLAR_DUR, GLOW_WHITE_MS + GLOW_GOLD_MS) + 40)
  }

  const feetY = target.feetY ?? target.y
  const chestY = target.y - 36
  const amount = opts.amount > 0 ? opts.amount : Math.max(0, hpGain)

  // 1 Rising Pluses — all tiers
  risingPluses(scene, target.x, chestY)
  // 2 Heal Number + 5 Bar Fill — only when HP actually moved
  if (!opts.visualOnly && amount > 0) {
    healNumber(scene, target.x, chestY, amount)
    emitBarFill({ ...opts, role: target.role })
  }

  if (opts.tier === 'medium' || opts.tier === 'large') {
    // 3 Glow
    glowHero(scene, target.sprite as Tintable | null | undefined)
  }
  if (opts.tier === 'large') {
    // 4 Ground Circles
    groundCircles(scene, target.x, feetY)
    // 6 Light Pillar
    lightPillar(scene, target.x, feetY)
  }
}

/** Convenience: play FX for every hero that gained HP. */
export function playHealFxForHeroes(
  scene: Phaser.Scene,
  heroes: Array<{
    alive?: boolean
    hp: number
    x: number
    y: number
    role?: string
    sprite?: Phaser.GameObjects.Sprite
  } | null | undefined>,
  before: Map<string, number>,
  tier: HealTier,
  maxHpOf: (h: { role?: string }) => number,
) {
  for (const h of heroes) {
    if (!h) continue
    const key = h.role ?? `${h.x}`
    const from = before.get(key) ?? h.hp
    const gained = h.hp - from
    if (gained <= 0) continue
    playHealFx(
      scene,
      {
        x: h.x,
        y: h.y,
        feetY: h.y,
        sprite: (h as { sprite?: Phaser.GameObjects.Sprite }).sprite ?? (h as unknown as Phaser.GameObjects.Sprite),
        role: h.role === 'girl' ? 'girl' : h.role === 'boy' ? 'boy' : undefined,
      },
      { amount: gained, tier, fromHp: from, toHp: h.hp, maxHp: maxHpOf(h) },
    )
  }
}
