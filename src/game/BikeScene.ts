import { GAME_W, GAME_H } from './display'
import Phaser from 'phaser'
import { playSong, SFX, unlockAudio } from './audio'
import { TouchInput } from './touchInput'
import { mountMinigamePads, padLayoutFor } from './minigamePads'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { animTex, hasAnimSet, markHd, type AnimSetId } from './heroAnims'
import { p2Pad, btn as padBtn, padDir } from './gamepadBridge'
import meta from '../../data/anim/map-bike.json'
import { saveTransitionCoins } from './run'
import { gradeResult, showGradeResult, showSegmentBanner } from './minigameFramework'
import { showTutorial } from './minigames'
import { wireMinigamePause, showPauseHowto, type MinigamePauseCtl } from './minigamePause'

/**
 * 單車追逐 — auto-scrolling ride between any two stages (destination + song come from `to`; art is shared).
 * Jump rocks, logs and cones; ramps launch you; bee swarms fly at jump height (stay low);
 * honey puddles slow you. Coins carry over as continues. No damage — a crash just wobbles.
 *
 * bike-ride-2 · 1→2 ride：放大、三層視差、中段上斜／側風、Pupu 坐車尾。
 * bike-ride-2c：150s 限時；平路唔踩 60% 速；斜段停踩 1s 後 40px/s 後退。
 * bike-ride-2d：真輸入調速（撞障 0.55×0.8s）；驗收改 Playwright 鍵盤。
 * Minigame v1 · 6→7 「追籠車」：3 段轉線避障（不變）。
 */
type Kind = 'rock' | 'log' | 'cone' | 'puddle' | 'ramp' | 'swarm' | 'coin' | 'debris' | 'box' | 'trash' | 'cart'
type Lane = 0 | 1 | 2
type Obj = {
  kind: Kind
  x: number
  spr: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image
  done: boolean
  y: number
  lane?: Lane
  hitLogged?: boolean
  warn?: Phaser.GameObjects.Ellipse
}
type Rider = {
  set: AnimSetId
  spr: Phaser.GameObjects.Sprite
  shadow: Phaser.GameObjects.Ellipse
  x: number
  y: number
  vy: number
  air: boolean
  hurtUntil: number
  jumpKeys: () => boolean
  pedalKeys: () => boolean
  lane: Lane
}

export const DEST_NAMES: Record<number, string> = {
  2: '蜜樹丘',
  3: '月影夜市',
  4: '鹽霧工地',
  5: '△畝大廈',
  7: '森友展銷中心',
}

/** Chase road line (unchanged). */
const ROAD_Y_CHASE = 316
/** Ride: feet ≈ 78% screen height. */
const ROAD_Y_RIDE = Math.round(GAME_H * 0.78)
/**
 * bike-ride-2d tune (ride only, real input with hits):
 * ~8Hz mash + periodic jumps / 3–4 crashes → ~115–125s; 3Hz → ~140–150s; idle → timeout.
 * (2c sim ignored crash mash-reset + 0.55 slow — real play was ~75%/150s.)
 */
const SPEED = 240
const LENGTH = 31050
const CHASE_LENGTH = 24000
/** Ride countdown (seconds). Chase mode ignores this. */
const RIDE_TIME_LIMIT = 150
const RIDE_TIME_WARN = 20
/** Obstacle / puddle slow: 0.55× speed for this many ms. */
const HIT_SLOW_MS = 800
const G = 1500
/** Ride jump — clears tallest scaled obstacle (+20px). */
const RIDE_JUMP_V = -580
const RAMP_JUMP_V = -720
const RIDE_SCALE = 1.6
const RIDER_SCALE_BOY = 1.35 * RIDE_SCALE
const RIDER_SCALE_GIRL = 1.05 * RIDE_SCALE
const PUPU_OX = -28 * RIDE_SCALE
const PUPU_OY = -18 * RIDE_SCALE
const HILL_START = 0.35
const HILL_END = 0.65
const HILL_TILT = -8
const HILL_WARN_BEFORE = 1
/** Hill speed cap = BASE + MASH*boost (boost 0→1). Softer than old half-cap. */
const HILL_CAP_BASE = 0.55
const HILL_CAP_MASH = 0.25
/** Flat road with no pedaling: keep auto-scroll at 60% of base. */
const IDLE_FLAT_MUL = 0.6
const WIND_WARN = 1
const WIND_BLOW = 3
/** After 1s without 連撳 on hill, roll back at this px/s (floor = hill start). */
const ROLL_BACK = 40
const WIND_PUSH = 60
/** Pedal mash: +gain per JustDown; proportional decay so 3Hz ≠ 8Hz. */
const PEDAL_GAIN = 2.2
const MASH_DECAY_K = 2.5
const LANE_YS_OFF = [-34, 0, 34] as const
const CHASE_OBS = [18, 24, 30] as const
const CHASE_SPEED = [1.0, 1.2, 1.4] as const
const WARN_S = 0.8
const JUNK: Kind[] = ['trash', 'debris', 'box', 'cart']

/** Ride course: sparse → mid → dense. Distances within LENGTH. */
const COURSE: Array<[number, Kind]> = (() => {
  const out: Array<[number, Kind]> = []
  const push = (d: number, k: Kind) => out.push([Math.round(d), k])
  // Seg1 sparse (0–35%)
  const a = LENGTH * HILL_START
  let d = 500
  const kinds1: Kind[] = ['rock', 'coin', 'cone', 'coin', 'log', 'puddle', 'ramp', 'coin', 'swarm', 'rock']
  for (let i = 0; i < kinds1.length; i++) {
    d += 280 + (i % 3) * 40
    if (d >= a - 200) break
    push(d, kinds1[i]!)
  }
  // Seg2 hill (35–65%) — light obstacles, focus on climb/wind
  const b = LENGTH * HILL_END
  d = a + 400
  const kinds2: Kind[] = ['coin', 'rock', 'coin', 'cone', 'coin', 'log', 'coin']
  for (let i = 0; i < kinds2.length; i++) {
    d += 420
    if (d >= b - 200) break
    push(d, kinds2[i]!)
  }
  // Seg3 dense (65–100%)
  d = b + 200
  const kinds3: Kind[] = [
    'rock', 'cone', 'coin', 'log', 'coin', 'puddle', 'ramp', 'coin', 'swarm',
    'rock', 'log', 'cone', 'coin', 'rock', 'swarm', 'log', 'coin', 'cone',
    'puddle', 'ramp', 'coin', 'rock', 'log', 'coin', 'swarm', 'cone',
  ]
  for (let i = 0; i < kinds3.length; i++) {
    d += 180 + (i % 4) * 20
    if (d >= LENGTH - 300) break
    push(d, kinds3[i]!)
  }
  return out
})()

type ChaseSpawn = { d: number; kind: Kind; lane?: Lane; seg: number }

function buildChaseCourse(): ChaseSpawn[] {
  const out: ChaseSpawn[] = []
  const segEnds = [0.34, 0.67, 1].map((p) => Math.floor(CHASE_LENGTH * p))
  let cursor = 420
  let junkI = 0
  for (let seg = 1; seg <= 3; seg++) {
    const end = segEnds[seg - 1]!
    const n = CHASE_OBS[seg - 1]!
    const span = Math.max(400, end - cursor - 200)
    const step = span / (n + 0.5)
    for (let i = 0; i < n; i++) {
      cursor += step
      const lane = ((junkI + seg) % 3) as Lane
      out.push({ d: Math.round(cursor), kind: JUNK[junkI % JUNK.length]!, lane, seg })
      junkI++
      if (i % 2 === 1 && cursor + 80 < end) {
        out.push({ d: Math.round(cursor + 80), kind: 'coin', seg })
      }
    }
    cursor = end
  }
  return out
}

const CHASE_LINES = [
  '倫寶：轆印出咗後門。',
  '琪寶寶：轉線避障！',
  '倫寶：前面就係展銷。',
  '噗噗：噗！',
]

export class BikeScene extends Phaser.Scene {
  private riders: Rider[] = []
  private objs: Obj[] = []
  private dist = 0
  private speedMul = 1
  private slowUntil = 0
  private mid!: Phaser.GameObjects.TileSprite
  private road!: Phaser.GameObjects.TileSprite
  private far!: Phaser.GameObjects.TileSprite | Phaser.GameObjects.Image
  private skyFill: Phaser.GameObjects.TileSprite | Phaser.GameObjects.Rectangle | null = null
  private groundFill: Phaser.GameObjects.Rectangle | null = null
  private bigTree: Phaser.GameObjects.Image | null = null
  private treeDone = false
  private goalImg: Phaser.GameObjects.Image | null = null
  private coins = 0
  private crashes = 0
  private mash = 0
  private mult = 1
  private multText!: Phaser.GameObjects.Text
  private speedLines: Phaser.GameObjects.Rectangle[] = []
  private coinText!: Phaser.GameObjects.Text
  private marker!: Phaser.GameObjects.Rectangle
  private finished = false
  private padPrev: Record<string, boolean> = {}
  private toStage = 2
  private chase = false
  private practiceReturn = false
  private pauseCtl: MinigamePauseCtl | null = null
  private chaseJunkTotal = 0
  private chaseJunkHit = 0
  private chaseBaseMul = 1
  private chaseSeg = 1
  private sharedLane: Lane = 1
  private laneCd = 0
  private chaseCourse: ChaseSpawn[] = []
  private bannerBusy = false
  private laneKeys: {
    up: Phaser.Input.Keyboard.Key[]
    down: Phaser.Input.Keyboard.Key[]
  } | null = null
  /** Ride-only road Y / scale helpers. */
  private roadY = ROAD_Y_RIDE
  private hillAngle = 0
  private hillWarned = false
  private onHill = false
  private leavingHill = false
  private noPedal = 0
  private windPhase: 'idle' | 'warn' | 'blow' = 'idle'
  private windT = 0
  private windDone = 0
  private windLeaves: Phaser.GameObjects.Rectangle[] = []
  private pupu: Phaser.GameObjects.Sprite | null = null
  private pupuBoy: Rider | null = null
  private pupuBounce = 0
  private holdPedalFn: (() => boolean) | null = null
  private rideStartedAt = 0
  private hudHint: Phaser.GameObjects.Text | null = null
  /** Ride-only countdown HUD (chase keeps Esc hint only). */
  private timerText: Phaser.GameObjects.Text | null = null
  private timerFlash = false
  /** QA: skip physics for one posed screenshot. */
  private qaFreeze = false
  /** QA / debug: remaining ride seconds (null in chase). */
  __qaTimeLeft: number | null = null
  __qaTimedOut = false

  constructor() {
    super('bike')
  }

  init(data?: { to?: number; practiceReturn?: boolean }) {
    const to = data?.to ?? (this.registry.get('stageNo') as number | undefined) ?? 2
    this.chase = to === 7
    this.toStage = DEST_NAMES[to] ? to : this.chase ? 7 : 2
    this.practiceReturn = !!(data?.practiceReturn || this.registry.get('practiceReturn'))
  }

  private destName() {
    return DEST_NAMES[this.toStage] ?? DEST_NAMES[2]!
  }

  private courseLength() {
    return this.chase ? CHASE_LENGTH : LENGTH
  }

  private laneY(lane: Lane) {
    return this.roadY + (LANE_YS_OFF[lane] ?? 0)
  }

  preload() {
    const L = (k: string, f: string) => !this.textures.exists(k) && this.load.image(k, `/art/bike/${f}.png`)
    L('bike-far', 'far')
    L('bike-mid', 'mid')
    L('bike-road', 'road')
    for (const n of ['rock', 'log', 'cone', 'puddle', 'ramp']) L(`bike-${n}`, n)
    if (!this.textures.exists('bike-swarm'))
      this.load.spritesheet('bike-swarm', '/art/bike/swarm.png', {
        frameWidth: meta.swarm.frameWidth,
        frameHeight: meta.swarm.frameHeight,
      })
    if (this.chase) {
      if (!this.textures.exists('bike-c2-far')) this.load.image('bike-c2-far', '/art/bike-c2/far.png')
      if (!this.textures.exists('bike-c2-mid')) this.load.image('bike-c2-mid', '/art/bike-c2/mid.png')
      if (!this.textures.exists('bike-c2-goal')) this.load.image('bike-c2-goal', '/art/bike-c2/goal.png')
    }
    if (!this.chase) {
      // Hills tile (no baked tree) + independent honey-tree that scrolls once.
      if (!this.textures.exists('bike-hills')) {
        this.load.image('bike-hills', '/art/umb-scroll/mountains.png')
      }
      if (!this.textures.exists('bike-big-tree')) {
        this.load.image('bike-big-tree', '/art/props/honey-tree.png')
      }
      if (!this.textures.exists('bike-sky')) {
        this.load.image('bike-sky', '/art/umb-scroll/sky.png')
      }
    }
  }

  create() {
    for (const k of ['far', 'mid', 'road', 'rock', 'log', 'cone', 'puddle', 'ramp', 'swarm']) {
      if (this.textures.exists(`bike-${k}`)) markHd(this.textures.get(`bike-${k}`), meta.swarm.res)
    }
    this.riders = []
    this.objs = []
    this.dist = 0
    this.coins = 0
    this.crashes = 0
    this.finished = false
    this.speedMul = 1
    this.slowUntil = 0
    this.mash = 0
    this.mult = 1
    this.speedLines = []
    this.goalImg = null
    this.bigTree = null
    this.skyFill = null
    this.groundFill = null
    this.treeDone = false
    this.pupu = null
    this.pupuBoy = null
    this.pupuBounce = 0
    this.hillAngle = 0
    this.hillWarned = false
    this.onHill = false
    this.leavingHill = false
    this.noPedal = 0
    this.windPhase = 'idle'
    this.windT = 0
    this.windDone = 0
    this.windLeaves = []
    this.hudHint = null
    this.chaseJunkTotal = 0
    this.chaseJunkHit = 0
    this.chaseBaseMul = 1
    this.chaseSeg = 1
    this.sharedLane = 1
    this.laneCd = 0
    this.bannerBusy = false
    this.chaseCourse = this.chase ? buildChaseCourse() : []
    this.roadY = this.chase ? ROAD_Y_CHASE : ROAD_Y_RIDE
    this.rideStartedAt = 0
    this.timerText = null
    this.timerFlash = false
    this.__qaTimeLeft = null
    this.__qaTimedOut = false
    const W = GAME_W
    // bike-ride-2b: hill tilt corners show this sky colour instead of black.
    if (!this.chase) this.cameras.main.setBackgroundColor(0x87c8ef)
    this.cameras.main.fadeIn(400, this.chase ? 20 : 255, this.chase ? 18 : 250, this.chase ? 28 : 235)
    unlockAudio()
    playSong(this.chase ? 'stage5' : (`stage${Math.min(5, this.toStage)}` as 'stage2'))

    if (this.chase) {
      this.add.rectangle(0, 0, W, this.roadY + 8, 0x121018).setOrigin(0).setDepth(0)
      const hasC2 = this.textures.exists('bike-c2-far') && this.textures.exists('bike-c2-mid')
      if (hasC2) {
        this.far = this.add
          .image(W / 2, this.roadY - 4, 'bike-c2-far')
          .setOrigin(0.5, 1)
          .setDisplaySize(W, Math.round((GAME_H * 5) / 6))
        const mh = this.textures.get('bike-c2-mid').get().height
        this.mid = this.add.tileSprite(0, this.roadY + 4 - mh, W, mh, 'bike-c2-mid').setOrigin(0)
        this.road = this.add
          .tileSprite(0, this.roadY - 4, W, 40, 'bike-road')
          .setOrigin(0)
          .setAlpha(0.35)
          .setTint(0x3a3548)
        if (this.textures.exists('bike-c2-goal')) {
          this.goalImg = this.add
            .image(W - 70, this.roadY + 2, 'bike-c2-goal')
            .setOrigin(0.5, 1)
            .setScale(0.55)
            .setDepth(5)
        }
      } else {
        const farKey = this.textures.exists('s6-dome') ? 's6-dome' : 'bike-far'
        this.far = this.add
          .image(W / 2, this.roadY - 8, farKey)
          .setOrigin(0.5, 1)
          .setAlpha(0.55)
          .setTint(0x6a6080)
        const midKey = this.textures.exists('s6-factory-wall') ? 's6-factory-wall' : 'bike-mid'
        const mh = this.textures.get(midKey).get().height
        this.mid = this.add
          .tileSprite(0, this.roadY + 4 - Math.min(mh, 120), W, Math.min(mh, 120), midKey)
          .setOrigin(0)
          .setAlpha(0.85)
        this.road = this.add.tileSprite(0, this.roadY - 6, W, 52, 'bike-road').setOrigin(0).setTint(0x4a4558)
      }
      for (const ly of [0, 1, 2] as Lane[]) {
        this.add.rectangle(W / 2, this.laneY(ly) + 4, W, 2, 0xffe08a, 0.12).setDepth(2)
      }
    } else {
      // bike-ride-2b: sky + looping hills (no tree) + independent big tree @ 0.15× road.
      const skyKey = this.textures.exists('bike-sky') ? 'bike-sky' : null
      if (skyKey) {
        this.skyFill = this.add
          .tileSprite(W / 2, this.roadY - 2, Math.round(W * 1.6), Math.round(this.roadY * 1.35), skyKey)
          .setOrigin(0.5, 1)
          .setDepth(-1)
      } else {
        this.skyFill = this.add
          .rectangle(W / 2, this.roadY - 2, Math.round(W * 1.6), Math.round(this.roadY * 1.35), 0x7ec8f0, 1)
          .setOrigin(0.5, 1)
          .setDepth(-1)
      }
      const hillsKey = this.textures.exists('bike-hills')
        ? 'bike-hills'
        : this.textures.exists('bike-far')
          ? 'bike-far'
          : 'bike-mid'
      const farH = Math.round(this.roadY * 0.55)
      this.far = this.add
        .tileSprite(W / 2, this.roadY - 8, Math.round(W * 1.6), farH, hillsKey)
        .setOrigin(0.5, 1)
        .setDepth(0)
      const mh = this.textures.get('bike-mid').get().height
      const midH = Math.min(mh, Math.round(GAME_H * 0.42))
      this.mid = this.add
        .tileSprite(W / 2, this.roadY + 4, Math.round(W * 1.6), midH, 'bike-mid')
        .setOrigin(0.5, 1)
        .setDepth(1)
      this.road = this.add
        .tileSprite(W / 2, this.roadY + 20, Math.round(W * 1.6), 64, 'bike-road')
        .setOrigin(0.5, 0.5)
        .setDepth(2)
      // Oversized dirt slab under the road — covers bottom corners when tilted.
      this.groundFill = this.add
        .rectangle(W / 2, this.roadY + 120, Math.round(W * 2.2), Math.round(GAME_H * 1.4), 0x5a4030, 1)
        .setOrigin(0.5, 0)
        .setDepth(1.5)
      if (this.textures.exists('bike-big-tree')) {
        this.bigTree = this.add
          .image(W + 160, this.roadY + 4, 'bike-big-tree')
          .setOrigin(0.5, 1)
          .setDisplaySize(Math.round(200 * RIDE_SCALE), Math.round(280 * RIDE_SCALE))
          .setDepth(0.5)
      }
    }
    if (!this.anims.exists('bike-swarm-fly') && this.textures.exists('bike-swarm')) {
      this.anims.create({
        key: 'bike-swarm-fly',
        frames: this.anims.generateFrameNumbers('bike-swarm', { start: 0, end: 2 }),
        frameRate: 10,
        repeat: -1,
      })
    }

    const mode = (this.registry.get('playMode') as '1p' | '2p') || '2p'
    const solo = (this.registry.get('soloCast') as 'boy' | 'girl') || 'boy'
    const kb = this.input.keyboard!
    const k = (c: number) => kb.addKey(c, true)
    const G1 = [
      k(Phaser.Input.Keyboard.KeyCodes.G),
      k(Phaser.Input.Keyboard.KeyCodes.K),
      k(Phaser.Input.Keyboard.KeyCodes.W),
      k(Phaser.Input.Keyboard.KeyCodes.SPACE),
    ]
    const G2 = [
      k(Phaser.Input.Keyboard.KeyCodes.PERIOD),
      k(Phaser.Input.Keyboard.KeyCodes.UP),
      k(Phaser.Input.Keyboard.KeyCodes.NUMPAD_TWO),
    ]
    const p1 = () => G1.some((x) => Phaser.Input.Keyboard.JustDown(x)) || TouchInput.justPressed('jump')
    const p2 = () => G2.some((x) => Phaser.Input.Keyboard.JustDown(x)) || this.padJust(0)
    const A1 = [
      k(Phaser.Input.Keyboard.KeyCodes.F),
      k(Phaser.Input.Keyboard.KeyCodes.J),
      k(Phaser.Input.Keyboard.KeyCodes.D),
      k(Phaser.Input.Keyboard.KeyCodes.Z),
    ]
    const A2 = [k(Phaser.Input.Keyboard.KeyCodes.RIGHT), k(Phaser.Input.Keyboard.KeyCodes.NUMPAD_THREE)]
    const spaceKey = k(Phaser.Input.Keyboard.KeyCodes.SPACE)
    const jKey = k(Phaser.Input.Keyboard.KeyCodes.J)
    const a1 = () => A1.some((x) => Phaser.Input.Keyboard.JustDown(x)) || TouchInput.justPressed('attack')
    const a2 = () => A2.some((x) => Phaser.Input.Keyboard.JustDown(x)) || this.padJust(1)
    // Hill / side-wind hold: J／Space／手掣 B／觸控攻擊
    this.holdPedalFn = () =>
      jKey.isDown ||
      spaceKey.isDown ||
      A1.some((x) => x.isDown) ||
      TouchInput.isDown('attack') ||
      padBtn(p2Pad(), 1)
    const add = (set: AnimSetId, x: number, keys: () => boolean, pedal: () => boolean) => {
      const ok = hasAnimSet(this, set)
      const y0 = this.chase ? this.laneY(this.sharedLane) : this.roadY
      const scale = this.chase
        ? set === 'kibobo'
          ? 1.05
          : 1.35
        : set === 'kibobo'
          ? RIDER_SCALE_GIRL
          : RIDER_SCALE_BOY
      const spr = this.add
        .sprite(x, y0, ok ? animTex(set) : 'art-salmon')
        .setOrigin(0.5, 1)
        .setScale(scale)
        .setDepth(10)
      if (ok) spr.play(`${set}-bike-ride`)
      const shadow = this.add
        .ellipse(x, y0 + 2, 46 * (this.chase ? 1 : RIDE_SCALE), 6 * (this.chase ? 1 : RIDE_SCALE), 0x1a1008, 0.35)
        .setDepth(9)
      const rider: Rider = {
        set,
        spr,
        shadow,
        x,
        y: y0,
        vy: 0,
        air: false,
        hurtUntil: 0,
        jumpKeys: keys,
        pedalKeys: pedal,
        lane: this.sharedLane,
      }
      this.riders.push(rider)
      return rider
    }
    if (mode === '2p') {
      add('kibobo', 130, p2, a2)
      const boy = add('lunbo', 230, p1, a1)
      this.pupuBoy = boy
    } else {
      const r = add(solo === 'girl' ? 'kibobo' : 'lunbo', 190, p1, a1)
      this.pupuBoy = r
    }
    // Pupu on boy's rear seat (ride mode only; 2P → lunbo).
    if (!this.chase && this.pupuBoy && hasAnimSet(this, 'pupu')) {
      this.pupu = this.add
        .sprite(this.pupuBoy.x + PUPU_OX, this.pupuBoy.y + PUPU_OY, animTex('pupu'))
        .setOrigin(0.5, 1)
        .setScale(0.55 * RIDE_SCALE)
        .setDepth(11)
      if (this.anims.exists('pupu-idle')) this.pupu.play('pupu-idle')
    }
    if (this.chase) {
      this.laneKeys = {
        up: [
          k(Phaser.Input.Keyboard.KeyCodes.UP),
          k(Phaser.Input.Keyboard.KeyCodes.W),
          k(Phaser.Input.Keyboard.KeyCodes.NUMPAD_EIGHT),
        ],
        down: [
          k(Phaser.Input.Keyboard.KeyCodes.DOWN),
          k(Phaser.Input.Keyboard.KeyCodes.S),
          k(Phaser.Input.Keyboard.KeyCodes.NUMPAD_FIVE),
          k(Phaser.Input.Keyboard.KeyCodes.NUMPAD_TWO),
        ],
      }
    }

    const g = this.add.graphics().setDepth(50)
    g.fillStyle(0x1c120c, 0.85).fillRect(170, 8, 300, 14)
    g.fillStyle(0xc8902a, 1).fillRect(176, 14, 288, 2)
    this.add
      .text(474, 15, this.destName(), { fontFamily: FONT_UI, fontSize: '9px', color: '#ffd76a' })
      .setOrigin(0, 0.5)
      .setDepth(51)
    this.marker = this.add.rectangle(176, 15, 6, 8, 0xffe08a).setDepth(51)
    this.coinText = this.add
      .text(12, 8, '◎ 0', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#ffe08a',
        stroke: '#1a0e06',
        strokeThickness: 3,
      })
      .setDepth(51)
    this.multText = this.add
      .text(12, 26, '', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#ff9a3a',
        stroke: '#1a0e06',
        strokeThickness: 3,
      })
      .setDepth(51)
    this.add
      .text(W - 6, 26, 'Esc／Start　暫停', {
        fontFamily: FONT_UI,
        fontSize: '9px',
        color: '#fff',
        backgroundColor: '#00000066',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(1, 0)
      .setDepth(51)
    // bike-ride-2c: ride countdown top-right (chase unchanged).
    if (!this.chase) {
      this.timerText = this.add
        .text(W - 6, 8, `⏱ ${RIDE_TIME_LIMIT}`, {
          fontFamily: FONT_UI,
          fontSize: '14px',
          color: '#ffe08a',
          stroke: '#1a0e06',
          strokeThickness: 4,
        })
        .setOrigin(1, 0)
        .setDepth(51)
    }
    // bike-ride-2b: title above rider (top centre); fade after 2.5s — never cover the bike.
    const titleMsg = this.chase
      ? '追籠車！↑↓轉線避障\n攻擊鍵踩快　預警閃光'
      : '跳過障礙　上斜連撳　側風揸住 J／空白／B'
    const title = this.add
      .text(W / 2, 36, titleMsg, {
        fontFamily: FONT_TITLE,
        fontSize: '14px',
        color: '#ffd76a',
        stroke: '#3a1408',
        strokeThickness: 5,
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setDepth(51)
    this.tweens.add({
      targets: title,
      alpha: 0,
      delay: this.chase ? 3200 : 2500,
      duration: 500,
    })
    this.hudHint = this.add
      .text(W / 2, 58, '', {
        fontFamily: FONT_TITLE,
        fontSize: '18px',
        color: '#fff6e0',
        stroke: '#2a1408',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(52)
      .setAlpha(0)
    if (this.chase) this.playChaseLines()

    if (this.chase) {
      for (const s of this.chaseCourse) this.spawn(s.kind, s.d, s.lane)
      this.bannerBusy = true
      void showSegmentBanner(this, 1).then(() => {
        this.bannerBusy = false
      })
    } else {
      for (const [d, kind] of COURSE) this.spawn(kind, d)
    }

    // bike-ride-2b: wire pause AFTER tutorial so Enter／Space start the card (not pause).
    this.events.once('shutdown', () => {
      this.pauseCtl?.destroy()
      this.pauseCtl = null
    })
    void this.runTutorial()
  }

  private armPause() {
    if (this.pauseCtl) return
    this.pauseCtl = wireMinigamePause(this, {
      onQuit: () => this.skipAll(),
      onRestart: () => {
        this.scene.restart({ to: this.toStage, practiceReturn: this.practiceReturn })
      },
      onHowto: () =>
        showPauseHowto(
          this,
          this.chase ? '追籠車' : '單車上斜',
          this.chase
            ? ['↑↓ 轉線避障', '攻擊鍵踩快']
            : ['跳過障礙', '上斜連撳；側風揸住 J／空白／B'],
        ),
    })
  }

  private async runTutorial() {
    // Single card — Enter／Space 開始、Esc 略過 (same as other minis via showPartyTutorial).
    const pages = this.chase
      ? [
          {
            title: '追籠車',
            lines: ['↑↓／觸控上下轉線避障。', '攻擊鍵踩快；障礙有預警閃光。'],
            tip: '2P 共用三線，任一架到終點就得。Enter／Space 開始。',
          },
        ]
      : [
          {
            title: '單車上斜',
            lines: ['跳過石／木／錐；中段上斜要連撳。', '側風要揸住 J／空白／B。'],
            tip: 'Enter／Space 開始　Esc 略過。',
          },
        ]
    const id = this.chase ? 'bike-cage-chase' : 'bike-ride'
    const wasBusy = this.bannerBusy
    this.bannerBusy = true
    const choice = await showTutorial(this, id, pages)
    if (!this.scene.isActive()) return
    if (choice === 'skip') {
      this.armPause()
      this.skipAll()
      return
    }
    mountMinigamePads(this, padLayoutFor(id))
    this.bannerBusy = wasBusy
    this.rideStartedAt = this.time.now
    this.armPause()
  }

  private showHint(msg: string, holdMs = 1000) {
    if (!this.hudHint) return
    this.hudHint.setText(msg).setAlpha(1)
    this.tweens.killTweensOf(this.hudHint)
    this.tweens.add({
      targets: this.hudHint,
      alpha: 0,
      delay: holdMs,
      duration: 320,
    })
  }

  private padJust(i: number) {
    const p = p2Pad()
    const down = padBtn(p, i)
    const was = !!this.padPrev[i]
    this.padPrev[i] = down
    return down && !was
  }

  private padAxisJust(key: string, down: boolean) {
    const was = !!this.padPrev[key]
    this.padPrev[key] = down
    return down && !was
  }

  private playChaseLines() {
    let i = 0
    const show = () => {
      if (this.finished || i >= CHASE_LINES.length) return
      const line = CHASE_LINES[i++]!
      const t = this.add
        .text(GAME_W / 2, 210, line, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          color: '#fff6e0',
          backgroundColor: '#1a1210',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(55)
        .setAlpha(0)
      this.tweens.add({
        targets: t,
        alpha: 1,
        duration: 180,
        yoyo: true,
        hold: 1100,
        onComplete: () => {
          t.destroy()
          show()
        },
      })
    }
    this.time.delayedCall(400, show)
  }

  private spawn(kind: Kind, d: number, lane?: Lane) {
    const chaseKey: Partial<Record<Kind, string>> = {
      debris: 's6-debris',
      box: 's6-boxstack',
      trash: 'c2-prop-trash',
      cart: 'c2-prop-cart',
    }
    const aw6Coin = kind === 'coin' && this.textures.exists('aw6-coin-spin')
    const key =
      kind === 'coin'
        ? aw6Coin
          ? 'aw6-coin-spin'
          : 'fxa-coin-spin'
        : kind === 'swarm'
          ? 'bike-swarm'
          : chaseKey[kind]
            ? chaseKey[kind]!
            : `bike-${kind}`
    if (!this.textures.exists(key)) return
    const isJunk = kind === 'debris' || kind === 'box' || kind === 'trash' || kind === 'cart'
    if (this.chase && isJunk) this.chaseJunkTotal++
    const laneY = lane !== undefined ? this.laneY(lane) : this.roadY
    const y =
      kind === 'swarm'
        ? this.roadY - 64 * (this.chase ? 1 : RIDE_SCALE)
        : kind === 'coin'
          ? laneY - 58 * (this.chase ? 1 : RIDE_SCALE)
          : kind === 'puddle'
            ? this.roadY + 3
            : this.chase && isJunk
              ? laneY + 2
              : this.roadY + 2
    const spr = this.add.sprite(-100, y, key).setOrigin(0.5, 1).setVisible(false).setDepth(8)
    if (!this.chase) {
      spr.setScale(RIDE_SCALE)
      if (kind === 'coin') spr.setScale(RIDE_SCALE)
    }
    if (kind === 'box') spr.setScale(0.55)
    if (kind === 'debris') spr.setScale(0.9)
    if (kind === 'coin' && this.anims.exists('fxa-coin-spin')) spr.play('fxa-coin-spin')
    if (aw6Coin) spr.setDisplaySize(this.chase ? 24 : Math.round(24 * RIDE_SCALE), this.chase ? 24 : Math.round(24 * RIDE_SCALE))
    if (kind === 'swarm') spr.play('bike-swarm-fly')
    let warn: Phaser.GameObjects.Ellipse | undefined
    if (this.chase && isJunk && lane !== undefined) {
      warn = this.add.ellipse(180, laneY + 2, 52, 14, 0xff8040, 0).setDepth(8)
    }
    this.objs.push({ kind, x: d, spr, done: false, y, lane, hitLogged: false, warn })
  }

  private skipAll() {
    if (this.finished) return
    this.finish(true)
  }

  /** bike-ride-2c: countdown HUD + timeout fail (ride only). */
  private tickRideTimer(now: number) {
    if (this.chase || this.finished || !this.timerText) return
    if (!this.rideStartedAt) return
    const elapsed = (now - this.rideStartedAt) / 1000
    const left = Math.max(0, RIDE_TIME_LIMIT - elapsed)
    this.__qaTimeLeft = left
    const sec = Math.ceil(left)
    this.timerText.setText(`⏱ ${sec}`)
    if (left <= RIDE_TIME_WARN && left > 0) {
      this.timerText.setColor('#ff4040')
      if (!this.timerFlash) {
        this.timerFlash = true
        this.tweens.add({
          targets: this.timerText,
          alpha: { from: 1, to: 0.25 },
          duration: 280,
          yoyo: true,
          repeat: -1,
        })
      }
    } else if (left > RIDE_TIME_WARN) {
      this.timerText.setColor('#ffe08a')
      this.timerText.setAlpha(1)
      if (this.timerFlash) {
        this.timerFlash = false
        if (this.timerText) this.tweens.killTweensOf(this.timerText)
      }
    }
    if (left <= 0) this.failTimeUp()
  }

  /**
   * Time up: show「時間到！」1.5s, then practice→list / story→扣 continue 再試.
   */
  private failTimeUp() {
    if (this.finished || this.chase) return
    this.finished = true
    this.__qaTimedOut = true
    this.clearWindLeaves()
    if (this.timerText) this.tweens.killTweensOf(this.timerText)
    this.timerText?.setAlpha(1).setColor('#ff4040').setText('⏱ 0')
    SFX.hurt()
    const msg = this.add
      .text(GAME_W / 2, GAME_H / 2 - 20, '時間到！', {
        fontFamily: FONT_TITLE,
        fontSize: '28px',
        color: '#ff6060',
        stroke: '#1a0e06',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(80)
    this.time.delayedCall(1500, () => {
      try {
        msg.destroy()
      } catch {
        /* */
      }
      if (this.practiceReturn) {
        this.registry.remove('practiceReturn')
        this.scene.start('practice')
        return
      }
      // Story: spend one continue coin (命／續關幣), then retry the ride.
      const carry = Math.max(0, Math.floor((this.registry.get('carryCoins') as number | undefined) ?? 0))
      const next = Math.max(0, carry - 1)
      this.registry.set('carryCoins', next)
      saveTransitionCoins(this.toStage, next)
      this.scene.restart({ to: this.toStage, practiceReturn: false })
    })
  }

  private tickChaseLane(dt: number) {
    this.laneCd = Math.max(0, this.laneCd - dt)
    if (this.laneCd > 0) return
    const keys = this.laneKeys
    const keyUp = !!keys?.up.some((x) => Phaser.Input.Keyboard.JustDown(x))
    const keyDown = !!keys?.down.some((x) => Phaser.Input.Keyboard.JustDown(x))
    const p2y = padDir(p2Pad(), false)
    const up =
      keyUp ||
      TouchInput.justPressed('up') ||
      TouchInput.justPressed('jump') ||
      this.padAxisJust('p2up', p2y < -0.5)
    const down =
      keyDown ||
      TouchInput.justPressed('down') ||
      TouchInput.justPressed('crouch') ||
      this.padAxisJust('p2down', p2y > 0.5)
    let next = this.sharedLane
    if (up) next = Math.max(0, this.sharedLane - 1) as Lane
    else if (down) next = Math.min(2, this.sharedLane + 1) as Lane
    if (next !== this.sharedLane) {
      this.sharedLane = next
      this.laneCd = 0.18
      SFX.blip(520)
      for (const r of this.riders) {
        r.lane = this.sharedLane
        r.air = false
        r.vy = 0
      }
    }
  }

  private maybeAdvanceSeg(progress: number) {
    if (!this.chase || this.bannerBusy) return
    const next = progress < 0.34 ? 1 : progress < 0.67 ? 2 : 3
    if (next !== this.chaseSeg && next > this.chaseSeg) {
      this.chaseSeg = next
      this.chaseBaseMul = CHASE_SPEED[this.chaseSeg - 1] ?? 1
      this.bannerBusy = true
      void showSegmentBanner(this, this.chaseSeg as 1 | 2 | 3).then(() => {
        this.bannerBusy = false
      })
    }
  }

  private tickHill(dt: number) {
    if (this.chase) return
    const hillStartDist = LENGTH * HILL_START
    const hillEndDist = LENGTH * HILL_END
    // Warn 1s before hill (approx at current speed)
    if (!this.hillWarned && this.dist >= hillStartDist - SPEED * HILL_WARN_BEFORE) {
      this.hillWarned = true
      this.showHint('上斜喇！', 1000)
    }
    const wantHill = this.dist >= hillStartDist && this.dist < hillEndDist
    if (!wantHill && this.dist < hillStartDist) {
      // Dist seek / rollback before hill — clear climb state.
      this.onHill = false
      this.leavingHill = false
      this.windPhase = 'idle'
      if (Math.abs(this.hillAngle) > 0.2) this.hillAngle *= 0.85
    }
    if (wantHill && !this.onHill) {
      this.onHill = true
      this.leavingHill = false
      this.noPedal = 0
      // Schedule 2 side-winds inside the hill band
      this.windDone = 0
      this.windPhase = 'idle'
      this.windT = 0
    }
    if (this.onHill && this.dist >= hillEndDist && !this.leavingHill) {
      this.leavingHill = true
      this.onHill = false
      this.windPhase = 'idle'
      this.clearWindLeaves()
      this.tweens.add({
        targets: this,
        hillAngle: 0,
        duration: 1000,
        ease: 'Sine.out',
      })
    }
    if (this.onHill) {
      this.hillAngle += (HILL_TILT - this.hillAngle) * Math.min(1, dt * 3)
      this.tickWind(dt)
      const holding = !!this.holdPedalFn?.() || this.mash > 0.4
      if (!holding && this.mash <= 0.05) {
        this.noPedal += dt
        if (this.noPedal >= 1) {
          this.dist = Math.max(hillStartDist, this.dist - ROLL_BACK * dt)
        }
      } else {
        this.noPedal = 0
      }
    }
    this.applyHillTilt()
  }

  private tickWind(dt: number) {
    const hillStartDist = LENGTH * HILL_START
    const hillEndDist = LENGTH * HILL_END
    const span = hillEndDist - hillStartDist
    // Two winds at ~25% and ~70% of hill band
    const triggers = [hillStartDist + span * 0.25, hillStartDist + span * 0.7]
    if (this.windPhase === 'idle' && this.windDone < 2) {
      const nextAt = triggers[this.windDone]!
      if (this.dist >= nextAt - SPEED * 0.5 * WIND_WARN) {
        this.windPhase = 'warn'
        this.windT = 0
        this.showHint('側風嚟喇！', 1000)
        this.spawnWindLeaves()
      }
    } else if (this.windPhase === 'warn') {
      this.windT += dt
      this.blowLeaves(dt, 0.6)
      if (this.windT >= WIND_WARN) {
        this.windPhase = 'blow'
        this.windT = 0
      }
    } else if (this.windPhase === 'blow') {
      this.windT += dt
      this.blowLeaves(dt, 1.4)
      const holding = !!this.holdPedalFn?.()
      if (!holding) {
        this.dist = Math.max(hillStartDist, this.dist - WIND_PUSH * dt)
      }
      if (this.windT >= WIND_BLOW) {
        this.windPhase = 'idle'
        this.windDone++
        this.clearWindLeaves()
      }
    }
  }

  private spawnWindLeaves() {
    this.clearWindLeaves()
    for (let i = 0; i < 14; i++) {
      const leaf = this.add
        .rectangle(
          Phaser.Math.Between(GAME_W - 40, GAME_W + 60),
          Phaser.Math.Between(40, this.roadY - 40),
          Phaser.Math.Between(4, 9),
          Phaser.Math.Between(3, 6),
          Phaser.Math.RND.pick([0xc8a040, 0xa07030, 0xe0c060]),
          0.85,
        )
        .setDepth(40)
        .setAngle(Phaser.Math.Between(-40, 40))
      this.windLeaves.push(leaf)
    }
  }

  private blowLeaves(dt: number, mul: number) {
    for (const leaf of this.windLeaves) {
      leaf.x -= (120 + mul * 80) * dt
      leaf.y += Math.sin(this.time.now / 120 + leaf.x) * 20 * dt
      if (leaf.x < -20) {
        leaf.x = GAME_W + Phaser.Math.Between(10, 80)
        leaf.y = Phaser.Math.Between(40, this.roadY - 40)
      }
    }
  }

  private clearWindLeaves() {
    for (const leaf of this.windLeaves) leaf.destroy()
    this.windLeaves = []
  }

  private applyHillTilt() {
    if (this.chase) return
    const ang = this.hillAngle
    const tilting = this.onHill || this.leavingHill || Math.abs(ang) > 0.2
    // bike-ride-2b: oversized layers (≥1.45) + sky cam bg so 8° tilt never shows black.
    const sc = tilting ? 1.5 : 1
    if (this.skyFill) {
      this.skyFill.setAngle(ang)
      this.skyFill.setScale(sc * 1.1)
      this.skyFill.setPosition(GAME_W / 2, this.roadY - 2)
    }
    if (this.far instanceof Phaser.GameObjects.TileSprite) {
      this.far.setOrigin(0.5, 1)
      this.far.setPosition(GAME_W / 2, this.roadY - 8)
      this.far.setAngle(ang)
      this.far.setScale(sc)
    }
    this.mid.setOrigin(0.5, 1)
    this.mid.setPosition(GAME_W / 2, this.roadY + 4)
    this.mid.setAngle(ang)
    this.mid.setScale(sc)
    this.road.setOrigin(0.5, 0.5)
    this.road.setPosition(GAME_W / 2, this.roadY + 20)
    this.road.setAngle(ang)
    this.road.setScale(sc)
    if (this.groundFill) {
      this.groundFill.setPosition(GAME_W / 2, this.roadY + 8)
      this.groundFill.setAngle(ang)
      this.groundFill.setScale(sc)
      this.groundFill.setVisible(true)
    }
  }

  update(_t: number, dtMs: number) {
    if (this.finished) return
    if (this.pauseCtl?.frozen()) return
    if (this.qaFreeze) return
    const dt = Math.min(dtMs, 50) / 1000
    const now = this.time.now
    if (this.chase) this.tickChaseLane(dt)
    for (const r of this.riders) {
      if (r.pedalKeys()) {
        this.mash = Math.min(8, this.mash + PEDAL_GAIN)
        SFX.step()
      }
    }
    this.mash = Math.max(0, this.mash * Math.exp(-MASH_DECAY_K * dt))
    const boost = Phaser.Math.Clamp(this.mash / 6, 0, 1)
    this.mult = 1 + boost
    const len = this.courseLength()
    const progress = Math.min(1, this.dist / len)
    if (this.chase) {
      this.chaseBaseMul = CHASE_SPEED[this.chaseSeg - 1] ?? 1
      this.maybeAdvanceSeg(progress)
    }
    this.tickHill(dt)

    let target = ((now < this.slowUntil ? 0.55 : 1) + boost * 0.5) * (this.chase ? this.chaseBaseMul : 1)
    if (!this.chase && this.onHill) {
      // Hill: need 連撳; soft cap so light mash still climbs.
      const hillCap = HILL_CAP_BASE + HILL_CAP_MASH * boost
      target = Math.min(target, hillCap)
      // After 1s idle on slope: stop forward (tickHill rolls back at ROLL_BACK).
      if (this.noPedal >= 1) target = 0
    } else if (!this.chase && !this.onHill && boost < 0.08) {
      // Flat idle: keep auto-scroll at 60% of normal base speed.
      target = IDLE_FLAT_MUL * (now < this.slowUntil ? 0.55 : 1)
    }
    this.speedMul += (target - this.speedMul) * Math.min(1, dt * 4)
    this.multText.setText(
      this.chase
        ? `第${this.chaseSeg}段 ×${this.chaseBaseMul.toFixed(1)}${boost > 0.05 ? ` 踩×${this.mult.toFixed(1)}` : ''}`
        : this.onHill
          ? `上斜中${boost > 0.05 ? ' 踩！' : ' 連撳！'}${this.windPhase === 'blow' ? ' 側風！' : ''}`
          : boost > 0.05
            ? `踩！ ×${this.mult.toFixed(1)}`
            : '',
    )
    this.multText.setColor(boost > 0.7 ? '#ffd040' : boost > 0.35 ? '#ff9a3a' : '#c88050')
    this.drawSpeedLines(boost)
    const v = SPEED * this.speedMul
    if (!this.bannerBusy) this.dist += v * dt
    // Rolling / wind may have reduced dist already.
    if (!this.chase) this.tickRideTimer(now)
    const progress2 = Math.min(1, Math.max(0, this.dist / len))
    if (this.chase && this.goalImg) {
      this.goalImg.setScale(0.55 + progress2 * 0.7)
      this.goalImg.setX(GAME_W - 70 - progress2 * 30)
      if ('setAlpha' in this.far) this.far.setAlpha(0.85 + progress2 * 0.15)
    } else if (this.chase && 'setScale' in this.far) {
      this.far.setScale(1 + progress2 * 0.18)
    }
    // Parallax — hills tile @ 0.15; mid rail @ 0.45; road @ 1.0
    if (!this.chase && this.far instanceof Phaser.GameObjects.TileSprite) {
      this.far.tilePositionX += v * dt * 0.15
    }
    if (!this.chase && this.skyFill && 'tilePositionX' in this.skyFill) {
      ;(this.skyFill as Phaser.GameObjects.TileSprite).tilePositionX += v * dt * 0.08
    }
    this.mid.tilePositionX += v * dt * (this.chase ? 0.85 : 0.45)
    this.road.tilePositionX += v * dt
    // Big tree: independent image @ road×0.15; gone by ~40% progress, never returns.
    if (this.bigTree && !this.treeDone) {
      this.bigTree.x -= v * dt * 0.15
      this.bigTree.setAngle(this.hillAngle * 0.25)
      if (this.bigTree.x < -this.bigTree.displayWidth * 0.5 || progress2 >= 0.4) {
        this.bigTree.setVisible(false)
        this.treeDone = true
      }
    }
    this.marker.x = 176 + progress2 * 288

    for (const r of this.riders) {
      if (this.chase) {
        r.lane = this.sharedLane
        const ty = this.laneY(r.lane)
        r.y += (ty - r.y) * Math.min(1, dt * 14)
        r.air = false
        r.vy = 0
      } else {
        if (r.jumpKeys() && !r.air) {
          r.vy = RIDE_JUMP_V
          r.air = true
          SFX.jump()
          if (this.anims.exists(`${r.set}-bike-jump`)) r.spr.play(`${r.set}-bike-jump`)
        }
        if (r.air) {
          r.vy += G * dt
          r.y += r.vy * dt
          if (r.y >= this.roadY) {
            r.y = this.roadY
            r.vy = 0
            r.air = false
            SFX.land()
            if (this.anims.exists(`${r.set}-bike-ride`)) r.spr.play(`${r.set}-bike-ride`)
            // Pupu extra bounce on land
            if (r === this.pupuBoy) this.pupuBounce = 0.15
          }
        }
      }
      const hurt = now < r.hurtUntil
      r.spr.setPosition(r.x, Math.round(r.y)).setAlpha(hurt && Math.floor(now / 80) % 2 ? 0.4 : 1)
      const jumpAng = r.air ? -6 : 0
      r.spr.setAngle(hurt ? Math.sin(now / 40) * 6 : jumpAng + this.hillAngle)
      r.spr.anims.timeScale = this.speedMul
      r.shadow
        .setPosition(r.x, Math.round(r.y) + 2)
        .setScale(1.2 * (1 - Math.min(0.6, (this.roadY - r.y) / 150)))
        .setAngle(this.hillAngle)
    }

    // Pupu follows boy seat; bounce with jump + extra on land
    if (this.pupu && this.pupuBoy) {
      if (this.pupuBounce > 0) this.pupuBounce = Math.max(0, this.pupuBounce - dt)
      const bounceY = this.pupuBounce > 0 ? -6 * Math.sin((1 - this.pupuBounce / 0.15) * Math.PI) : 0
      this.pupu.setPosition(
        this.pupuBoy.x + PUPU_OX,
        Math.round(this.pupuBoy.y + PUPU_OY + bounceY),
      )
      this.pupu.setAngle(this.pupuBoy.spr.angle)
      this.pupu.setAlpha(this.pupuBoy.spr.alpha)
    }

    const hitScale = this.chase ? 1 : RIDE_SCALE
    for (const o of this.objs) {
      if (o.done) continue
      const sx = 200 + (o.x - this.dist)
      if (sx > 700) continue
      if (sx < -80) {
        o.done = true
        o.spr.destroy()
        o.warn?.destroy()
        continue
      }
      o.spr.setVisible(true).setX(sx).setAngle(this.hillAngle)
      if (o.kind === 'swarm') o.spr.setY(o.y + Math.sin(now / 160 + o.x) * 4)
      if (
        this.chase &&
        o.lane !== undefined &&
        (o.kind === 'debris' || o.kind === 'box' || o.kind === 'trash' || o.kind === 'cart')
      ) {
        const leadX = this.riders[0]?.x ?? 160
        const eta = (sx - leadX) / Math.max(1, v)
        if (eta > 0 && eta <= WARN_S) {
          o.spr.setTint(0xffaa66)
          if (o.warn) {
            o.warn.setAlpha(0.35 + 0.35 * Math.sin(now / 80))
            o.warn.setPosition(leadX + 40, this.laneY(o.lane) + 2)
          }
        } else {
          o.spr.clearTint()
          o.warn?.setAlpha(0)
        }
      }
      for (const r of this.riders) this.collide(r, o, sx, hitScale)
    }

    if (this.dist >= this.courseLength()) this.finish(false)
  }

  private drawSpeedLines(boost: number) {
    const want = Math.round(boost * 7)
    while (this.speedLines.length < want) {
      const y = Phaser.Math.Between(120, this.roadY - 10)
      const line = this.add
        .rectangle(Phaser.Math.Between(0, 640), y, Phaser.Math.Between(20, 60), 2, 0xfff0d0, 0.5)
        .setOrigin(0, 0.5)
        .setDepth(49)
      this.speedLines.push(line)
    }
    while (this.speedLines.length > want) this.speedLines.pop()?.destroy()
    for (const l of this.speedLines) {
      l.x -= 14 + boost * 22
      if (l.x < -70) {
        l.x = 660
        l.y = Phaser.Math.Between(120, this.roadY - 10)
      }
    }
  }

  private collide(r: Rider, o: Obj, sx: number, hitScale = 1) {
    if (o.done) return
    const dx = Math.abs(sx - r.x)
    const feet = r.y
    const now = this.time.now
    const s = hitScale
    switch (o.kind) {
      case 'coin':
        if (dx < 18 * s && feet - 60 * s < o.y && feet > o.y - 34 * s) {
          o.done = true
          o.spr.destroy()
          o.warn?.destroy()
          const got = Math.max(1, Math.round(this.mult))
          this.coins += got
          this.coinText.setText(`◎ ${this.coins}`)
          SFX.coin()
          if (got > 1) this.floatAt(o.spr.x, o.y - 30, `×${got}`, '#ffd040')
        }
        break
      case 'ramp':
        if (dx < 14 * s && !r.air) {
          r.vy = this.chase ? -640 : RAMP_JUMP_V
          r.air = true
          SFX.powerUp()
          if (this.anims.exists(`${r.set}-bike-jump`)) r.spr.play(`${r.set}-bike-jump`)
        }
        break
      case 'puddle':
        if (dx < 12 * s && !r.air && now > this.slowUntil) {
          this.slowUntil = now + HIT_SLOW_MS
          SFX.gulp()
          this.floatAt(r.x, r.y - 70, '黐住！', '#ffcc44')
        }
        break
      case 'swarm':
        if (dx < 22 * s && feet < this.roadY - 26 * s && now > r.hurtUntil) this.crash(r, '叮！')
        break
      case 'debris':
      case 'box':
      case 'trash':
      case 'cart':
        if (this.chase && o.lane !== undefined && r.lane !== o.lane) break
        if (
          dx < 20 * s &&
          feet > (o.lane !== undefined ? this.laneY(o.lane) : this.roadY) - 22 * s &&
          now > r.hurtUntil
        ) {
          if (this.chase && !o.hitLogged) {
            o.hitLogged = true
            this.chaseJunkHit++
          }
          this.crash(r, '撞到！')
        }
        break
      default:
        if (dx < 16 * s && feet > this.roadY - 18 * s && now > r.hurtUntil) this.crash(r, '撞到！')
    }
  }

  private crash(r: Rider, msg: string) {
    this.mash = 0
    this.mult = 1
    r.hurtUntil = this.time.now + 1100
    this.crashes++
    this.slowUntil = this.time.now + HIT_SLOW_MS
    SFX.hurt()
    this.cameras.main.shake(160, 0.006)
    this.floatAt(r.x, r.y - 70, msg, '#ff8a6a')
  }

  private floatAt(x: number, y: number, s: string, color: string) {
    const t = this.add
      .text(x, y, s, { fontFamily: FONT_UI, fontSize: '12px', color, stroke: '#1a0e06', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(60)
    this.tweens.add({ targets: t, y: y - 20, alpha: 0, duration: 700, onComplete: () => t.destroy() })
  }

  private finish(skipped: boolean) {
    if (this.finished) return
    this.finished = true
    this.clearWindLeaves()
    const elapsed = Math.round((this.time.now - this.rideStartedAt) / 1000)
    ;(this as Phaser.Scene & { __qaRideSec?: number }).__qaRideSec = elapsed
    console.log(`[bike-ride-2] finish elapsed=${elapsed}s dist=${Math.round(this.dist)} crashes=${this.crashes}`)
    const total = Math.max(1, this.chaseJunkTotal || CHASE_OBS.reduce((a, b) => a + b, 0))
    const good = skipped ? 0 : Math.max(0, total - this.chaseJunkHit)
    const graded = this.chase
      ? gradeResult(good, total, 'reaction', skipped, this.practiceReturn ? undefined : 'cage-chase')
      : null
    if (!this.practiceReturn) {
      const carry = ((this.registry.get('carryCoins') as number | undefined) ?? 5) + this.coins
      this.registry.set('carryCoins', carry)
      saveTransitionCoins(this.toStage, carry)
      this.registry.set('stageNo', this.toStage)
    }
    const W = GAME_W
    const startNext = () => {
      if (this.practiceReturn) {
        this.registry.remove('practiceReturn')
        this.scene.start('practice')
        return
      }
      this.scene.start('play')
    }
    const goNextFade = () => {
      this.cameras.main.fadeOut(500, 0, 0, 0)
      this.time.delayedCall(550, startNext)
    }
    if (graded) {
      if (!skipped) SFX.win()
      void showGradeResult(this, graded, { title: '追籠車' }).then(goNextFade)
      return
    }
    if (!skipped) {
      SFX.win()
      const box = this.add.container(W / 2, 150).setDepth(70)
      const bg = this.add.graphics()
      bg.fillStyle(0xc8902a, 1).fillRect(-132, -40, 264, 80)
      bg.fillStyle(0x1c120c, 0.96).fillRect(-130, -38, 260, 76)
      const arrive = `到咗${this.destName()}！`
      const a = this.add
        .text(0, -18, arrive, { fontFamily: FONT_TITLE, fontSize: '18px', color: '#ffd76a' })
        .setOrigin(0.5)
      const b = this.add
        .text(
          0,
          14,
          `金幣 ＋${this.coins}　撞到 ${this.crashes} 次${this.crashes === 0 ? '　完美！' : ''}　${elapsed}s`,
          {
            fontFamily: FONT_UI,
            fontSize: '12px',
            color: '#ffe9a8',
          },
        )
        .setOrigin(0.5)
      box.add([bg, a, b])
    }
    this.time.delayedCall(skipped ? 100 : 2400, () => this.cameras.main.fadeOut(500, 0, 0, 0))
    this.time.delayedCall(skipped ? 650 : 2950, startNext)
  }
}
