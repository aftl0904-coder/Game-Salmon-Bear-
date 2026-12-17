import Phaser from 'phaser'
import { floatText } from './fx'
import { GAME_W } from './display'
import { FONT_UI } from './ui/fonts'

export type EncounterWave = {
  side: 'L' | 'R'
  /** Original spawn X values from the level (species looked up from enemies[]). */
  from: number[]
}

export type EncounterDef = {
  x0: number
  x1: number
  waves: EncounterWave[]
}

export type EncounterEnemyDef = {
  x: number
  species: string
  elite?: boolean
  product?: boolean
}

type Phase =
  | 'idle'
  | 'locked'
  | 'wave'
  | 'waveClearWait'
  | 'warnNext'
  | 'soloExtra'
  | 'cleared'
  | 'done'

export type EncounterHooks = {
  scene: Phaser.Scene
  worldH: number
  floorY: () => number
  leadX: () => number
  heroes: () => Array<Phaser.Physics.Arcade.Sprite & { alive: boolean; x: number }>
  isSolo: () => boolean
  /** Spawn one enemy walking in from enterX; return the sprite. */
  spawn: (species: string, enterX: number, elite?: boolean, product?: boolean) => Phaser.Physics.Arcade.Sprite | null
  /** Alive encounter-tagged enemies. */
  liveTagged: () => Array<Phaser.Physics.Arcade.Sprite & { active: boolean; x: number; y: number; fsm?: string }>
  destroyTagged: () => void
  setCameraBounds: (x0: number, x1: number) => void
  clearCameraBounds: () => void
  onQuietStart?: () => void
  onQuietEnd?: () => void
  /** Optional Pupu — clamp inside lock with heroes. */
  pet?: () => Phaser.Physics.Arcade.Sprite | null
  /**
   * fix-play-9d: 2P partner still outside the arena — appear at destX with smoke.
   * Must not hard-setX via the per-frame clamp.
   */
  bringHeroIntoLock?: (
    hero: Phaser.Physics.Arcade.Sprite & { alive: boolean; x: number },
    destX: number,
  ) => void
}

const STUCK_MS = 8000
/** fix-play-7: if arena lock lasts this long while a hero still lives, force-clear. */
const ARENA_LOCK_MAX_MS = 45000
const WAVE_GAP_MS = 1000
const BANG_MS = 800
const SOLO_EXTRA_MS = 1000
const QUIET_MS = 600

/**
 * Generic camera-lock encounter (Encounter-1).
 * Enemies walk in from the indicated screen edge; total count comes from level data.
 */
export class EncounterController {
  private def: EncounterDef
  private roster: EncounterEnemyDef[]
  private hooks: EncounterHooks
  private phase: Phase = 'idle'
  private waveIdx = 0
  private timer = 0
  private bang?: Phaser.GameObjects.Text
  private stuckSince = new Map<object, number>()
  private entered = false
  /** ms since beginLock (fix-play-7 45s safety). */
  private lockElapsed = 0
  private forceCleared = false

  constructor(def: EncounterDef, roster: EncounterEnemyDef[], hooks: EncounterHooks) {
    this.def = def
    this.roster = roster
    this.hooks = hooks
  }

  /** Debug / PR note: ST-06 Encounter-1 lock window. */
  get lockBounds(): { x0: number; x1: number } {
    return { x0: this.def.x0, x1: this.def.x1 }
  }

  /** X values claimed by this encounter (skip normal s2Pending unlock). */
  claimedXs(): Set<number> {
    const s = new Set<number>()
    for (const w of this.def.waves) for (const x of w.from) s.add(x)
    return s
  }

  get active(): boolean {
    return this.phase !== 'idle' && this.phase !== 'done'
  }

  get finished(): boolean {
    return this.phase === 'done'
  }

  /** Call when heroes continue after death inside / during the encounter. */
  resetFromCheckpoint() {
    this.clearBang()
    this.hooks.destroyTagged()
    this.hooks.clearCameraBounds()
    this.hooks.onQuietEnd?.()
    this.phase = 'idle'
    this.waveIdx = 0
    this.timer = 0
    this.stuckSince.clear()
    this.entered = false
    this.lockElapsed = 0
    this.forceCleared = false
  }

  update(dt: number) {
    const lead = this.hooks.leadX()
    if (this.phase === 'done') return

    if (this.phase === 'idle') {
      // fix-play-9d: only start once the lead has truly walked in (past x0+60).
      // Starting at bare x0 let A1's inward Clamp yank the hero ~250px in one frame.
      if (lead >= this.def.x0 + 60 && lead <= this.def.x1) this.beginLock()
      return
    }

    // Keep heroes + Pupu inside while locked.
    // fix-play-9d: wall-only — stop outward motion at ±40. Never Clamp/setX a hero
    // who is still outside [x0,x1] into the arena (that was the 259px snap).
    if (this.phase !== 'cleared') {
      const lo = this.def.x0 + 40
      const hi = this.def.x1 - 40
      for (const h of this.hooks.heroes()) {
        if (!h.alive) continue
        if (h.x < this.def.x0 || h.x > this.def.x1) continue
        const body = h.body as Phaser.Physics.Arcade.Body | null
        if (h.x < lo) {
          h.x = lo
          if (body && body.velocity.x < 0) body.velocity.x = 0
        } else if (h.x > hi) {
          h.x = hi
          if (body && body.velocity.x > 0) body.velocity.x = 0
        }
      }
      const pet = this.hooks.pet?.()
      if (pet?.active && pet.x >= this.def.x0 && pet.x <= this.def.x1) {
        const body = pet.body as Phaser.Physics.Arcade.Body | null
        if (pet.x < lo) {
          pet.x = lo
          if (body && body.velocity.x < 0) body.velocity.x = 0
        } else if (pet.x > hi) {
          pet.x = hi
          if (body && body.velocity.x > 0) body.velocity.x = 0
        }
      }
      // Pull encounter enemies back into [x0, x1] if they leave.
      for (const e of this.hooks.liveTagged()) {
        if (!e.active) continue
        const ex = Phaser.Math.Clamp(e.x, this.def.x0 + 8, this.def.x1 - 8)
        if (ex !== e.x) {
          e.x = ex
          const body = e.body as Phaser.Physics.Arcade.Body | null
          if (body) body.velocity.x = 0
        }
      }
      // fix-play-7 / fix-play-9 A1: 45s softlock escape while any hero still alive.
      this.lockElapsed += dt
      if (
        !this.forceCleared &&
        this.lockElapsed >= ARENA_LOCK_MAX_MS &&
        this.hooks.heroes().some((h) => h.alive)
      ) {
        this.forceCleared = true
        floatText(
          this.hooks.scene,
          this.hooks.scene.cameras.main.scrollX + GAME_W / 2,
          this.hooks.floorY() - 140,
          '自動解鎖',
          '#ffe08a',
          { size: 18, dur: 1200 },
        )
        this.finishClear()
        return
      }
    }

    if (this.phase === 'wave') {
      this.tickStuck(dt)
      if (this.waveCleared()) {
        this.waveIdx++
        if (this.waveIdx >= this.def.waves.length) {
          this.finishClear()
        } else {
          this.phase = 'waveClearWait'
          this.timer = WAVE_GAP_MS
        }
      }
      return
    }

    if (this.phase === 'waveClearWait') {
      this.timer -= dt
      if (this.timer <= 0) {
        this.phase = 'warnNext'
        this.timer = BANG_MS
        this.showBang()
      }
      return
    }

    if (this.phase === 'warnNext') {
      this.timer -= dt
      if (this.timer <= 0) {
        this.clearBang()
        if (this.hooks.isSolo()) {
          this.phase = 'soloExtra'
          this.timer = SOLO_EXTRA_MS
        } else {
          this.spawnWave(this.waveIdx)
          this.phase = 'wave'
        }
      }
      return
    }

    if (this.phase === 'soloExtra') {
      this.timer -= dt
      if (this.timer <= 0) {
        this.spawnWave(this.waveIdx)
        this.phase = 'wave'
      }
      return
    }

    if (this.phase === 'cleared') {
      this.timer -= dt
      if (this.timer <= 0) {
        this.hooks.onQuietEnd?.()
        this.phase = 'done'
      }
    }
  }

  private beginLock() {
    if (this.entered) return
    this.entered = true
    this.lockElapsed = 0
    this.forceCleared = false
    // fix-play-9d: partner still outside → smoke in at x0+80 (never hard-pull clamp).
    const smokeX = this.def.x0 + 80
    for (const h of this.hooks.heroes()) {
      if (!h.alive) continue
      if (h.x < this.def.x0 || h.x > this.def.x1) {
        this.hooks.bringHeroIntoLock?.(h, smokeX)
      }
    }
    // ST-06 Encounter-1: camera bounds [x0,x1] (e.g. 2400–3100). Wave2 s7hop
    // (跳籠) is airOnly while grounded — if players never mid-air-hit, lock never
    // cleared via waveCleared(); 45s safety above force-unlocks.
    this.hooks.setCameraBounds(this.def.x0, this.def.x1)
    this.waveIdx = 0
    this.spawnWave(0)
    this.phase = 'wave'
  }

  private spawnWave(idx: number) {
    const wave = this.def.waves[idx]
    if (!wave) return
    const side = wave.side
    let stagger = 0
    // fix-play-9 A1: spawn inside [x0, x1] (never off-screen outside the lock).
    for (const homeX of wave.from) {
      const def = this.roster.find((r) => r.x === homeX)
      if (!def) continue
      const enterX =
        side === 'R'
          ? Math.min(this.def.x1 - 40, Math.max(this.def.x0 + 40, this.def.x1 - 48 - stagger * 40))
          : Math.max(this.def.x0 + 40, Math.min(this.def.x1 - 40, this.def.x0 + 48 + stagger * 40))
      stagger++
      const e = this.hooks.spawn(def.species, enterX, def.elite, def.product)
      if (e) {
        e.setData('encounter', true)
        e.setData('encounterHomeX', homeX)
        e.setFlipX(side === 'R')
        // Snap into bounds immediately if spawn helper nudged outside.
        e.x = Phaser.Math.Clamp(e.x, this.def.x0 + 8, this.def.x1 - 8)
        this.stuckSince.set(e, 0)
      }
    }
  }

  private waveCleared(): boolean {
    return this.hooks.liveTagged().length === 0
  }

  private tickStuck(dt: number) {
    const live = this.hooks.liveTagged()
    const floor = this.hooks.floorY()
    for (const e of live) {
      const out =
        e.y > floor + 80 ||
        e.x < this.def.x0 - 120 ||
        e.x > this.def.x1 + 120 ||
        !e.active ||
        e.fsm === 'DEAD'
      const prev = this.stuckSince.get(e) ?? 0
      if (out) {
        const next = prev + dt
        this.stuckSince.set(e, next)
        if (next >= STUCK_MS) {
          // Auto-clear stuck / fallen-out enemy.
          e.setData('encounter', false)
          try {
            ;(e as Phaser.Physics.Arcade.Sprite).disableBody?.(true, true)
            e.destroy?.()
          } catch {
            /* already gone */
          }
          this.stuckSince.delete(e)
        }
      } else {
        this.stuckSince.set(e, 0)
      }
    }
  }

  private showBang() {
    this.clearBang()
    const wave = this.def.waves[this.waveIdx]
    if (!wave) return
    const cam = this.hooks.scene.cameras.main
    const x =
      wave.side === 'R'
        ? cam.scrollX + (cam.displayWidth || GAME_W) - 36
        : cam.scrollX + 36
    const y = this.hooks.floorY() - 100
    this.bang = this.hooks.scene.add
      .text(x, y, '！', {
        fontFamily: FONT_UI,
        fontSize: '28px',
        color: '#ff3030',
        stroke: '#fff0a0',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(6000)
    this.hooks.scene.tweens.add({
      targets: this.bang,
      alpha: { from: 1, to: 0.35 },
      y: y - 12,
      duration: BANG_MS,
      yoyo: true,
      repeat: 0,
    })
  }

  private clearBang() {
    this.bang?.destroy()
    this.bang = undefined
  }

  private finishClear() {
    this.clearBang()
    this.hooks.destroyTagged()
    this.hooks.clearCameraBounds()
    const cam = this.hooks.scene.cameras.main
    floatText(this.hooks.scene, cam.scrollX + GAME_W / 2, this.hooks.floorY() - 120, '呼…', '#ffe08a', {
      size: 22,
      dur: 1400,
    })
    this.hooks.onQuietStart?.()
    this.phase = 'cleared'
    this.timer = QUIET_MS
  }
}

/** Collect enemy defs whose x appears in encounter wave.from lists. */
export function rosterForEncounter(
  enemies: EncounterEnemyDef[],
  def: EncounterDef,
): EncounterEnemyDef[] {
  const claim = new Set<number>()
  for (const w of def.waves) for (const x of w.from) claim.add(x)
  return enemies.filter((e) => claim.has(e.x))
}
