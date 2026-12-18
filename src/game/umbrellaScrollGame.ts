/**
 * umbrella-scroll-1 / 1b — 「撐傘送熊下山」橫向捲動版。
 * 三層視差；琪寶寶 x≈33%、高 22%；→175／←80；跳水氹；淋濕 0/20；120s。
 * 1b：road 30% 底貼齊、GROUND_Y≈74%、山腳蓋過路頂≥30px、傘柄對準手。
 * 1c：腳踩泥面（路高 20%+4）；比例用非透明像素。
 */
import Phaser from 'phaser'
import { GAME_W, GAME_H } from './display'
import { DEPTH } from './engine/depth'
import { FONT_UI, FONT_TITLE } from './ui/fonts'
import { SFX } from './audio'
import { TouchInput } from './touchInput'
import { floatText } from './fx'
import { isTouchDevice } from './phone'
import { p2Pad, btn as padBtn } from './gamepadBridge'
import { gradeResult } from './minigameFramework'
import type { Mini, RoundResult } from './minigames'
import { wireMinigamePause, showPauseHowto } from './minigamePause'
import { animTex, hasAnimSet } from './heroAnims'
import { attachTextPill } from './minigameArt'

const FWD = 175
const BACK = 80
/** Continuous forward ~78s → goal; with wind/branch pauses ≈95–110s. */
const GOAL_DIST = FWD * 78
const TIME_LIMIT = 120
const WET_MAX = 20
const GIRL_X = Math.round(GAME_W * 0.33)
const GIRL_H = Math.round(GAME_H * 0.22)
/** Road strip height = 30% of view; bottom flush with screen. */
const ROAD_H = Math.round(GAME_H * 0.3)
const ROAD_TOP = GAME_H - ROAD_H
/** Grass line on road (≈74% down the view). Kept for mountain cover. */
const GROUND_Y = Math.round(GAME_H * 0.74)
/**
 * Stand on solid dirt: road.png dirt surface ≈ 20% down the strip, +4px.
 * feetY = road top + road display height × 0.20 + 4
 */
const FEET_Y0 = ROAD_TOP + ROAD_H * 0.2 + 4
/** Mountain feet cover road top by ≥30px (also ≥ GROUND_Y+30). */
const MT_FOOT_Y = Math.max(GROUND_Y + 30, ROAD_TOP + 30)
/** Phase-1 drizzle rate; lowered only if D×3 cannot clear. */
let LIGHT_RAIN_RATE = 2.0
/** Sky bottom grey-blue from umb-scroll/sky.png. */
const SKY_BG = 0x89a1ab
const HUD_BOTTOM = 52
const UMB_TILT = 35
const STUN_MS = 1000
const WIND_WARN_MS = 1000
const WIND_BLOW_MS = 3000
const BRANCH_WARN_MS = 800
const JUMP_MS = 560
const JUMP_H = 56

type WindPhase = 'idle' | 'warn' | 'blow'
type Cloud = {
  worldX: number
  spr: Phaser.GameObjects.Image
  born: number
  life: number
  dead: boolean
}
type Puddle = {
  worldX: number
  spr: Phaser.GameObjects.Image
  hit: boolean
}
type Branch = {
  worldX: number
  y: number
  spr: Phaser.GameObjects.Image
  shadow: Phaser.GameObjects.Ellipse
  warn: number
  falling: boolean
  done: boolean
}
type RainDrop = {
  x: number
  y: number
  vx: number
  vy: number
  heavy: boolean
  dead: boolean
}
type Leaf = {
  x: number
  y: number
  vx: number
  vy: number
  spr: Phaser.GameObjects.Image
  dead: boolean
}

export function umbrellaGame(scene: Phaser.Scene): Mini<RoundResult> {
  const root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.UI + 260)
  const res: RoundResult = { good: 0, total: WET_MAX }
  let resolve!: (r: RoundResult) => void
  const done = new Promise<RoundResult>((r) => (resolve = r))
  let finished = false
  let startedAt = 0

  // Fill any gaps with sky bottom grey-blue (no black bands).
  scene.cameras.main.setBackgroundColor(SKY_BG)
  const skyFill = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W + 8, GAME_H + 8, SKY_BG, 1).setDepth(-1)
  // ── Parallax: sky → mountains (foot covers road) → road 30% ──
  const skyH = Math.max(120, MT_FOOT_Y + 8)
  const sky = scene.add
    .tileSprite(GAME_W / 2, 0, GAME_W + 4, skyH, texOrFallback(scene, 'umb-scroll-sky', SKY_BG))
    .setOrigin(0.5, 0)
    .setDepth(0)
  const mtH = Math.max(Math.round(GAME_H * 0.5), MT_FOOT_Y - 20)
  const mountains = scene.add
    .tileSprite(GAME_W / 2, MT_FOOT_Y, GAME_W + 4, mtH, texOrFallback(scene, 'umb-scroll-mountains', 0x5a7a4a))
    .setOrigin(0.5, 1)
    .setDepth(1)
  const road = scene.add
    .tileSprite(GAME_W / 2, GAME_H, GAME_W + 4, ROAD_H, texOrFallback(scene, 'umb-scroll-road', 0x6a5a40))
    .setOrigin(0.5, 1)
    .setDepth(2)
  // Fit the full road.png into the 30% strip so 7%/20% measurements match world y.
  if (scene.textures.exists('umb-scroll-road')) {
    const src = scene.textures.get('umb-scroll-road').getSourceImage() as { width: number; height: number }
    if (src?.height) road.setTileScale((GAME_W + 4) / src.width, ROAD_H / src.height)
  }
  root.add([skyFill, sky, mountains, road])

  const feetY = FEET_Y0

  // ── Girl + umbrella (visible-pixel scale; handle origin = hand pivot) ──
  let girl: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image
  const girlTex = hasAnimSet(scene, 'kibobo') ? animTex('kibobo') : null
  const girlBox = girlTex ? opaqueFrameBox(scene, girlTex, 0) : null
  if (girlTex && girlBox) {
    girl = scene.add.sprite(GIRL_X, feetY, girlTex).setOrigin(0.5, 1).setDepth(20)
    const spr = girl as Phaser.GameObjects.Sprite
    spr.play('kibobo-idle')
    // Visible opaque height = 22% of view (not the padded sprite frame).
    fitVisibleHeight(girl, GIRL_H, girlBox)
  } else {
    girl = scene.add
      .rectangle(GIRL_X, feetY, 36, GIRL_H, 0xffb0c8)
      .setOrigin(0.5, 1)
      .setDepth(20) as unknown as Phaser.GameObjects.Image
  }
  root.add(girl)

  const umbKey = scene.textures.exists('umbrella') ? 'umbrella' : null
  const umbBox = umbKey ? opaqueImageBox(scene, umbKey) : null
  const umbCanopy = umbKey ? canopyBox(scene, umbKey) : null
  // Origin = J-tip so rotation pivots on the hand.
  const UMB_OX = umbBox ? umbBox.tipX : 0.81
  const UMB_OY = umbBox ? umbBox.tipY : 0.96
  const umb = umbKey
    ? scene.add.image(GIRL_X, feetY - GIRL_H * 0.45, umbKey).setOrigin(UMB_OX, UMB_OY).setDepth(21)
    : scene.add
        .triangle(GIRL_X, feetY - GIRL_H * 0.45, -36, 0, 36, 0, 0, -48, 0x4a80c0)
        .setOrigin(0.5, 1)
        .setDepth(21)
  root.add(umb)

  const girlScale = () => {
    const img = girl as Phaser.GameObjects.Image
    const fh = girlBox?.frameH || img.height || 1
    return (img.displayHeight || GIRL_H) / fh
  }
  const girlVisW = () => (girlBox ? girlBox.w * girlScale() : Math.max(24, GIRL_H * 0.42))
  const girlVisH = () => (girlBox ? girlBox.h * girlScale() : GIRL_H)
  const girlHeadTop = () => {
    if (!girlBox) return feetY - jumpLift - girlVisH()
    // Opaque top, accounting for origin at frame bottom.
    return feetY - jumpLift - (girlBox.frameH - girlBox.top) * girlScale()
  }
  const girlSoleY = () => {
    if (!girlBox) return feetY - jumpLift
    return feetY - jumpLift - (girlBox.frameH - 1 - girlBox.bottom) * girlScale()
  }
  // Nudge so visible soles sit on feetY (kill frame padding gap).
  const solePad = girlBox ? (girlBox.frameH - 1 - girlBox.bottom) * girlScale() : 0
  girl.setY(feetY + solePad)

  // ── HUD (single progress label) ──
  const title = scene.add
    .text(GAME_W / 2, 14, '撐傘送熊下山', {
      fontFamily: FONT_UI,
      fontSize: '15px',
      color: '#ffe08a',
      stroke: '#2a1408',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
    .setDepth(50)
  const progRail = scene.add.rectangle(GAME_W / 2, 34, 300, 10, 0x2a1a10).setStrokeStyle(2, 0xc8902a).setDepth(50)
  const progFill = scene.add.rectangle(GAME_W / 2 - 148, 34, 0, 6, 0xffc040).setOrigin(0, 0.5).setDepth(51)
  const progLabel = scene.add
    .text(GAME_W / 2, 34, '距離山腳', {
      fontFamily: FONT_UI,
      fontSize: '11px',
      color: '#fff6e0',
      stroke: '#1a0e06',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
    .setDepth(52)
  const wetText = scene.add
    .text(10, 10, `淋濕 0/${WET_MAX}`, {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#9ad0ff',
      stroke: '#1a0e06',
      strokeThickness: 3,
    })
    .setOrigin(0, 0)
    .setDepth(50)
  const timerText = scene.add
    .text(GAME_W - 10, 10, `⏱ ${TIME_LIMIT}`, {
      fontFamily: FONT_UI,
      fontSize: '13px',
      color: '#ffe08a',
      stroke: '#1a0e06',
      strokeThickness: 3,
    })
    .setOrigin(1, 0)
    .setDepth(50)
  const hint = scene.add
    .text(GAME_W / 2, GAME_H - 18, isTouchDevice() ? '←→ 行　跳過水氹' : '←→／AD 行　Space／↑ 跳', {
      fontFamily: FONT_UI,
      fontSize: '11px',
      color: '#f0dcb0',
    })
    .setOrigin(0.5)
    .setDepth(50)
  const warnText = scene.add
    .text(GAME_W / 2, 58, '', {
      fontFamily: FONT_TITLE,
      fontSize: '18px',
      color: '#ffd080',
      stroke: '#2a1408',
      strokeThickness: 5,
    })
    .setOrigin(0.5)
    .setDepth(55)
    .setAlpha(0)
  root.add([title, progRail, progFill, progLabel, wetText, timerText, hint, warnText])
  attachTextPill(scene, hint, root)

  const fxG = scene.add.graphics().setDepth(40)
  root.add(fxG)

  // ── State ──
  let scrollX = 0
  let wet = 0
  let jumpT = 0
  let jumpLift = 0
  let stunUntil = 0
  let umbAngle = 0
  let windPhase: WindPhase = 'idle'
  let windDir = 1 // +1 = wind from left (blows right), -1 from right
  let windT = 0
  let windNext = 0
  let bracing = false
  let cloudNext = 0
  let puddleNext = 0
  let branchNext = 0
  let rainAcc = 0
  let soakAcc = 0
  let windWetAcc = 0
  let idleHold = 0
  let clouds: Cloud[] = []
  let puddles: Puddle[] = []
  let branches: Branch[] = []
  let drops: RainDrop[] = []
  let leaves: Leaf[] = []
  let dizzySpr: Phaser.GameObjects.Sprite | null = null
  let moving = 0 // -1 back, 0 idle, 1 forward
  let phaseCloudsSpawned = 0

  const ensureDizzyAnim = () => {
    if (!scene.textures.exists('fx-dizzy-3f')) return false
    if (!scene.anims.exists('fx-dizzy')) {
      scene.anims.create({
        key: 'fx-dizzy',
        frames: scene.anims.generateFrameNumbers('fx-dizzy-3f', { start: 0, end: 2 }),
        frameRate: 1000 / 120, // 0.12s per frame
        repeat: -1,
      })
    }
    return true
  }

  const showDizzy = () => {
    if (!ensureDizzyAnim()) return
    if (!dizzySpr) {
      dizzySpr = scene.add
        .sprite(GIRL_X, feetY - GIRL_H - 8, 'fx-dizzy-3f', 0)
        .setOrigin(0.5, 1)
        .setDepth(45)
        .setDisplaySize(48, 30)
      root.add(dizzySpr)
    }
    dizzySpr.setVisible(true)
    dizzySpr.play('fx-dizzy', true)
  }

  const hideDizzy = () => {
    if (!dizzySpr) return
    dizzySpr.stop()
    dizzySpr.setVisible(false)
  }

  const kb = scene.input.keyboard
  const keyL = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT)
  const keyR = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT)
  const keyA = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.A)
  const keyD = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.D)
  const keySp = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)
  const keyUp = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.UP)
  const keyW = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.W)

  const qa = {
    scrollX: 0,
    progress: 0,
    wet: 0,
    elapsed: 0,
    finished: false,
    timedOut: false,
    wetFail: false,
    win: false,
    stunned: false,
    windPhase: 'idle' as WindPhase,
    windDir: 1,
    cloudCount: 0,
    jumpLift: 0,
    umbAngle: 0,
    moving: 0,
    tileSky: 0,
    tileMt: 0,
    tileRoad: 0,
    puddleAhead: null as number | null,
    branchWarnAhead: false,
    bracing: false,
    groundY: GROUND_Y,
    feetY: FEET_Y0,
    roadTop: ROAD_TOP,
    mtFootY: MT_FOOT_Y,
    girlX: GIRL_X,
    girlH: GIRL_H,
    girlVisW: 0,
    girlVisH: 0,
    girlHeadTop: 0,
    girlSoleY: 0,
    girlBox: { x: 0, y: 0, w: 0, h: 0 },
    umbCanopyBox: { x: 0, y: 0, w: 0, h: 0 },
    umbCanopyW: 0,
    canopyAboveHead: 0,
    handX: GIRL_X,
    handY: FEET_Y0 - GIRL_H * 0.45,
    umbHandleX: GIRL_X,
    umbHandleY: FEET_Y0 - GIRL_H * 0.45,
    girlW: 0,
    umbW: 0,
    puddleY: FEET_Y0,
  }
  ;(scene as Phaser.Scene & { __qaUmbrella?: typeof qa }).__qaUmbrella = qa

  const placeUmbrella = () => {
    const face = girl.flipX ? -1 : 1
    const girlW = girlVisW()
    const girlH = girlVisH()
    // Canopy opaque width = visible body width × 1.8
    const canopyTarget = girlW * 1.8
    const canopyFrac = umbCanopy && umbBox ? umbCanopy.w / umbBox.texW : 0.96
    const umbW = canopyTarget / Math.max(0.5, canopyFrac)
    const headTop = girlHeadTop()
    const canopyCy = headTop - 10
    const canopyCxN = umbCanopy ? umbCanopy.cx : 0.5
    const canopyCyN = umbCanopy ? umbCanopy.cy : 0.31
    const scale = girlScale()
    // Grip hand from the idle opaque scan (front-side skin), not the canopy row.
    let handX = GIRL_X + face * girlW * 0.22
    let handY = girlSoleY() - girlH * 0.42
    if (girlBox) {
      const hx = face > 0 ? girlBox.handX : girlBox.frameW - 1 - girlBox.handX
      handX = GIRL_X + (hx - girlBox.frameW / 2) * scale
      const spriteTop = feetY + solePad - jumpLift - girlBox.frameH * scale
      handY = spriteTop + girlBox.handY * scale
    }
    // Width stays girl×1.8. Height stretches only so the tip can sit on the hand
    // while the canopy centre stays 10px above the head.
    const tipSpan = Math.max(0.2, UMB_OY - canopyCyN)
    const umbHFit = (handY - canopyCy) / tipSpan
    const tipToCanopyX = (UMB_OX - canopyCxN) * umbW
    if (umbKey && 'setDisplaySize' in umb) {
      const img = umb as Phaser.GameObjects.Image
      img.setDisplaySize(umbW, umbHFit)
      img.setFlipX(face < 0)
      img.setOrigin(face < 0 ? 1 - UMB_OX : UMB_OX, UMB_OY)
    }
    umb.setPosition(handX, handY)
    if ('setAngle' in umb) (umb as Phaser.GameObjects.Image).setAngle(umbAngle)
    const canopyCx = handX - face * tipToCanopyX
    const canopyLeft = canopyCx - canopyTarget / 2
    const canopyH = umbCanopy ? (umbCanopy.h / Math.max(1, umbBox?.texH || 128)) * umbHFit : 24
    qa.handX = handX
    qa.handY = handY
    qa.umbHandleX = handX
    qa.umbHandleY = handY
    qa.girlW = girlW
    qa.umbW = canopyTarget
    qa.girlVisW = girlW
    qa.girlVisH = girlH
    qa.girlHeadTop = headTop
    qa.girlSoleY = girlSoleY()
    if (girlBox) {
      const left = face > 0 ? girlBox.left : girlBox.frameW - 1 - girlBox.right
      qa.girlBox = {
        x: GIRL_X + (left - girlBox.frameW / 2) * scale,
        y: headTop,
        w: girlW,
        h: girlH,
      }
    } else {
      qa.girlBox = { x: GIRL_X - girlW / 2, y: headTop, w: girlW, h: girlH }
    }
    qa.umbCanopyW = canopyTarget
    qa.umbCanopyBox = {
      x: canopyLeft,
      y: canopyCy - canopyH * 0.5,
      w: canopyTarget,
      h: canopyH,
    }
    qa.canopyAboveHead = headTop - canopyCy
    qa.puddleY = feetY
    qa.girlH = girlH
  }
  placeUmbrella()

  const phaseOf = (elapsed: number) => (elapsed < 40 ? 1 : elapsed < 80 ? 2 : 3)

  const showWarn = (msg: string, ms = 1000) => {
    warnText.setText(msg).setAlpha(1)
    scene.tweens.killTweensOf(warnText)
    scene.tweens.add({ targets: warnText, alpha: 0, delay: ms, duration: 280 })
  }

  const addWet = (n: number, x: number, y: number, msg?: string) => {
    if (finished) return
    wet = Math.min(WET_MAX, wet + n)
    if (msg) floatText(scene, x, y, msg, '#ff8a6a', { size: 12, dur: 450 })
    SFX.blip(220)
    if (wet >= WET_MAX) endAll('wet')
  }

  const endAll = (reason: 'win' | 'wet' | 'time' | 'quit') => {
    if (finished) return
    finished = true
    qa.finished = true
    qa.win = reason === 'win'
    qa.wetFail = reason === 'wet'
    qa.timedOut = reason === 'time'
    const elapsed = Math.round((scene.time.now - startedAt) / 1000)
    qa.elapsed = elapsed
    ;(scene as Phaser.Scene & { __qaUmbrellaSec?: number }).__qaUmbrellaSec = elapsed
    if (reason === 'win') {
      res.good = Math.max(0, WET_MAX - wet)
      res.total = WET_MAX
      Object.assign(res, gradeResult(res.good, res.total, 'reaction', false, 'umbrella'))
      title.setText('到山腳喇！')
      SFX.sparkle()
    } else {
      res.good = 0
      res.total = WET_MAX
      Object.assign(res, gradeResult(0, WET_MAX, 'reaction', false, 'umbrella'))
      title.setText(reason === 'wet' ? '淋濕透咗…' : reason === 'time' ? '時間到！' : '結束')
      SFX.hurt()
    }
    const box = scene.add
      .text(GAME_W / 2, GAME_H / 2 - 10, `${title.text}\n淋濕 ${wet}/${WET_MAX}　${elapsed}s`, {
        fontFamily: FONT_UI,
        fontSize: '16px',
        color: '#fff6e0',
        align: 'center',
        stroke: '#2a1408',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(70)
    root.add(box)
    scene.time.delayedCall(900, destroy)
  }

  const spawnCloud = () => {
    const worldX = scrollX + GAME_W + Phaser.Math.Between(40, 120)
    const key = scene.textures.exists('mini2-rain-cloud')
      ? 'mini2-rain-cloud'
      : scene.textures.exists('rain-cloud')
        ? 'rain-cloud'
        : null
    const y = HUD_BOTTOM + 36 + Phaser.Math.Between(0, 18)
    const spr = key
      ? scene.add.image(0, y, key).setDisplaySize(110, 72).setDepth(8).setAlpha(0.95)
      : scene.add.ellipse(0, y, 100, 48, 0x2a3040, 0.9).setDepth(8)
    root.add(spr)
    // Linger long enough to drift over the player even if they stop (~8s).
    clouds.push({ worldX, spr: spr as Phaser.GameObjects.Image, born: scene.time.now, life: 9000, dead: false })
    phaseCloudsSpawned++
  }

  const spawnPuddle = () => {
    const worldX = scrollX + GAME_W + Phaser.Math.Between(80, 200)
    const key = scene.textures.exists('mini2-puddle') ? 'mini2-puddle' : null
    // Top of puddle sits on the same dirt line as the girl's soles.
    const spr = key
      ? scene.add.image(0, feetY, key).setOrigin(0.5, 0).setDisplaySize(56, 24).setDepth(12)
      : (scene.add.ellipse(0, feetY + 8, 52, 16, 0x4a80a8, 0.55).setDepth(12) as unknown as Phaser.GameObjects.Image)
    root.add(spr)
    puddles.push({ worldX, spr, hit: false })
  }

  const spawnBranch = () => {
    const worldX = scrollX + GIRL_X + Phaser.Math.Between(90, 160)
    const key =
      scene.textures.exists('branch-2') && Math.random() < 0.5
        ? 'branch-2'
        : scene.textures.exists('branch')
          ? 'branch'
          : null
    // Shadow + landing on the same feetY dirt line
    const shadow = scene.add.ellipse(0, feetY, 28, 10, 0x1a1008, 0.35).setOrigin(0.5, 0.5).setDepth(11)
    const spr = key
      ? scene.add.image(0, 70, key).setDisplaySize(40, 18).setDepth(25)
      : (scene.add.rectangle(0, 70, 40, 12, 0x6a4a28).setDepth(25) as unknown as Phaser.GameObjects.Image)
    root.add([shadow, spr])
    branches.push({
      worldX,
      y: 70,
      spr,
      shadow,
      warn: BRANCH_WARN_MS,
      falling: false,
      done: false,
    })
  }

  const spawnLeaf = (fromWind: boolean) => {
    if (!scene.textures.exists('leaf')) return
    const x = fromWind ? (windDir > 0 ? -20 : GAME_W + 20) : Phaser.Math.Between(0, GAME_W)
    const y = Phaser.Math.Between(60, feetY - 40)
    const spr = scene.add.image(x, y, 'leaf').setDisplaySize(16, 20).setDepth(30).setAlpha(0.85)
    root.add(spr)
    leaves.push({
      x,
      y,
      vx: fromWind ? windDir * Phaser.Math.Between(80, 140) : Phaser.Math.Between(-20, 20),
      vy: Phaser.Math.Between(20, 50),
      spr,
      dead: false,
    })
  }

  const underCloud = (sx: number) =>
    clouds.some((c) => !c.dead && Math.abs(sx - (c.worldX - scrollX)) < 70)

  const umbrellaCover = () => {
    const tilt = Math.abs(umbAngle) / UMB_TILT
    const headTop = feetY - jumpLift - GIRL_H + 2
    // Upright canopy covers shoulders; tilt sheds windward cover.
    const halfW = Math.max(14, (qa.umbW || 40) * 0.5 - tilt * 15)
    const sway = Math.sin((umbAngle * Math.PI) / 180) * ((qa.umbW || 40) * 0.15)
    return {
      cx: GIRL_X + sway,
      halfW,
      top: headTop - 10 - (qa.umbW || 40) * 0.1,
    }
  }

  const resetRun = () => {
    for (const c of clouds) c.spr.destroy()
    for (const p of puddles) p.spr.destroy()
    for (const b of branches) {
      b.spr.destroy()
      b.shadow.destroy()
    }
    for (const l of leaves) l.spr.destroy()
    hideDizzy()
    clouds = []
    puddles = []
    branches = []
    drops = []
    leaves = []
    scrollX = 0
    wet = 0
    jumpT = 0
    jumpLift = 0
    stunUntil = 0
    umbAngle = 0
    windPhase = 'idle'
    windT = 0
    windNext = scene.time.now + 45000 // phase 2+
    cloudNext = scene.time.now + Phaser.Math.Between(2000, 4000)
    puddleNext = scene.time.now + Phaser.Math.Between(5000, 7000)
    branchNext = scene.time.now + 999999
    rainAcc = 0
    soakAcc = 0
    windWetAcc = 0
    idleHold = 0
    phaseCloudsSpawned = 0
    finished = false
    startedAt = scene.time.now
    sky.tilePositionX = 0
    mountains.tilePositionX = 0
    road.tilePositionX = 0
    title.setText('撐傘送熊下山')
  }

  const tick = (_t: number, dtMs: number) => {
    if (finished) return
    if (pause.frozen()) return
    if (!startedAt) startedAt = scene.time.now
    const dt = Math.min(dtMs, 50) / 1000
    const now = scene.time.now
    const elapsed = (now - startedAt) / 1000
    const phase = phaseOf(elapsed)
    const stunned = now < stunUntil

    // ── Input ──
    const pad = p2Pad()
    const left =
      !stunned &&
      (TouchInput.isDown('left') || !!keyL?.isDown || !!keyA?.isDown || (!!pad && padBtn(pad, 14)))
    const right =
      !stunned &&
      (TouchInput.isDown('right') || !!keyR?.isDown || !!keyD?.isDown || (!!pad && padBtn(pad, 15)))
    const jumpPressed =
      !stunned &&
      (TouchInput.justPressed('jump') ||
        TouchInput.justPressed('attack') ||
        TouchInput.justPressed('up') ||
        (!!keySp && Phaser.Input.Keyboard.JustDown(keySp)) ||
        (!!keyUp && Phaser.Input.Keyboard.JustDown(keyUp)) ||
        (!!keyW && Phaser.Input.Keyboard.JustDown(keyW)) ||
        (!!pad && (padBtn(pad, 0) || padBtn(pad, 1))))

    // Wind brace: hold into the wind (toward wind source).
    bracing = false
    if (windPhase === 'blow') {
      // windDir +1 = from left → brace with left; windDir -1 = from right → brace with right
      if ((windDir > 0 && left) || (windDir < 0 && right)) bracing = true
    }

    moving = 0
    let vScroll = 0
    if (!stunned && !(windPhase === 'blow' && bracing)) {
      if (right && !left) {
        moving = 1
        vScroll = FWD
      } else if (left && !right) {
        moving = -1
        vScroll = -BACK
      }
    }
    scrollX = Math.max(0, scrollX + vScroll * dt)

    // Parallax tile (road follows scroll 1:1)
    sky.tilePositionX = scrollX * 0.1
    mountains.tilePositionX = scrollX * 0.3
    road.tilePositionX = scrollX * 1.0

    // Jump
    if (jumpPressed && jumpT <= 0) {
      jumpT = JUMP_MS
      SFX.jump()
      if (girl instanceof Phaser.GameObjects.Sprite && scene.anims.exists('kibobo-jump')) {
        girl.play('kibobo-jump')
      }
    }
    if (jumpT > 0) {
      jumpT -= dtMs
      jumpLift = Math.sin((1 - Math.max(0, jumpT) / JUMP_MS) * Math.PI) * JUMP_H
      if (jumpT <= 0) {
        jumpLift = 0
        if (girl instanceof Phaser.GameObjects.Sprite) {
          if (moving !== 0 && scene.anims.exists('kibobo-run')) girl.play('kibobo-run', true)
          else if (scene.anims.exists('kibobo-idle')) girl.play('kibobo-idle', true)
        }
      }
    }

    // Anim facing / idle-run
    if (girl instanceof Phaser.GameObjects.Sprite && jumpT <= 0 && !stunned) {
      if (moving !== 0) {
        if (scene.anims.exists('kibobo-run') && girl.anims.currentAnim?.key !== 'kibobo-run') {
          girl.play('kibobo-run', true)
        }
        girl.setFlipX(moving < 0)
      } else if (scene.anims.exists('kibobo-idle') && girl.anims.currentAnim?.key !== 'kibobo-idle') {
        girl.play('kibobo-idle', true)
      }
    }
    girl.setPosition(GIRL_X, feetY + solePad - jumpLift)

    // Umbrella: tilt around hand; wind stop → upright
    let targetAng = 0
    if (windPhase === 'blow' && !bracing) targetAng = windDir * UMB_TILT
    umbAngle += (targetAng - umbAngle) * Math.min(1, dt * 8)
    placeUmbrella()

    // ── Phase scheduling ──
    if (phase >= 2 && branchNext > now + 200000) branchNext = now + Phaser.Math.Between(5000, 8000)
    if (phase >= 2 && windNext < startedAt + 35000) windNext = startedAt + 40000 + Phaser.Math.Between(0, 5000)

    // Clouds: phase1 = 1 total; phase2/3 denser
    if (now >= cloudNext) {
      const canSpawn = phase >= 2 || phaseCloudsSpawned < 1
      if (canSpawn) {
        spawnCloud()
        const gap =
          phase >= 3
            ? Phaser.Math.Between(5000, 8000)
            : phase === 2
              ? Phaser.Math.Between(7000, 10000)
              : Phaser.Math.Between(8000, 12000)
        cloudNext = now + gap
      } else {
        cloudNext = now + 1500
      }
    }

    // Puddles every 6–9s (biased late so hold-right lasts into 60–90s band)
    if (now >= puddleNext) {
      spawnPuddle()
      puddleNext = now + Phaser.Math.Between(8500, 9000)
    }

    // Branches phase 2+
    if (phase >= 2 && now >= branchNext) {
      spawnBranch()
      branchNext = now + (phase >= 3 ? Phaser.Math.Between(4000, 7000) : Phaser.Math.Between(6000, 10000))
    }

    // Wind
    if (windPhase === 'idle' && phase >= 2 && now >= windNext) {
      windPhase = 'warn'
      windT = 0
      windDir = Math.random() < 0.5 ? 1 : -1
      showWarn('側風嚟喇！', WIND_WARN_MS)
      for (let i = 0; i < 6; i++) spawnLeaf(true)
    } else if (windPhase === 'warn') {
      windT += dtMs
      if (Math.random() < 0.15) spawnLeaf(true)
      if (windT >= WIND_WARN_MS) {
        windPhase = 'blow'
        windT = 0
      }
    } else if (windPhase === 'blow') {
      windT += dtMs
      if (Math.random() < 0.12) spawnLeaf(true)
      if (windT >= WIND_BLOW_MS) {
        windPhase = 'idle'
        windNext = now + Phaser.Math.Between(10000, 16000)
      }
    }

    // ── Update world objects ──
    for (const c of clouds) {
      if (c.dead) continue
      const sx = c.worldX - scrollX
      c.spr.setX(sx)
      // Drift slowly to the left in world (float away) ~40px/s
      c.worldX -= 40 * dt
      if (now - c.born >= c.life || sx < -120) {
        c.dead = true
        c.spr.destroy()
      }
    }
    clouds = clouds.filter((c) => !c.dead)

    for (const p of puddles) {
      const sx = p.worldX - scrollX
      p.spr.setX(sx)
      if (!p.hit && Math.abs(sx - GIRL_X) < 18 && jumpLift < 16 && jumpT <= 0) {
        p.hit = true
        addWet(3, GIRL_X, feetY - 40, '濺到！+3')
        // splash
        fxG.fillStyle(0xa0d0ff, 0.5)
        for (let i = 0; i < 6; i++) {
          fxG.fillCircle(GIRL_X + Phaser.Math.Between(-20, 20), feetY - Phaser.Math.Between(4, 24), 3)
        }
        scene.time.delayedCall(200, () => fxG.clear())
      }
      if (sx < -80) p.spr.setVisible(false)
    }

    for (const b of branches) {
      if (b.done) continue
      const sx = b.worldX - scrollX
      b.shadow.setPosition(sx, feetY)
      if (!b.falling) {
        b.warn -= dtMs
        b.spr.setPosition(sx, 70).setAlpha(0.2)
        if (b.warn <= 0) b.falling = true
      } else {
        b.y += 280 * dt
        b.spr.setPosition(sx, b.y).setAlpha(1)
        if (b.y >= feetY - 8) {
          b.done = true
          b.spr.setPosition(sx, feetY - 6)
          b.spr.setVisible(false)
          b.shadow.setVisible(false)
          if (Math.abs(sx - GIRL_X) < 32 && jumpLift < 18) {
            stunUntil = now + STUN_MS
            showWarn('暈咗！', 800)
            SFX.hurt()
            showDizzy()
          }
        }
      }
    }

    // Dizzy sheet above head while stunned
    if (stunned) {
      if (dizzySpr?.visible) {
        dizzySpr.setPosition(GIRL_X, feetY - jumpLift - GIRL_H - 4)
      } else {
        showDizzy()
      }
    } else {
      hideDizzy()
    }

    // ── Rain ──
    const heavy = underCloud(GIRL_X)
    // Light rain mostly blocked when upright; heavy/wind/puddles drive wet.
    const rainRate = (heavy ? 12 : LIGHT_RAIN_RATE) * (phase >= 3 ? 1.1 : 1)
    rainAcc += rainRate * dt
    while (rainAcc >= 1) {
      rainAcc -= 1
      const slant =
        windPhase === 'blow' && !bracing
          ? windDir * 90
          : heavy
            ? Phaser.Math.Between(-50, 50)
            : Phaser.Math.Between(-12, 12)
      drops.push({
        x: GIRL_X + Phaser.Math.Between(-90, 90),
        y: HUD_BOTTOM + 8,
        vx: slant,
        vy: heavy ? 220 : 160,
        heavy,
        dead: false,
      })
    }

    const cover = umbrellaCover()
    // During wind without brace, windward body side is exposed
    const windwardExposed = windPhase === 'blow' && !bracing
    for (const d of drops) {
      if (d.dead) continue
      d.x += d.vx * dt
      d.y += d.vy * dt
      // Hit umbrella canopy?
      if (d.y >= cover.top - 6 && d.y <= cover.top + 22 && Math.abs(d.x - cover.cx) < cover.halfW) {
        d.dead = true
        continue
      }
      // Hit body / shoulders (slightly wider than canopy so edges drip when idle).
      const bodyTop = feetY - jumpLift - GIRL_H * 0.88
      const bodyBot = feetY - jumpLift - 6
      const dxBody = Math.abs(d.x - GIRL_X)
      if (d.y >= bodyTop && d.y <= bodyBot && dxBody < 20) {
        if (windwardExposed) {
          const fromWindward = windDir > 0 ? d.x < GIRL_X - 6 : d.x > GIRL_X + 6
          if (fromWindward && dxBody > 8) {
            d.dead = true
            // Half-rate so holding → without brace can still scrape a clear.
            windWetAcc += 1
            if (windWetAcc >= 2) {
              windWetAcc = 0
              addWet(1, d.x, d.y, '濕')
            }
            continue
          }
        }
        // Outside canopy → wet
        if (Math.abs(d.x - cover.cx) > cover.halfW + 1) {
          d.dead = true
          addWet(1, d.x, d.y, '濕')
          continue
        }
        d.dead = true
        continue
      }
      if (d.y > feetY + 10) d.dead = true
    }
    drops = drops.filter((d) => !d.dead)

    for (const l of leaves) {
      if (l.dead) continue
      l.x += l.vx * dt
      l.y += l.vy * dt
      l.spr.setPosition(l.x, l.y).setAngle(l.x * 0.4)
      if (l.x < -40 || l.x > GAME_W + 40 || l.y > GAME_H) {
        l.dead = true
        l.spr.destroy()
      }
    }
    leaves = leaves.filter((l) => !l.dead)

    // True-idle soak (no ←→). 0.55s grace so a 1s branch-stop barely drips.
    if (!left && !right && jumpLift < 4 && !finished) {
      idleHold += dt
      if (idleHold > 0.55) {
        soakAcc += dt * (heavy ? 1.35 : 0.88)
        if (soakAcc >= 1) {
          soakAcc -= 1
          addWet(1, GIRL_X + 18, feetY - GIRL_H * 0.5, '濕')
        }
      }
    } else {
      idleHold = 0
      soakAcc = Math.max(0, soakAcc - dt * 0.8)
    }

    // Draw rain
    fxG.clear()
    for (const d of drops) {
      fxG.fillStyle(d.heavy ? 0x80b8ff : 0xa8d0ff, 0.9)
      fxG.fillCircle(d.x, d.y, d.heavy ? 3.2 : 2.2)
    }

    // HUD
    const progress = Math.min(1, scrollX / GOAL_DIST)
    progFill.width = 296 * progress
    wetText.setText(`淋濕 ${wet}/${WET_MAX}`)
    wetText.setColor(wet >= 15 ? '#ff6060' : wet >= 8 ? '#ffb040' : '#9ad0ff')
    const leftSec = Math.max(0, TIME_LIMIT - elapsed)
    timerText.setText(`⏱ ${Math.ceil(leftSec)}`)
    if (leftSec <= 20) timerText.setColor('#ff4040')
    else timerText.setColor('#ffe08a')

    let puddleAhead: number | null = null
    for (const p of puddles) {
      if (p.hit) continue
      const dx = p.worldX - scrollX - GIRL_X
      if (dx > 0 && dx < 140) puddleAhead = puddleAhead == null ? dx : Math.min(puddleAhead, dx)
    }
    const branchWarnAhead = branches.some((b) => {
      if (b.done || b.falling) return false
      const dx = b.worldX - scrollX - GIRL_X
      return dx > -10 && dx < 130 && b.warn > 0
    })

    qa.scrollX = scrollX
    qa.progress = progress
    qa.wet = wet
    qa.elapsed = elapsed
    qa.stunned = stunned
    qa.windPhase = windPhase
    qa.windDir = windDir
    qa.cloudCount = clouds.length
    qa.jumpLift = jumpLift
    qa.umbAngle = umbAngle
    qa.moving = moving
    qa.tileSky = sky.tilePositionX
    qa.tileMt = mountains.tilePositionX
    qa.tileRoad = road.tilePositionX
    qa.puddleAhead = puddleAhead
    qa.branchWarnAhead = branchWarnAhead
    qa.bracing = bracing

    if (progress >= 1) endAll('win')
    else if (elapsed >= TIME_LIMIT) endAll('time')
  }

  const destroy = () => {
    finished = true
    pause.destroy()
    scene.events.off('update', tick)
    for (const c of clouds) c.spr.destroy()
    for (const p of puddles) p.spr.destroy()
    for (const b of branches) {
      b.spr.destroy()
      b.shadow.destroy()
    }
    for (const l of leaves) l.spr.destroy()
    hideDizzy()
    dizzySpr?.destroy()
    dizzySpr = null
    root.destroy(true)
    resolve(res)
  }

  const pause = wireMinigamePause(scene, {
    onQuit: () => {
      if (finished) return
      res.good = 0
      finished = true
      qa.finished = true
      destroy()
    },
    onRestart: () => resetRun(),
    onHowto: () =>
      showPauseHowto(scene, '撐傘送熊下山', [
        '←→ 行落山；跳過水氹',
        '雨點用傘擋；側風要向風頂住',
        '樹枝撞到會暈；黑雲底下雨好大',
        '行到山腳，唔好淋濕滿格',
      ]),
  })

  scene.events.on('update', tick)
  resetRun()
  return { done, destroy }
}

type FrameBox = {
  frameW: number
  frameH: number
  left: number
  top: number
  right: number
  bottom: number
  w: number
  h: number
  handX: number
  handY: number
  pix: Uint8ClampedArray
  pixW: number
  x0: number
  y0: number
}

type ImgBox = {
  texW: number
  texH: number
  left: number
  top: number
  right: number
  bottom: number
  w: number
  h: number
  tipX: number
  tipY: number
}

type CanopyBox = { w: number; h: number; cx: number; cy: number }

function readPixels(scene: Phaser.Scene, key: string): { data: Uint8ClampedArray; w: number; h: number } | null {
  if (!scene.textures.exists(key)) return null
  const src = scene.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number }
  const w = src.width
  const h = src.height
  if (!w || !h) return null
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(src, 0, 0)
  return { data: ctx.getImageData(0, 0, w, h).data, w, h }
}

function opaqueFrameBox(scene: Phaser.Scene, key: string, frameIndex: number): FrameBox | null {
  const pix = readPixels(scene, key)
  if (!pix) return null
  const tex = scene.textures.get(key)
  const fr = tex.get(frameIndex) ?? tex.get(0)
  // HD sheets: source pixels can be 2× the logical frame size.
  const srcScale = pix.w >= 360 && (fr?.width || 0) > 0 && pix.w % Math.round((fr?.width || 90) * 2) === 0 ? 2 : 1
  const fw = Math.round((fr?.width || 90) * srcScale)
  const fh = Math.round((fr?.height || 90) * srcScale)
  const x0 = Math.round((fr?.cutX ?? 0) * srcScale)
  const y0 = Math.round((fr?.cutY ?? 0) * srcScale)
  let left = fw
  let top = fh
  let right = 0
  let bottom = 0
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const a = pix.data[((y0 + y) * pix.w + (x0 + x)) * 4 + 3]
      if (a > 16) {
        if (x < left) left = x
        if (y < top) top = y
        if (x > right) right = x
        if (y > bottom) bottom = y
      }
    }
  }
  if (right < left) return null
  // Grip hand: front-side skin on the default right-facing sheet.
  const handTop = Math.round(top + (bottom - top) * 0.42)
  const handBot = Math.round(top + (bottom - top) * 0.58)
  let handX = right
  let handY = Math.round((handTop + handBot) / 2)
  let handN = 0
  let handSx = 0
  let handSy = 0
  for (let y = handTop; y <= handBot; y++) {
    for (let x = Math.round(fw * 0.45); x < fw; x++) {
      const i = ((y0 + y) * pix.w + (x0 + x)) * 4
      const r = pix.data[i]
      const g = pix.data[i + 1]
      const b = pix.data[i + 2]
      const a = pix.data[i + 3]
      if (a > 16 && r > 190 && g > 130 && b > 90 && r > g + 8) {
        handSx += x
        handSy += y
        handN++
      }
    }
  }
  if (handN > 0) {
    handX = handSx / handN
    handY = handSy / handN
    // Front grip only: right-side skin. The rear arm hangs lower and is ignored.
    const frontX = Math.round(fw * 0.5)
    let low = handTop
    for (let y = handBot; y >= handTop; y--) {
      let hit = false
      for (let x = frontX; x < fw; x++) {
        const i = ((y0 + y) * pix.w + (x0 + x)) * 4
        const r = pix.data[i]
        const g = pix.data[i + 1]
        const b = pix.data[i + 2]
        const a = pix.data[i + 3]
        if (a > 16 && r > 190 && g > 130 && b > 90 && r > g + 8) {
          hit = true
          break
        }
      }
      if (hit) {
        low = y
        break
      }
    }
    let sx = 0
    let n = 0
    for (let x = frontX; x < fw; x++) {
      const i = ((y0 + low) * pix.w + (x0 + x)) * 4
      const r = pix.data[i]
      const g = pix.data[i + 1]
      const b = pix.data[i + 2]
      const a = pix.data[i + 3]
      if (a > 16 && r > 190 && g > 130 && b > 90 && r > g + 8) {
        sx += x
        n++
      }
    }
    if (n > 0) {
      handX = sx / n
      handY = low
    }
  }
  return {
    frameW: fw,
    frameH: fh,
    left,
    top,
    right,
    bottom,
    w: right - left + 1,
    h: bottom - top + 1,
    handX,
    handY,
    pix: pix.data,
    pixW: pix.w,
    x0,
    y0,
  }
}

function opaqueImageBox(scene: Phaser.Scene, key: string): ImgBox | null {
  const pix = readPixels(scene, key)
  if (!pix) return null
  let left = pix.w
  let top = pix.h
  let right = 0
  let bottom = 0
  for (let y = 0; y < pix.h; y++) {
    for (let x = 0; x < pix.w; x++) {
      if (pix.data[(y * pix.w + x) * 4 + 3] > 16) {
        if (x < left) left = x
        if (y < top) top = y
        if (x > right) right = x
        if (y > bottom) bottom = y
      }
    }
  }
  if (right < left) return null
  // Tip = centroid of lowest opaque row.
  let tipSum = 0
  let tipN = 0
  for (let x = 0; x < pix.w; x++) {
    if (pix.data[(bottom * pix.w + x) * 4 + 3] > 40) {
      tipSum += x
      tipN++
    }
  }
  const tipX = tipN ? tipSum / tipN / pix.w : 0.81
  return {
    texW: pix.w,
    texH: pix.h,
    left,
    top,
    right,
    bottom,
    w: right - left + 1,
    h: bottom - top + 1,
    tipX,
    tipY: (bottom + 0.5) / pix.h,
  }
}

function canopyBox(scene: Phaser.Scene, key: string): CanopyBox | null {
  const pix = readPixels(scene, key)
  if (!pix) return null
  let left = pix.w
  let top = pix.h
  let right = 0
  let bottom = 0
  let sx = 0
  let sy = 0
  let n = 0
  const yMax = Math.floor(pix.h * 0.62)
  for (let y = 0; y < yMax; y++) {
    for (let x = 0; x < pix.w; x++) {
      const i = (y * pix.w + x) * 4
      const r = pix.data[i]
      const b = pix.data[i + 2]
      const a = pix.data[i + 3]
      if (a > 20 && b > r + 8) {
        if (x < left) left = x
        if (y < top) top = y
        if (x > right) right = x
        if (y > bottom) bottom = y
        sx += x
        sy += y
        n++
      }
    }
  }
  if (!n) return null
  return {
    w: right - left + 1,
    h: bottom - top + 1,
    cx: sx / n / pix.w,
    cy: sy / n / pix.h,
  }
}

function fitVisibleHeight(
  img: Phaser.GameObjects.GameObject & { setDisplaySize: (w: number, h: number) => unknown; height: number; width: number },
  visibleH: number,
  box: FrameBox,
) {
  const scale = visibleH / Math.max(1, box.h)
  img.setDisplaySize(box.frameW * scale, box.frameH * scale)
}

function texOrFallback(scene: Phaser.Scene, key: string, color: number): string {
  if (scene.textures.exists(key)) return key
  const fb = `${key}-fb`
  if (!scene.textures.exists(fb)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false)
    g.fillStyle(color, 1)
    g.fillRect(0, 0, 64, 64)
    g.generateTexture(fb, 64, 64)
    g.destroy()
  }
  return fb
}
