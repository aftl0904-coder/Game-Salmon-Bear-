import Phaser from 'phaser'
import { type EnemyHitResult } from './Enemy'
import { AnimEnemy, type Stage2Hooks } from './Stage2Enemies'
import { HoneyZombie } from './Stage4Enemies'
import { pickTarget, type HeroRef } from '../enemyAi'
import { actorDepth } from '../engine/depth'
import { isActorFrozen } from '../fx'
import { hasStage7Anim, stage7AnimTex, type Stage7AnimId } from '../stage7Art'
import type { AnimSetId } from '../heroAnims'
import { applyC2SheetDisplayScale, S7_SHEET_DISPLAY_SCALE } from '../c2EnemyScale'
import { GAME_W } from '../display'

/**
 * Stage 7 · 森友展銷中心 enemy variety (art-wire-2).
 * Behaviours unchanged; Manus sheets for hop / shield / can; charge keeps honeyzombie.
 *   1. ChargeHoneyZombie  鞭手飼養員 — warn → charge → rest (honeyzombie art)
 *   2. HopCage            跳籠 — hop; only hittable in air (s7hop)
 *   3. ShieldKeeper       盾兵 — front blocks; hit from behind (s7shield)
 *   4. CanThrower         罐頭兵 — stationary parabolic cans (s7can)
 */

type Ctx = { boy: HeroRef; girl: HeroRef | null; leadX: number; prevLeadX: number }

function bindStage7Sheet(enemy: AnimEnemy, id: Stage7AnimId, first: string) {
  if (!hasStage7Anim(enemy.scene, id)) return false
  enemy.set = id as AnimSetId
  enemy.setTexture(stage7AnimTex(id), 0)
  enemy.setOrigin(0.5, 1)
  enemy.clearTint()
  ;(enemy as unknown as { animName: string }).animName = ''
  enemy.anim(first)
  return true
}

/** Non-charge Stage7 walk speed (shield chase uses its own 16/28). Kept exported for QA/docs. */
export const WALK = 40
/** Charge-zombie patrol / charge base speed. */
export const CHARGE_WALK = 48
/** 48 × 4.58 ≈ 220 px/s charge. */
export const CHARGE_MUL = 4.58
export const CHARGE_DIST = 160
export const WARN_MS = 800
export const REST_MS = 1000
/** E2 hop aim — fix-play-7: interval ×0.8 (jump more often); hop tween slower (move ×0.5). */
export const HOP_CROUCH_MS = 640
export const HOP_REST_MS = 720
const HOP_AIM_JITTER = 16
const HOP_MELEE_DIST = 60
const HOP_ARC = 78
/** fix-play-7: hop travel duration ×2 → horizontal move speed ×0.5. */
const HOP_DUR_MELEE = 560
const HOP_DUR_AIM = 840
/** E1 shield turn — Alan fix-play-3: 2s window to hit the back. */
export const SHIELD_TURN_DELAY_MS = 2000
const SHIELD_TURN_ANIM_MS = 250
const SHIELD_TURN_COOLDOWN_MS = 800
const SHIELD_HINT_MS = 2000
/** Behind-hit stagger: stop moving and reset turn timer. */
const SHIELD_BEHIND_STAGGER_MS = 600
export const CAN_INTERVAL_MS = 3000
/** CanThrower visible wind-up before release (≥800ms). */
export const CAN_WIND_MS = 800

// ── 衝鋒蜜僵 ─────────────────────────────────────────────────────────────

/** See player → 800ms warn → charge ~220px/s for 160px → rest 1000ms. HP 9. */
export class ChargeHoneyZombie extends HoneyZombie {
  private phase: 'idle' | 'warn' | 'charge' | 'rest' = 'idle'
  private t = 0
  private dir: 1 | -1 = 1
  private chargeFrom = 0
  private flash: Phaser.GameObjects.Text | null = null

  constructor(scene: Phaser.Scene, x: number, hooks: Stage2Hooks) {
    super(scene, x, hooks)
    this.species = 's7charge'
    this.hp = this.maxHp = 9
    // art-wire-2：衝刺蜜殭保留原本 honeyzombie，唔加 s7-look tint／overlay。
    this.clearTint()
  }

  protected override defaultTint() {
    return 0xffffff
  }

  canHurtPlayer() {
    return this.active && this.fsm !== 'DEAD' && this.fsm !== 'HURT' && this.phase === 'charge' && this.contactCd <= 0
  }

  receiveHit(dmg: number, dir: number): EnemyHitResult {
    const r = super.receiveHit(dmg, dir)
    if (!r.killed && this.phase !== 'charge') {
      this.phase = 'rest'
      this.t = REST_MS * 0.5
      this.setVelocity(0, 0)
    }
    return r
  }

  override tick(dt: number, ctx: Ctx) {
    if (!this.active || this.fsm === 'DEAD') return
    const now = this.scene.time.now
    this.contactCd = Math.max(0, this.contactCd - dt)
    if (isActorFrozen(this, now)) return
    if (this.getData('leaping')) {
      this.setVelocity(0, 0)
      this.setDepth(actorDepth('enemy', this.lane, this.y))
      return
    }
    this.y = this.s2.floorY()
    if (this.fsm === 'HURT') {
      this.think -= dt
      if (this.think <= 0) this.setFsm('CHASE')
      this.setVelocity(0, 0)
      this.syncFlash()
      return
    }
    const tgt = pickTarget(this, ctx.boy, ctx.girl)
    const dx = tgt.x - this.x
    this.t += dt

    if (this.phase === 'idle') {
      this.setFlipX(dx < 0)
      this.anim(Math.abs(dx) < 46 ? 'reach' : 'walk')
      const speed = CHARGE_WALK
      this.setVelocityX(Math.abs(dx) < 8 ? 0 : Math.sign(dx) * speed)
      if (Math.abs(dx) < 280 && Math.abs(dx) > 36) {
        this.phase = 'warn'
        this.t = 0
        this.dir = (Math.sign(dx) || 1) as 1 | -1
        this.setVelocity(0, 0)
        this.flash?.destroy()
        this.flash = this.scene.add
          .text(this.x, this.y - this.displayHeight - 6, '！', {
            fontSize: '16px',
            color: '#ff6060',
            stroke: '#201008',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(this.depth + 5)
      }
    } else if (this.phase === 'warn') {
      this.setVelocity(0, 0)
      this.setFlipX(this.dir < 0)
      this.anim('reach')
      const blink = Math.floor(now / 80) % 2 === 0
      if (blink) this.setTint(0xff4040)
      else this.clearTint()
      this.syncFlash()
      if (this.t >= WARN_MS) {
        this.clearTint()
        this.flash?.destroy()
        this.flash = null
        this.phase = 'charge'
        this.t = 0
        this.chargeFrom = this.x
        this.setFsm('ATTACK')
        this.hitThis = false
        this.anim('walk')
        this.setVelocityX(this.dir * CHARGE_WALK * CHARGE_MUL)
      }
    } else if (this.phase === 'charge') {
      this.setFlipX(this.dir < 0)
      this.setVelocityX(this.dir * CHARGE_WALK * CHARGE_MUL)
      const body = this.body as Phaser.Physics.Arcade.Body
      const traveled = Math.abs(this.x - this.chargeFrom)
      if (traveled >= CHARGE_DIST || body.blocked.left || body.blocked.right || this.t > 2800) {
        this.phase = 'rest'
        this.t = 0
        this.setFsm('CHASE')
        this.setVelocity(0, 0)
      }
    } else {
      this.setVelocity(0, 0)
      this.anim('reach')
      this.anims.pause()
      if (this.t >= REST_MS) {
        this.anims.resume()
        this.phase = 'idle'
        this.t = 0
      }
    }
    this.setDepth(actorDepth('enemy', this.lane, this.y))
  }

  private syncFlash() {
    if (!this.flash) return
    this.flash.setPosition(this.x, this.y - this.displayHeight - 6).setDepth(this.depth + 5)
  }

  protected override die(dir: number) {
    this.flash?.destroy()
    this.flash = null
    super.die(dir)
  }

  override destroy(fromScene?: boolean) {
    this.flash?.destroy()
    this.flash = null
    super.destroy(fromScene)
  }
}

// ── 籠車 ───────────────────────────────────────────────────────────────

/** E2: aims landing at player (±16); crouch warn + shadow; melee if <60. HP 9. */
export class HopCage extends HoneyZombie {
  private phase: 'idle' | 'crouch' | 'hop' = 'idle'
  private t = 0
  private airborne = false
  private shadow: Phaser.GameObjects.Ellipse | null = null
  private readonly realArt: boolean

  constructor(scene: Phaser.Scene, x: number, hooks: Stage2Hooks) {
    super(scene, x, hooks)
    this.species = 's7hop'
    this.hp = this.maxHp = 9
    this.realArt = bindStage7Sheet(this, 's7hop', 'walk')
    if (this.realArt) applyC2SheetDisplayScale(this, 30, 44, S7_SHEET_DISPLAY_SCALE, 2)
    this.clearTint()
    this.t = Phaser.Math.Between(200, 700)
  }

  protected override defaultTint() {
    return 0xffffff
  }

  /** Grounded = immune (GameScene.damageEnemy checks airOnly). */
  airOnly() {
    return this.active && this.fsm !== 'DEAD' && !this.airborne
  }

  canHurtPlayer() {
    return this.active && this.fsm !== 'DEAD' && this.fsm !== 'HURT' && this.airborne && this.contactCd <= 0
  }

  private clearShadow() {
    this.shadow?.destroy()
    this.shadow = null
  }

  private showShadow(atX: number) {
    this.clearShadow()
    const floor = this.s2.floorY()
    this.shadow = this.scene.add
      .ellipse(atX, floor + 2, 36, 10, 0x101018, 0.45)
      .setDepth(actorDepth('enemy', this.lane, floor) - 1)
  }

  /** E2: crouch warn → hop to player X (±16), or melee bounce if <60px. */
  private beginHop(tgt: HeroRef) {
    const floor = this.s2.floorY()
    const dx = tgt.x - this.x
    const melee = Math.abs(dx) < HOP_MELEE_DIST
    const aim = melee
      ? this.x + (Math.sign(dx) || (this.flipX ? -1 : 1)) * 28
      : tgt.x + Phaser.Math.Between(-HOP_AIM_JITTER, HOP_AIM_JITTER)
    const toX = aim
    this.setFlipX(toX < this.x)
    this.phase = 'crouch'
    this.airborne = false
    this.y = floor
    this.setVelocity(0, 0)
    this.anim('walk')
    this.anims.pause()
    this.showShadow(toX)
    this.scene.time.delayedCall(HOP_CROUCH_MS, () => {
      if (!this.active || this.fsm === 'DEAD') {
        this.clearShadow()
        return
      }
      this.phase = 'hop'
      this.airborne = true
      this.anims.resume()
      this.anim('walk')
      const fromX = this.x
      const hop = this.scene.tweens.add({
        targets: this,
        x: toX,
        duration: melee ? HOP_DUR_MELEE : HOP_DUR_AIM,
        ease: 'Sine.easeInOut',
        onUpdate: (tw) => {
          if (!this.active) return
          const p = tw.progress
          this.y = floor - Math.sin(p * Math.PI) * (melee ? 36 : HOP_ARC)
          this.setVelocity(0, 0)
          ;(this.body as Phaser.Physics.Arcade.Body).reset(this.x, this.y)
          this.syncCostume()
        },
          onComplete: () => {
          if (!this.active) return
          this.x = toX
          this.y = floor
          // E2: landing hit — keep airborne flag for one contact window frame.
          this.airborne = true
          this.contactCd = 0
          this.phase = 'idle'
          this.t = HOP_REST_MS
          this.clearShadow()
          ;(this.body as Phaser.Physics.Arcade.Body).reset(this.x, this.y)
          this.setVelocity(0, 0)
          this.syncCostume()
          this.scene.time.delayedCall(120, () => {
            if (this.active) this.airborne = false
          })
        },
      })
      this.setData('hopTween', hop)
      void fromX
    })
  }

  override tick(dt: number, ctx: Ctx) {
    if (!this.active || this.fsm === 'DEAD') {
      this.clearShadow()
      return
    }
    const now = this.scene.time.now
    this.contactCd = Math.max(0, this.contactCd - dt)
    if (isActorFrozen(this, now)) {
      this.syncCostume()
      return
    }
    if (this.getData('leaping') || this.phase === 'crouch' || this.phase === 'hop') {
      this.setVelocity(0, 0)
      if (this.phase === 'crouch') {
        this.y = this.s2.floorY()
        this.airborne = false
      }
      this.syncCostume()
      return
    }
    if (this.fsm === 'HURT') {
      this.think -= dt
      if (this.think <= 0) this.setFsm('CHASE')
      if (!this.airborne) this.y = this.s2.floorY()
      this.setVelocity(0, 0)
      this.syncCostume()
      return
    }

    const tgt = pickTarget(this, ctx.boy, ctx.girl)
    const dx = tgt.x - this.x
    this.setFlipX(dx < 0)

    if (this.phase === 'idle') {
      this.airborne = false
      this.y = this.s2.floorY()
      this.setVelocity(0, 0)
      this.anim('walk')
      this.anims.pause()
      this.t -= dt
      if (this.t <= 0 && Math.abs(dx) < 420) this.beginHop(tgt)
    }
    this.setDepth(actorDepth('enemy', this.lane, this.y))
    this.syncCostume()
  }

  private syncCostume() {
    /* art-wire-2: cage is painted into the s7hop sheet */
  }

  protected override die(dir: number) {
    const hop = this.getData('hopTween') as Phaser.Tweens.Tween | undefined
    hop?.stop()
    this.airborne = false
    this.clearShadow()
    super.die(dir)
  }

  override destroy(fromScene?: boolean) {
    const hop = this.getData('hopTween') as Phaser.Tweens.Tween | undefined
    hop?.stop()
    this.clearShadow()
    super.destroy(fromScene)
  }
}

// ── 鐵閘板看守員 ───────────────────────────────────────────────────────────

/** Front blocks bullets (ding); must jump behind and hit the back. HP 6. E1 turn delay. */
export class ShieldKeeper extends AnimEnemy {
  /** Desired face: flipX true = facing left. */
  private wantFlipX: boolean | null = null
  private turnDelayLeft = 0
  private turnAnimLeft = 0
  private turnCooldownLeft = 0
  private hint: Phaser.GameObjects.Text | null = null

  private readonly realArt: boolean

  constructor(scene: Phaser.Scene, x: number, hooks: Stage2Hooks) {
    super(scene, x, hooks.floorY(), 'honeyzombie', hooks, 'walk')
    this.species = 's7shield'
    this.hp = this.maxHp = 6
    this.hurtMs = 240
    this.realArt = bindStage7Sheet(this, 's7shield', 'walk')
    if (this.realArt) applyC2SheetDisplayScale(this, 34, 44, S7_SHEET_DISPLAY_SCALE, 5)
    else this.bodyBox(30, 44)
    this.clearTint()
  }

  protected override defaultTint() {
    return 0xffffff
  }

  /** Same face-block rule as LobsterGuard / 霸鼻象 armour. */
  blocks(dir: number) {
    if (this.fsm === 'HURT' || this.fsm === 'DEAD') return false
    // During turn anim, shield is rotating — still blocks old face until flip commits.
    const face = this.flipX ? -1 : 1
    return dir === -face
  }

  canHurtPlayer() {
    return this.active && this.fsm !== 'DEAD' && this.fsm !== 'HURT' && this.contactCd <= 0
  }

  /** Behind hit: 600ms stagger (stop) + reset turn timer so the player can finish the kill. */
  receiveHit(dmg: number, dir: number): EnemyHitResult {
    const face = this.flipX ? -1 : 1
    const fromBehind = dir === face
    const r = super.receiveHit(dmg, dir)
    if (!r.killed && fromBehind) {
      this.think = Math.max(this.think, SHIELD_BEHIND_STAGGER_MS)
      this.wantFlipX = null
      this.turnDelayLeft = 0
      this.turnAnimLeft = 0
      this.clearHint()
    }
    return r
  }

  private clearHint() {
    this.hint?.destroy()
    this.hint = null
  }

  private tipX(x: number, label?: Phaser.GameObjects.Text | null) {
    const half = Math.max(24, (label?.width ?? 80) * 0.5)
    const cam = this.scene.cameras.main
    // fix-play-9 C: keep tip left of bottom-right pads (screen x ≤ GAME_W-280).
    const maxX = cam.scrollX + Math.min(GAME_W - half - 10, GAME_W - 280)
    return Phaser.Math.Clamp(x, cam.scrollX + half + 10, Math.max(cam.scrollX + half + 10, maxX))
  }

  private tipY() {
    // 24px above head (displayHeight from feet origin).
    return this.y - Math.max(this.displayHeight * 0.55, 40) - 24
  }

  private showHint() {
    this.clearHint()
    this.hint = this.scene.add
      .text(this.x, this.tipY(), '繞去後面打！', {
        fontFamily: 'sans-serif',
        fontSize: '13px',
        color: '#ffe080',
        stroke: '#201808',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(this.depth + 5)
    this.hint.setPosition(this.tipX(this.x, this.hint), this.tipY())
    this.scene.time.delayedCall(SHIELD_HINT_MS, () => this.clearHint())
  }

  tick(dt: number, ctx: Ctx) {
    if (!this.active || this.fsm === 'DEAD') {
      this.clearHint()
      return
    }
    const now = this.scene.time.now
    this.contactCd = Math.max(0, this.contactCd - dt)
    this.turnCooldownLeft = Math.max(0, this.turnCooldownLeft - dt)
    if (isActorFrozen(this, now)) {
      this.drawShield()
      return
    }
    this.y = this.s2.floorY()
    if (this.fsm === 'HURT') {
      this.think -= dt
      if (this.think <= 0) this.setFsm('CHASE')
      this.setVelocity(0, 0)
      this.drawShield()
      return
    }
    const tgt = pickTarget(this, ctx.boy, ctx.girl)
    const dx = tgt.x - this.x
    const desiredFlip = dx < 0

    // E1: delayed turn when player is behind.
    if (this.turnAnimLeft > 0) {
      this.turnAnimLeft -= dt
      this.setVelocity(0, 0)
      this.anim('reach')
      if (this.turnAnimLeft <= 0 && this.wantFlipX != null) {
        this.setFlipX(this.wantFlipX)
        this.wantFlipX = null
        this.turnCooldownLeft = SHIELD_TURN_COOLDOWN_MS
      }
      this.syncDepth()
      this.drawShield()
      this.hint?.setPosition(this.tipX(this.x, this.hint), this.tipY())
      return
    }

    if (desiredFlip !== this.flipX && this.turnCooldownLeft <= 0) {
      if (this.wantFlipX == null) {
        this.wantFlipX = desiredFlip
        this.turnDelayLeft = SHIELD_TURN_DELAY_MS
        this.showHint()
      }
      this.turnDelayLeft -= dt
      if (this.turnDelayLeft <= 0) {
        this.turnAnimLeft = SHIELD_TURN_ANIM_MS
        // flip commits at end of anim
      }
    } else if (desiredFlip === this.flipX) {
      // Player back in front — cancel pending turn.
      this.wantFlipX = null
      this.turnDelayLeft = 0
      this.clearHint()
    }

    const near = Math.abs(dx) < 100
    this.anim(near ? 'reach' : 'walk')
    // Slow chase while waiting to turn (player behind) — don't spin instantly.
    const chasingFront = desiredFlip === this.flipX
    this.setVelocityX(
      !chasingFront || Math.abs(dx) < 10 ? 0 : Math.sign(dx) * (near ? 16 : 28),
    )
    this.syncDepth()
    this.drawShield()
    this.hint?.setPosition(this.tipX(this.x, this.hint), this.tipY())
  }

  private drawShield() {
    /* art-wire-2: shield is in the s7shield sheet */
  }

  protected override die(dir: number) {
    this.clearHint()
    super.die(dir)
  }

  override destroy(fromScene?: boolean) {
    this.clearHint()
    super.destroy(fromScene)
  }
}

// ── 掟罐員 ───────────────────────────────────────────────────────────────

export type CanHooks = {
  floorY: () => number
  throwCan: (x: number, y: number, targetX: number) => void
}

/** Stands still; every 3s throws a parabolic feed-bucket that explodes on the ground. HP 9. */
export class CanThrower extends AnimEnemy {
  private cd = 900
  private wind = 0
  private ch: CanHooks
  private readonly realArt: boolean

  constructor(scene: Phaser.Scene, x: number, hooks: Stage2Hooks, ch: CanHooks) {
    super(scene, x, hooks.floorY(), 'honeyzombie', hooks, 'walk')
    this.species = 's7can'
    this.ch = ch
    this.hp = this.maxHp = 9
    this.hurtMs = 220
    this.realArt = bindStage7Sheet(this, 's7can', 'walk')
    if (this.realArt) applyC2SheetDisplayScale(this, 28, 44, S7_SHEET_DISPLAY_SCALE, 2)
    else this.bodyBox(28, 44)
    this.clearTint()
    this.cd = Phaser.Math.Between(600, 1200)
    this.anims.pause()
  }

  protected override defaultTint() {
    return 0xffffff
  }

  canHurtPlayer() {
    return false
  }

  receiveHit(dmg: number, dir: number): EnemyHitResult {
    const before = { x: this.x, y: this.y }
    const r = super.receiveHit(dmg, dir)
    this.setPosition(before.x, before.y)
    this.setVelocity(0, 0)
    return r
  }

  tick(dt: number, ctx: Ctx) {
    if (!this.active || this.fsm === 'DEAD') {
      return
    }
    const now = this.scene.time.now
    this.contactCd = Math.max(0, this.contactCd - dt)
    if (isActorFrozen(this, now)) {
      this.drawCan()
      return
    }
    this.setPosition(this.x, this.ch.floorY())
    this.setVelocity(0, 0)
    if (this.fsm === 'HURT') {
      this.think -= dt
      if (this.think <= 0) this.setFsm('CHASE')
      this.drawCan()
      return
    }
    const tgt = pickTarget(this, ctx.boy, ctx.girl)
    const dx = tgt.x - this.x
    this.face(dx)
    if (this.wind > 0) {
      this.wind -= dt
      this.anims.resume()
      this.anim(this.realArt ? 'warning' : 'reach')
      if (this.wind <= 0) {
        this.ch.throwCan(this.x + (this.flipX ? -12 : 12), this.y - 36, tgt.x)
        this.cd = CAN_INTERVAL_MS
        this.anim('walk')
        this.anims.pause()
      }
    } else {
      this.anim('walk')
      this.anims.pause()
      this.cd -= dt
      if (this.cd <= 0 && Math.abs(dx) < 460) {
        this.wind = CAN_WIND_MS
      }
    }
    this.syncDepth()
    this.drawCan()
  }

  private drawCan() {
    /* art-wire-2: can bag is in the s7can sheet */
  }

  protected override die(dir: number) {
    super.die(dir)
  }

  override destroy(fromScene?: boolean) {
    super.destroy(fromScene)
  }
}
