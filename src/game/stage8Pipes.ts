/**
 * Stage 8 · fake-honey pipe sprays + smashable valves (s8-1).
 * Cycle: warn (shake + drip) → on (hurt column, hazardHit −1) → idle.
 * Breaking a valve permanently shuts every pipe that references its id.
 * art-s8: uses Manus pipe/valve props when loaded.
 */
import Phaser from 'phaser'
import { LANE_FLOOR_Y } from './engine/lanes'
import { DEPTH } from './engine/depth'
import { burst } from './fx'
import { SFX } from './audio'

export type PipeSprayDef = {
  x: number
  w: number
  periodMs: number
  phaseMs: number
  warnMs: number
  onMs: number
  valve?: string
}

export type ValveDef = {
  id: string
  x: number
  hits: number
}

type PipeRuntime = {
  def: PipeSprayDef
  t: number
  column: Phaser.GameObjects.Rectangle
  drip: Phaser.GameObjects.Rectangle
  pipeImg: Phaser.GameObjects.Image | null
  shut: boolean
}

type ValveRuntime = {
  def: ValveDef
  hitsLeft: number
  broken: boolean
  spr: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image
  label: Phaser.GameObjects.Text
  useArt: boolean
}

export type Stage8PipeHooks = {
  scene: Phaser.Scene
  hurt: (hero: Phaser.Physics.Arcade.Sprite, dir: number) => void
  heroes: () => Phaser.Physics.Arcade.Sprite[]
}

export class Stage8Pipes {
  private pipes: PipeRuntime[] = []
  private valves: ValveRuntime[] = []
  private hooks: Stage8PipeHooks
  private hitCd = new WeakMap<object, number>()

  constructor(hooks: Stage8PipeHooks, sprays: PipeSprayDef[], valves: ValveDef[]) {
    this.hooks = hooks
    const sc = hooks.scene
    const hasValve =
      sc.textures.exists('s8-prop-valve-normal') || sc.textures.exists('aw5-valve')
    for (const v of valves) {
      let spr: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image
      if (hasValve) {
        const key = sc.textures.exists('aw5-valve') ? 'aw5-valve' : 's8-prop-valve-normal'
        spr = sc.add
          .image(v.x, LANE_FLOOR_Y, key, key === 'aw5-valve' ? 0 : undefined)
          .setOrigin(0.5, 1)
          .setDepth(DEPTH.BREAKABLE)
        if (key === 'aw5-valve') spr.setDisplaySize(36, 36)
      } else {
        spr = sc.add
          .rectangle(v.x, LANE_FLOOR_Y - 28, 22, 40, 0x6a8a9a, 1)
          .setStrokeStyle(2, 0xc8e0f0)
          .setDepth(DEPTH.BREAKABLE)
          .setOrigin(0.5, 1)
      }
      const label = sc.add
        .text(v.x, LANE_FLOOR_Y - 72, '閥', {
          fontSize: '11px',
          color: '#dff6ff',
          stroke: '#102028',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.BREAKABLE + 1)
      this.valves.push({ def: v, hitsLeft: v.hits, broken: false, spr, label, useArt: hasValve })
    }
    const hasPipe =
      sc.textures.exists('s8-prop-pipe-normal') || sc.textures.exists('aw5-pipe-straight')
    for (const p of sprays) {
      const column = sc.add
        .rectangle(p.x, LANE_FLOOR_Y, p.w, 8, 0xf0c040, 0.55)
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.HAZARD)
        .setVisible(false)
      const drip = sc.add
        .rectangle(p.x, LANE_FLOOR_Y - 110, 4, 10, 0xffe08a, 0.9)
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.HAZARD + 1)
        .setVisible(false)
      const pipeKey = sc.textures.exists('aw5-pipe-straight')
        ? 'aw5-pipe-straight'
        : 's8-prop-pipe-normal'
      const pipeImg = hasPipe
        ? sc.add.image(p.x, LANE_FLOOR_Y - 8, pipeKey).setOrigin(0.5, 1).setDepth(DEPTH.PROP - 1)
        : null
      if (pipeImg && pipeKey === 'aw5-pipe-straight') pipeImg.setDisplaySize(28, 56)
      this.pipes.push({
        def: p,
        t: ((p.phaseMs % p.periodMs) + p.periodMs) % p.periodMs,
        column,
        drip,
        pipeImg,
        shut: false,
      })
    }
  }

  destroy() {
    for (const p of this.pipes) {
      p.column.destroy()
      p.drip.destroy()
      p.pipeImg?.destroy()
    }
    for (const v of this.valves) {
      v.spr.destroy()
      v.label.destroy()
    }
    this.pipes = []
    this.valves = []
  }

  /** Sword / gun near a valve — 1P or 2P, no sync required. */
  tryHitValve(x: number, dir: number): boolean {
    for (const v of this.valves) {
      if (v.broken) continue
      if (Math.abs(x - v.def.x) > 40) continue
      v.hitsLeft -= 1
      burst(this.hooks.scene, v.def.x, LANE_FLOOR_Y - 36, 0xc8e8ff, 6)
      SFX.hit()
      if (!v.useArt && v.spr instanceof Phaser.GameObjects.Rectangle) {
        v.spr.setFillStyle(0x8ab0c0)
      }
      if (v.hitsLeft <= 0) this.breakValve(v, dir)
      return true
    }
    return false
  }

  private breakValve(v: ValveRuntime, dir: number) {
    v.broken = true
    if (v.useArt && v.spr instanceof Phaser.GameObjects.Image) {
      if (v.spr.texture.key === 'aw5-valve') {
        v.spr.setFrame(1)
      } else if (this.hooks.scene.textures.exists('s8-prop-valve-broken')) {
        v.spr.setTexture('s8-prop-valve-broken')
      } else {
        v.spr.setAlpha(0.45)
      }
    } else if (v.spr instanceof Phaser.GameObjects.Rectangle) {
      v.spr.setFillStyle(0x304048)
      v.spr.setAlpha(0.45)
    }
    v.label.setText('開')
    burst(this.hooks.scene, v.def.x, LANE_FLOOR_Y - 40, 0xffe08a, 14)
    burst(this.hooks.scene, v.def.x + dir * 8, LANE_FLOOR_Y - 24, 0xffaa44, 8)
    SFX.slam()
    SFX.kill()
    for (const p of this.pipes) {
      if (p.def.valve === v.def.id) {
        p.shut = true
        p.column.setVisible(false)
        p.drip.setVisible(false)
        if (p.pipeImg) p.pipeImg.setAlpha(0.35)
      }
    }
  }

  private setPipeTex(p: PipeRuntime, mode: 'normal' | 'shake' | 'spray') {
    if (!p.pipeImg) return
    const sc = this.hooks.scene
    const key =
      mode === 'spray'
        ? 's8-prop-pipe-spray'
        : mode === 'shake'
          ? sc.textures.exists('s8-prop-pipe-shake-left')
            ? Math.floor(p.t / 40) % 2 === 0
              ? 's8-prop-pipe-shake-left'
              : 's8-prop-pipe-shake-right'
            : 's8-prop-pipe-normal'
          : 's8-prop-pipe-normal'
    if (sc.textures.exists(key)) p.pipeImg.setTexture(key)
  }

  update(dt: number) {
    const now = this.hooks.scene.time.now
    for (const p of this.pipes) {
      if (p.shut) continue
      const cfg = p.def
      p.t = (p.t + dt) % cfg.periodMs
      const phase = p.t
      const warnEnd = cfg.warnMs
      const onEnd = cfg.warnMs + cfg.onMs
      if (phase < warnEnd) {
        const shake = Math.floor(phase / 40) % 2 === 0 ? -1 : 1
        p.drip.setVisible(true).setPosition(cfg.x + shake, LANE_FLOOR_Y - 100 - (phase / warnEnd) * 16)
        p.column.setVisible(false)
        this.setPipeTex(p, 'shake')
        p.pipeImg?.setPosition(cfg.x + shake, LANE_FLOOR_Y - 8)
      } else if (phase < onEnd) {
        const k = (phase - warnEnd) / cfg.onMs
        const h = 16 + Math.min(1, k * 2) * (LANE_FLOOR_Y - 40)
        p.column.setVisible(true).setPosition(cfg.x, LANE_FLOOR_Y).setSize(cfg.w, h).setDisplaySize(cfg.w, h)
        p.drip.setVisible(false)
        this.setPipeTex(p, 'spray')
        p.pipeImg?.setPosition(cfg.x, LANE_FLOOR_Y - 8)
        const half = cfg.w * 0.55
        for (const hero of this.hooks.heroes()) {
          if (!hero.active) continue
          if (Math.abs(hero.x - cfg.x) > half) continue
          if (hero.y < LANE_FLOOR_Y - h - 8) continue
          const until = this.hitCd.get(hero) ?? 0
          if (now < until) continue
          this.hitCd.set(hero, now + 450)
          const dir = hero.x >= cfg.x ? 1 : -1
          this.hooks.hurt(hero, dir)
        }
      } else {
        p.column.setVisible(false)
        p.drip.setVisible(false)
        this.setPipeTex(p, 'normal')
        p.pipeImg?.setPosition(cfg.x, LANE_FLOOR_Y - 8)
      }
    }
  }
}
