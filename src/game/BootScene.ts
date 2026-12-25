import { GAME_W, GAME_H } from './display'
import Phaser from 'phaser'
import { createHeroAnims, markHd, preloadHeroAnims, REPLACED_STILLS } from './heroAnims'
import { createFriendAnims, preloadFriendArt } from './friends'
import { createStage7Anims, preloadStage7Art } from './stage7Art'
import { createStage8Anims, preloadStage8Art } from './stage8Art'
import { createStage910Anims, preloadStage910Art } from './stage910Art'
import { markStageBgWire, preloadStageBgWire } from './stageBgWire'
import { createFxAnims, preloadFxAnims } from './fxAnims'
import { registerTiles } from './tiles'
import { registerWorldArt } from './worldArt'
import { registerHoneyArt } from './honeyArt'
import { registerIsoArt } from './isoArt'
import { registerUiArt } from './uiArt'
import { preloadRound1Map } from './levelMap'
import {
  bakePixelTexture,
  bakeFixedSizeTexture,
  hardenTextureAlpha,
  sealTextureSeamsX,
  thickenSpriteOutline,
  nearestFitTextureHeight,
  registerWalkCycle,
  registerIdleBreath,
  registerEnemyCombatFrames,
  setActorNearestFilter,
  WALK_FRAMES,
} from './pixelSnap'
import { OBJECT_CATALOG, allCatalogTextureKeys } from './data/objectCatalog'
import { FONT_TITLE, FONT_UI } from './ui/fonts'
import { applyEnemyPlaceholderTextures, ENEMY_SHEET_MAP } from './enemyPlaceholders'
import { applyArtOverrides, preloadArtOverrides } from './artOverrides'
import { applyStage1Deco, preloadStage1Deco } from './stage1Deco'
import { hardenPhotoTexture, preloadPhotoSpot } from './photoSpot'
import { loadCustomSkins, preloadCustomConfig } from './customSkins'
import { preloadPropArt, bindFloorAliases } from './propArt'
import { preloadPropArt6, bindArtProps6Pickups } from './propArt6'
import { applyMini2Nearest, preloadMini2Art } from './minigameArt'
import { ART_WIRE_7, preloadArtWire7, applyArtWire7Nearest } from './artWire7'
import { ART_WIRE_8, preloadArtWire8, applyArtWire8Nearest } from './artWire8'
import { preloadShopIcons } from './mallDecor'
import {
  BAKE_RES_FACTOR,
  OUTLINE_WIDTH,
  OUTLINE_INK,
  TARGET_H_ENEMY_L,
  TARGET_H_ENEMY_M,
  TARGET_H_ITEM,
} from './engine/constants'
import { buildStampLabel } from './version'
import {
  LOADING_BOOT_IMAGES,
  allLoadingHeadSpecs,
  bakeQHead,
  layoutLoadingPoster,
  FRIEND_BOB_AMP,
  LOADING_CLEAR,
  FRIEND_BADGE_D,
} from './loadingHeads'
import { makeLitTexture, textureCentreLuminance } from './litSprite'
import {
  LOADING_HONEY_ART,
  buildLoadingHoney,
  setHoneyProgress,
  updateLoadingHoney,
  revealFullPot,
  showEmptyPot,
  type LoadingHoney,
} from './loadingHoney'

const HD_PROP_RES = 2

const FINISH_ANIM_MAX_MS = 800
const HEAD_JUMP_MS = 300
const HEAD_FADE_MS = 400
/** Boot-pack weight in the honey bar (rest of assets fill the remainder). */
const BOOT_WEIGHT = 0.12

type HeadBob = {
  img: Phaser.GameObjects.Image
  /** Drop shadow (same silhouette, tinted) — follows bob. */
  shadow: Phaser.GameObjects.Image
  /** art-wire-7: wooden badge frame behind friend heads. */
  frame?: Phaser.GameObjects.Image
  baseX: number
  baseY: number
  shadowOff: number
  amp: number
  phase: number
  speed: number
  /** Friend index for progressive light-up (friends only). */
  friendIndex?: number
  lit?: boolean
}

/** Boot — forest bg + Q-heads + honey pot / bees, then bake + studio. */
export class BootScene extends Phaser.Scene {
  private forestBg: Phaser.GameObjects.Image | null = null
  private forestBaseScale = 1
  private vignette: Phaser.GameObjects.Image | null = null
  private honey: LoadingHoney | null = null
  private progressText!: Phaser.GameObjects.Text
  private heads: HeadBob[] = []
  private headsRoot: Phaser.GameObjects.Container | null = null
  private loadProgress = 0
  /** When set, setProgress ignores incoming loader values (QA freeze). */
  private progressHold: number | null = null
  private phase: 'boot' | 'rest' | 'finish' | 'done' = 'boot'
  private finishing = false
  private stampLabel = ''

  constructor() {
    super('boot')
  }

  preload() {
    this.cameras.main.setBackgroundColor('#1a1020')
    this.buildLoadingChrome()
    this.queueBootPack()
    this.load.on('progress', (p: number) => {
      if (this.phase !== 'boot') return
      this.setProgress(BOOT_WEIGHT * p)
    })
  }

  create() {
    this.phase = 'rest'
    // Boot pack ready — forest bg (C) + pot/bees (B) if textures exist.
    this.applyForestBackground()
    const cx = GAME_W / 2
    this.honey = buildLoadingHoney(this, cx, 148)
    if (this.honey.hasPot) {
      this.progressText?.setY(Math.round(this.honey.potBottomY + 14))
    }
    this.buildHeadPile()
    this.publishLoadingHook()
    this.queueRestAssets()
    this.load.on('progress', (p: number) => {
      if (this.phase !== 'rest') return
      this.setProgress(BOOT_WEIGHT + (1 - BOOT_WEIGHT) * p)
    })
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.onAssetsReady())
    this.load.start()
  }

  update(t: number, dt: number) {
    const now = t / 1000
    const dtSec = Math.min(0.05, (dt || 16) / 1000)
    // loading-light-1 C: very slow Ken Burns 60s 1.00 → 1.04 → 1.00
    if (this.forestBg) {
      const cycle = 60
      const u = (now % cycle) / cycle
      const wave = u < 0.5 ? u * 2 : (1 - u) * 2
      const s = this.forestBaseScale * (1 + 0.04 * wave)
      this.forestBg.setScale(s)
    }
    for (const h of this.heads) {
      const y = h.baseY + Math.sin(now * h.speed + h.phase) * h.amp
      h.img.y = y
      h.shadow.y = y + h.shadowOff
      h.shadow.x = h.baseX + h.shadowOff
      if (h.frame) {
        h.frame.y = y
        h.frame.x = h.baseX
      }
    }
    this.tickFriendLights()
    if (this.honey) updateLoadingHoney(this, this.honey, dtSec, now)
    this.publishLoadingHook()
  }

  // ── Loading UI ──────────────────────────────────────────────────────────

  private buildLoadingChrome() {
    const width = GAME_W
    const height = GAME_H
    const cx = width / 2

    // Placeholder until boot pack brings forest art (no sunburst — C).
    this.add.rectangle(cx, height / 2, width, height, 0x1a1020).setDepth(0)

    this.add
      .text(cx, 28, '鮭鮭熊', {
        fontFamily: FONT_TITLE,
        fontSize: '28px',
        color: '#ffe08a',
        stroke: '#2a1810',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(20)

    this.add
      .text(cx, 52, '百畝樹林野餐　｜　奪回蜂蜜與朋友', {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#fff6e0',
        stroke: '#2a1810',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(20)

    // Progress label — Y adjusted in create() once pot art is known (below pot, clear of heads).
    this.progressText = this.add
      .text(cx, 218, '載入中… 0%', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        color: '#fff8e8',
        stroke: '#2a1810',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(30)

    // loading-layout-1: version stamp bottom-left — clear of badges / cast.
    this.stampLabel = buildStampLabel()
    this.add
      .text(6, 352, this.stampLabel, {
        fontFamily: FONT_UI,
        fontSize: '8px',
        color: '#ffffff',
        stroke: '#1a1008',
        strokeThickness: 2,
      })
      .setOrigin(0, 1)
      .setDepth(40)
  }

  /** Cover-fit forest plate + soft vignette (loading-light-1 C). */
  private applyForestBackground() {
    if (!this.textures.exists('load-bg-forest')) return
    const width = GAME_W
    const height = GAME_H
    const cx = width / 2
    const cy = height / 2
    const fr = this.textures.get('load-bg-forest').get()
    const tw = Math.max(1, fr.width | 0)
    const th = Math.max(1, fr.height | 0)
    // Cover: scale so both axes fill; centre crop — no letterbox on phone/desktop.
    const cover = Math.max(width / tw, height / th)
    this.forestBaseScale = cover
    this.forestBg = this.add
      .image(cx, cy, 'load-bg-forest')
      .setOrigin(0.5, 0.5)
      .setScale(cover)
      .setDepth(0)

    // Soft vignette: single radial-gradient texture (no strokeRect banding).
    const vKey = 'load-vignette-radial'
    if (!this.textures.exists(vKey)) {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const ctx = c.getContext('2d')!
      const g = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.22,
        width / 2,
        height / 2,
        Math.hypot(width, height) * 0.55,
      )
      g.addColorStop(0, 'rgba(10,8,16,0)')
      g.addColorStop(0.55, 'rgba(10,8,16,0)')
      g.addColorStop(1, 'rgba(10,8,16,0.25)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, width, height)
      this.textures.addCanvas(vKey, c)
    }
    this.vignette = this.add.image(cx, cy, vKey).setOrigin(0.5, 0.5).setDepth(5)
  }

  private setProgress(p: number) {
    if (this.progressHold != null) p = this.progressHold
    this.loadProgress = Phaser.Math.Clamp(p, 0, 1)
    const pct = Math.round(this.loadProgress * 100)
    this.progressText?.setText(`載入中… ${pct}%`)
    if (this.honey) setHoneyProgress(this.honey, this.loadProgress)
    this.publishLoadingHook()
  }

  private buildHeadPile() {
    const specs = allLoadingHeadSpecs()
    for (const s of specs) bakeQHead(this, s.src, s.out, s.size, s.crop, s.poseFrame ?? 1)

    this.headsRoot = this.add.container(0, 0).setDepth(10)
    this.heads = []

    // loading-light-1: lit textures + drop shadows (left light / right-down shade).
    // QA: ?nolit=1 skips light effects but still show frames (art-wire-7).
    const noLit =
      typeof location !== 'undefined' && new URLSearchParams(location.search).get('nolit') === '1'
    const litDelta: Array<{ id: string; before: number | null; after: number | null; pct: number | null }> =
      []

    // loading-layout-1: 60px side grids + equal cast row (噗噗 centre).
    const layout = layoutLoadingPoster(specs)
    // art-wire-7: frames 66 ok in 70px grid gap; head 46 inside frame.
    const FRAME_D = 66
    const FRIEND_HEAD_D = 46
    let friendIdx = 0
    layout.forEach((p, i) => {
      const s = specs.find((x) => x.id === p.id)
      if (!s || !this.textures.exists(s.out)) return
      const isCast = p.id === 'lunbo' || p.id === 'kibobo' || p.id === 'pupu'
      const beforeLum = textureCentreLuminance(this, s.out)
      // Cast still uses lit bake; friends start dim and light up with progress.
      const litKey = isCast && !noLit ? makeLitTexture(this, s.out) : s.out
      const afterLum = textureCentreLuminance(this, litKey)
      const pct =
        beforeLum != null && afterLum != null && beforeLum > 1
          ? Math.abs(afterLum - beforeLum) / beforeLum
          : null
      litDelta.push({ id: s.id, before: beforeLum, after: afterLum, pct })

      const shadowOff = isCast ? 6 : 4
      const depthBase = isCast ? 40 + i : 10 + i
      let frameImg: Phaser.GameObjects.Image | undefined
      let shadow: Phaser.GameObjects.Image

      if (!isCast && this.textures.exists('badge-frame-wood')) {
        // art-wire-7: wood frame behind friend + frame-tint shadow.
        frameImg = this.add
          .image(p.x, p.y, 'badge-frame-wood')
          .setOrigin(0.5, 0.5)
          .setDisplaySize(FRAME_D, FRAME_D)
          .setDepth(depthBase - 0.5)
          .setAngle(p.angle)
        this.headsRoot!.add(frameImg)
        if (noLit) {
          shadow = this.add.image(p.x, p.y, 'badge-frame-wood').setVisible(false).setAlpha(0)
        } else {
          shadow = this.add
            .image(p.x + shadowOff, p.y + shadowOff, 'badge-frame-wood')
            .setOrigin(0.5, 0.5)
            .setTint(0x1a0f2a)
            .setAlpha(0.35)
            .setDisplaySize(FRAME_D, FRAME_D)
            .setDepth(depthBase - 1)
            .setAngle(p.angle)
          this.headsRoot!.add(shadow)
        }
        const img = this.add
          .image(p.x, p.y, litKey)
          .setOrigin(0.5, 0.5)
          .setDepth(depthBase)
          .setAngle(p.angle)
          .setDisplaySize(FRIEND_HEAD_D, FRIEND_HEAD_D)
        // Friends start grey until progress lights them (unless nolit).
        if (!noLit) {
          img.setTint(0x6a6a7a)
          frameImg.setTint(0x6a6a7a)
        }
        this.headsRoot!.add(img)
        this.heads.push({
          img,
          shadow,
          frame: frameImg,
          baseX: p.x,
          baseY: p.y,
          shadowOff: noLit ? 0 : shadowOff,
          amp: FRIEND_BOB_AMP,
          phase: i * 0.7,
          speed: 2.2 + (i % 4) * 0.35,
          friendIndex: friendIdx++,
          lit: noLit,
        })
        return
      }

      // Cast (or friend without frame art) — prior loading-light-1 path.
      if (noLit) {
        shadow = this.add.image(p.x, p.y, s.out).setVisible(false).setAlpha(0)
      } else {
        shadow = this.add
          .image(p.x + shadowOff, p.y + shadowOff, s.out)
          .setOrigin(0.5, 0.5)
          .setTint(0x1a0f2a)
          .setAlpha(0.35)
          .setDepth(depthBase - 1)
          .setAngle(p.angle)
        shadow.setDisplaySize(p.size, p.size)
        this.headsRoot!.add(shadow)
      }
      const img = this.add
        .image(p.x, p.y, litKey)
        .setOrigin(0.5, 0.5)
        .setDepth(depthBase)
        .setAngle(p.angle)
      img.setDisplaySize(p.size, p.size)
      this.headsRoot!.add(img)
      this.heads.push({
        img,
        shadow,
        baseX: p.x,
        baseY: p.y,
        shadowOff: noLit ? 0 : shadowOff,
        amp: isCast ? 2 : FRIEND_BOB_AMP,
        phase: i * 0.7,
        speed: 2.2 + (i % 4) * 0.35,
      })
    })

    // QA hook — character → file → size + layout positions
    ;(window as unknown as { __SAKE_LOADING_HEADS__?: unknown }).__SAKE_LOADING_HEADS__ = specs.map((s) => {
      const p = layout.find((x) => x.id === s.id)
      return {
        id: s.id,
        name: s.name,
        file: s.url,
        size: s.size,
        crop: s.crop,
        poseFrame: s.poseFrame ?? null,
        x: p?.x ?? null,
        y: p?.y ?? null,
        litKey: this.textures.exists(`${s.out}-lit`) ? `${s.out}-lit` : null,
      }
    })
    ;(window as unknown as { __SAKE_LOADING_LAYOUT__?: unknown }).__SAKE_LOADING_LAYOUT__ = {
      clear: { ...LOADING_CLEAR },
      badgeD: FRIEND_BADGE_D,
      bobAmp: FRIEND_BOB_AMP,
      layout,
      stamp: { x: 6, y: 352, fontSize: 8 },
      litDelta,
      frameD: FRAME_D,
      friendHeadD: FRIEND_HEAD_D,
    }

    this.events.emit('heads-ready')
  }

  /** art-wire-7: light friends as load progress crosses (k+1)/(friendCount+1); 100% lights all. */
  private tickFriendLights() {
    const noLit =
      typeof location !== 'undefined' && new URLSearchParams(location.search).get('nolit') === '1'
    if (noLit) return
    const friends = this.heads.filter((h) => h.friendIndex != null)
    const n = friends.length
    if (n === 0) return
    const p = this.loadProgress
    for (const h of friends) {
      if (h.lit) continue
      const k = h.friendIndex!
      const need = (k + 1) / (n + 1)
      if (p >= 1 || p >= need) this.lightFriendHead(h)
    }
  }

  private lightFriendHead(h: HeadBob) {
    if (h.lit) return
    h.lit = true
    h.img.clearTint()
    h.frame?.clearTint()
    const pulse = (img: Phaser.GameObjects.Image) => {
      const sx = img.scaleX
      const sy = img.scaleY
      this.tweens.add({
        targets: img,
        scaleX: sx * 1.15,
        scaleY: sy * 1.15,
        duration: 130,
        yoyo: true,
        ease: 'Quad.out',
      })
    }
    pulse(h.img)
    if (h.frame) pulse(h.frame)
    const sparkleKey = this.textures.exists('sparkle')
      ? 'sparkle'
      : this.textures.exists('load-sparkle')
        ? 'load-sparkle'
        : null
    if (sparkleKey) {
      const sp = this.add
        .image(h.baseX, h.baseY, sparkleKey)
        .setOrigin(0.5)
        .setDisplaySize(28, 28)
        .setDepth((h.img.depth ?? 10) + 2)
        .setAlpha(1)
      this.headsRoot?.add(sp)
      this.tweens.add({
        targets: sp,
        alpha: 0,
        duration: 300,
        onComplete: () => {
          try {
            sp.destroy()
          } catch {
            /* */
          }
        },
      })
    }
  }

  // ── Asset packs ─────────────────────────────────────────────────────────

  private queueBootPack() {
    for (const { key, url } of LOADING_BOOT_IMAGES) {
      this.load.image(key, url)
    }
    // art-wire-7: wood frames needed during buildHeadPile (before rest pack).
    if (!this.textures.exists('badge-frame-wood')) {
      this.load.image('badge-frame-wood', '/art/loading/badge-frame-wood.png')
    }
    if (!this.textures.exists('sparkle')) {
      this.load.image('sparkle', '/art/loading/sparkle.png')
    }
    // Optional honey-pot / bee / flower art (loading-light-1 B). Missing files are ignored.
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: { key?: string }) => {
      const k = file?.key ?? ''
      if (
        k.startsWith('load-pot') ||
        k.startsWith('load-bee') ||
        k.startsWith('load-flower') ||
        k === 'load-sparkle' ||
        k === 'badge-frame-wood' ||
        k === 'sparkle' ||
        // fix-play-8 §8e placeholders (ship when art ready).
        k === 'vacuum-boss-3f' ||
        k === 'wind-pillar'
      ) {
        // Optional — continue without substitute art.
      }
    })
    for (const { key, url } of LOADING_HONEY_ART) {
      this.load.image(key, url)
    }
  }

  private queueRestAssets() {
    // art-wire-7 first so mall/title stills are never skipped if the loader
    // completes an earlier partial queue (Phaser 4 nested start edge case).
    preloadArtWire7(this)
    // Cel coin (salmon emblem) — overrides procedural paint after registers.
    this.load.image('coin-cel', '/art/coin.png')
    // ui-kit-1: full Manus UI chrome (panels / HUD / touch / logos).
    for (const name of [
      'btn-normal',
      'btn-selected',
      'btn-pressed',
      'panel-dark',
      'panel-light',
      'title-plaque',
      'stage-plaque',
      'portrait-frame',
      'hp-frame',
      'hp-fill',
      'stamina-frame',
      'stamina-fill',
      'special-frame',
      'special-fill',
      'icon-life-full',
      'icon-life-empty',
      'icon-coin',
      'icon-pause',
      'icon-sound',
      'progress-rail',
      'progress-bear',
      'progress-pot',
      'touch-round-normal',
      'touch-round-pressed',
      'touch-round-disabled',
      'touch-square-normal',
      'touch-square-pressed',
      'touch-square-disabled',
    ] as const) {
      this.load.image(`ui2-${name}`, `/art/ui2/${name}.png`)
    }
    this.load.image('ui2-logo-text', '/art/ui2/logo-text.jpg')
    // menu-cursor-2f: 602×222 → two 301×222 frames.
    this.load.spritesheet('ui2-menu-cursor', '/art/ui2/menu-cursor-2f.png', {
      frameWidth: 301,
      frameHeight: 222,
    })
    // Pixel wallpaper (640×360 ≤64c)
    this.load.image('bg-wallpaper', '/art/bg-wallpaper-px.png')
    this.load.image('bg-sky-wallpaper', '/art/bg-sky-wallpaper.jpg')
    // Stage 7: far plates from C2 32-bit q128 (G+S); see art/stage7/manifest.json / art-src/c2-32bit-test/.
    for (const name of [
      'entrance-far',
      'corridor-mid',
      'training-mid',
      'backstage-far',
      'arena-far',
      'net-static',
      'number-plate-blank',
      'sign-blank',
      'enemy-whip',
      'enemy-cagecart',
      'enemy-gate',
      'enemy-feeder',
      // s7-look prop overlays (PIL, art-props-1 style)
      'prop-speedlines',
      'prop-cage',
      'prop-shield',
      'prop-canbag',
    ]) {
      this.load.image(`s7-${name}`, `/art/stage7/${name}.png`)
    }
    // Animal 2-frame strips (48×24 → two 24×24 frames); do not also load as single image.
    for (const a of ['rabbit', 'fawn', 'hedgehog'] as const) {
      this.load.spritesheet(`s7-animal-${a}`, `/art/stage7/animal-${a}.png`, {
        frameWidth: 24,
        frameHeight: 24,
      })
    }
    for (const meta of Object.values(ENEMY_SHEET_MAP)) {
      this.load.image(`enemy-sheet-${meta.id}`, `/art/enemies/${meta.id}.png`)
    }
    for (let v = 0; v < 4; v++) {
      this.load.image(`tile-ground-${v}`, `/art/tiles/ground-${v}.png`)
    }
    this.load.image('tile-ground-top', '/art/tiles/ground-top.png')
    this.load.image('bg-bush-strip', '/art/tiles/bush-strip.png')
    for (const f of ['shadow-soft', 'glow-round', 'vignette'] as const) {
      this.load.image(`fx-${f}`, `/art/fx/${f}.png`)
    }
    this.load.image('gacha-machine', '/art/props/gacha-machine.png')
    this.load.spritesheet('gacha-capsules', '/art/props/gacha-capsules.png', {
      frameWidth: 64,
      frameHeight: 64,
    })
    for (const id of ['omamori', 'speed', 'power', 'stamina', 'luck'] as const) {
      this.load.image(`charm-${id}`, `/art/items/charm-${id}.png`)
    }
    // C2 mall art (PR-K / B7) — scrubber boss, floor blower, acid FX, clutter props.
    this.load.spritesheet('c2-scrubber', '/art/c2/scrubber-sheet.png', {
      frameWidth: 112,
      frameHeight: 80,
    })
    // fix-play-8 §8e: optional vacuum boss sheet (3 frames) + wind FX / pillar.
    // Missing files stay unloaded; MallScrubber / Stage6World fall back.
    // fix-play-8b: sheet is 751×160 → three 250×160 frames (idle / suck / hurt).
    // fix-play-9：舉旗裁判 561×160 → 3 格（平時／紅舉／藍舉）；旗、煙霧、水氹、黑雲、石。
    this.load.spritesheet('flag-referee-3f', '/art/mini2/flag-referee-3f.png', {
      frameWidth: 187,
      frameHeight: 160,
    })
    this.load.image('flag-red', '/art/mini2/flag-red.png')
    this.load.image('flag-blue', '/art/mini2/flag-blue.png')
    // bike climb rock (prefer rock.png; climb-stone kept as legacy alias path)
    this.load.image('mini2-rock', '/art/mini2/rock.png')
    this.load.image('climb-stone', '/art/mini2/rock.png')
    this.load.spritesheet('fx-smoke-4f', '/art/fx/smoke-4f.png', {
      frameWidth: 102,
      frameHeight: 96,
    })
    // umbrella-scroll-1: stun stars above 琪寶寶
    this.load.spritesheet('fx-dizzy-3f', '/art/fx/dizzy-3f.png', {
      frameWidth: 63,
      frameHeight: 40,
    })
    this.load.image('mini2-puddle', '/art/mini2/puddle.png')
    this.load.image('mini2-rain-cloud', '/art/mini2/rain-cloud.png')
    // umbrella-scroll-1 parallax (also in ART_WIRE_8; explicit Boot preload for QA)
    this.load.image('umb-scroll-sky', '/art/umb-scroll/sky.png')
    this.load.image('umb-scroll-mountains', '/art/umb-scroll/mountains.png')
    this.load.image('umb-scroll-road', '/art/umb-scroll/road.png')
    this.load.spritesheet('vacuum-boss-3f', '/art/boss/vacuum-boss-3f.png', {
      frameWidth: 250,
      frameHeight: 160,
    })
    this.load.image('wind-4f', '/art/fx/wind-4f.png')
    this.load.image('wind-pillar', '/art/boss/wind-pillar.png')
    this.load.spritesheet('c2-blower', '/art/c2/blower-sheet.png', {
      frameWidth: 48,
      frameHeight: 40,
    })
    this.load.spritesheet('c2-acid-puddle', '/art/c2/acid-puddle-strip.png', {
      frameWidth: 64,
      frameHeight: 10,
    })
    this.load.spritesheet('c2-acid-drip', '/art/c2/acid-fx.png', {
      frameWidth: 12,
      frameHeight: 12,
    })
    for (const prop of [
      'plant',
      'bench',
      'trash',
      'sign',
      'cart',
      'barrier',
      'escalator',
      'lightbox',
      'lift-door',
    ] as const) {
      this.load.image(`c2-prop-${prop}`, `/art/c2/prop-${prop}.png`)
    }
    this.load.image('c2-mall-props', '/art/c2/mall-props.png')
    // art-wire-3: HD friend sheets (caged/cheer/wave/sit) + cage collision art.
    this.load.image('friend-cage', '/art/friends/cage.png')
    preloadFriendArt(this)
    this.load.image('art-enemy', '/art/fish-enemy.png')
    preloadArtOverrides(this)
    preloadStage1Deco(this)
    preloadPhotoSpot(this)
    preloadHeroAnims(this)
    preloadStage7Art(this)
    preloadStage8Art(this)
    preloadStage910Art(this)
    preloadStageBgWire(this)
    preloadFxAnims(this)
    preloadRound1Map(this)
    preloadCustomConfig(this)
    // art-wire-5: Manus art-props-2 (floors / props / stalls) + #204 chars for auto cutscenes.
    preloadPropArt(this)
    // art-wire-5 append (#210): mall sign icons replace procedural s6 icons.
    preloadShopIcons(this)
    // art-wire-6: Manus art-props-3 (auto BGs, mall décor, warehouse, honey/coin, pits).
    preloadPropArt6(this)
    // mini-art-2: pour / coffee / tilt / claw / fire / memory overlays.
    preloadMini2Art(this)
    // art-wire-7 again at end — second queue pass if an early start drained the list.
    preloadArtWire7(this)
    // art-wire-8: minigame BGs/props, shop décor, tip/warning signs.
    preloadArtWire8(this)
  }

  private wire7Retries = 0
  private wire8Retries = 0

  private onAssetsReady() {
    if (this.finishing) return
    // polish-2: rest-pack COMPLETE can fire before art-wire-7 finishes (or if it was
    // skipped). Re-queue any missing keys and only finish once they exist (max 2 tries).
    const missing = ART_WIRE_7.filter(({ key }) => !this.textures.exists(key))
    if (missing.length > 0 && this.wire7Retries < 2) {
      this.wire7Retries++
      console.log('[boot] art-wire-7 retry', this.wire7Retries, 'missing', missing.length)
      this.time.delayedCall(0, () => {
        if (this.finishing) return
        for (const { key, url } of missing) {
          if (!this.textures.exists(key)) this.load.image(key, url)
        }
        preloadArtWire7(this)
        this.load.once(Phaser.Loader.Events.COMPLETE, () => this.onAssetsReady())
        this.load.start()
      })
      return
    }
    // fix-play-8b: same race for late art-wire-8 stills (leaf/branch/float-*/wave…).
    // Only queue keys that are missing AND not already in the loader list — never
    // call preloadArtWire8 again (re-queue throws / stalls COMPLETE).
    const missing8 = ART_WIRE_8.filter(({ key }) => !this.textures.exists(key))
    if (missing8.length > 0 && this.wire8Retries < 4) {
      this.wire8Retries++
      console.log('[boot] art-wire-8 retry', this.wire8Retries, 'missing', missing8.map((m) => m.key))
      this.time.delayedCall(0, () => {
        if (this.finishing) return
        for (const { key, url } of missing8) {
          if (this.textures.exists(key)) continue
          try {
            this.load.image(key, url)
          } catch (e) {
            console.warn('[boot] art-wire-8 skip', key, e)
          }
        }
        this.load.once(Phaser.Loader.Events.COMPLETE, () => this.onAssetsReady())
        if (!this.load.isLoading()) this.load.start()
      })
      return
    }
    if (missing8.length > 0) {
      console.warn('[boot] art-wire-8 still missing after retries', missing8.map((m) => m.key))
    }
    // QA: ?holdLoading=1 keeps the poster up for screenshots / bee loops.
    const holdLoading =
      typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('holdLoading') === '1'
    if (holdLoading) {
      this.phase = 'rest'
      this.publishLoadingHook()
      return
    }
    this.finishing = true
    this.phase = 'finish'
    this.setProgress(1)

    registerTiles(this)
    registerWorldArt(this)
    registerHoneyArt(this)
    registerIsoArt(this)
    registerUiArt(this)
    bindFloorAliases(this)
    const swapped = applyEnemyPlaceholderTextures(this)
    this.registry.set('enemyPlaceholders', swapped)
    this.registry.set('artOverrides', applyArtOverrides(this))
    applyStage1Deco(this)
    hardenPhotoTexture(this)
    createHeroAnims(this)
    createFriendAnims(this)
    createStage7Anims(this)
    createStage8Anims(this)
    createStage910Anims(this)
    markStageBgWire(this)
    for (const key of this.textures.getTextureKeys()) {
      if (
        key === 'friend-cage' ||
        key === 'gacha-machine' ||
        key.startsWith('tile-ground-') ||
        key === 'bg-bush-strip'
      ) {
        markHd(this.textures.get(key), HD_PROP_RES)
      }
    }
    createFxAnims(this)
    this.applyCelCoinTexture()
    // ui-kit-1: nearest filter on all ui2 chrome (pixel art).
    for (const key of this.textures.getTextureKeys()) {
      if (key.startsWith('ui2-')) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
    applyMini2Nearest(this)
    for (const key of [
      'flag-referee-3f',
      'flag-red',
      'flag-blue',
      'mini2-rock',
      'climb-stone',
      'fx-smoke-4f',
      'fx-dizzy-3f',
      'mini2-puddle',
      'mini2-rain-cloud',
    ]) {
      if (this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
    // art-wire-6: jars + coin-spin after FX/cel so Manus sheets win.
    bindArtProps6Pickups(this)
    applyArtWire7Nearest(this)
    applyArtWire8Nearest(this)
    this.bakeCastTextures()
    this.thickenPropOutlines()
    this.hardenSeamTiles()
    this.auditObjectCatalog()

    this.registry.set('gameConfig', {
      round: 1,
      stageId: 'creek-path',
      stageTitle: '第一關・百畝樹林',
      stageSub: '奪回蜂蜜・野餐之路',
      cast: ['倫寶', '琪寶寶', '噗噗'] as const,
      maxHp: 6,
      coinsStart: 5,
    })

    // 100%: empty→full crossfade, hold 0.4s, then finish jump/fade.
    const afterReveal = () => {
      this.time.delayedCall(400, () => this.playFinishTransition())
    }
    if (this.honey?.hasPot) {
      void revealFullPot(this, this.honey).then(afterReveal)
    } else {
      afterReveal()
    }
  }

  private playFinishTransition() {
    const jumpMs = HEAD_JUMP_MS
    const fadeMs = Math.min(HEAD_FADE_MS, FINISH_ANIM_MAX_MS - jumpMs)
    for (const h of this.heads) {
      this.tweens.add({
        targets: h.img,
        y: h.baseY - 18,
        duration: jumpMs * 0.45,
        yoyo: true,
        ease: 'Quad.out',
      })
      this.tweens.add({
        targets: h.shadow,
        y: h.baseY + h.shadowOff - 18,
        duration: jumpMs * 0.45,
        yoyo: true,
        ease: 'Quad.out',
      })
      if (h.frame) {
        this.tweens.add({
          targets: h.frame,
          y: h.baseY - 18,
          duration: jumpMs * 0.45,
          yoyo: true,
          ease: 'Quad.out',
        })
      }
    }
    this.time.delayedCall(jumpMs, () => {
      const fadeTargets = [
        this.forestBg,
        this.vignette,
        this.headsRoot,
        this.honey?.root,
        this.progressText,
      ].filter(Boolean) as Phaser.GameObjects.GameObject[]
      this.tweens.add({
        targets: fadeTargets,
        alpha: 0,
        duration: fadeMs,
        onComplete: () => {
          this.phase = 'done'
          this.publishLoadingHook()
          loadCustomSkins(this, () => this.scene.start('studio'))
        },
      })
    })
  }

  private publishLoadingHook() {
    const layoutHook = (window as unknown as { __SAKE_LOADING_LAYOUT__?: unknown }).__SAKE_LOADING_LAYOUT__
    ;(window as unknown as { __SAKE_LOADING__: unknown }).__SAKE_LOADING__ = {
      phase: this.phase,
      progress: this.loadProgress,
      pct: Math.round(this.loadProgress * 100),
      headCount: this.heads.length,
      castNames: ['倫寶', '琪寶寶', '噗噗'],
      friendNames: allLoadingHeadSpecs()
        .filter((s) => !['lunbo', 'kibobo', 'pupu'].includes(s.id))
        .map((s) => s.name),
      rayCount: 0,
      stamp: this.stampLabel || buildStampLabel(),
      forest: this.forestBg
        ? { scale: this.forestBg.scaleX, baseScale: this.forestBaseScale }
        : null,
      layout: layoutHook ?? null,
      honey: this.honey
        ? {
            hasPot: this.honey.hasPot,
            hasBees: this.honey.hasBees,
            displayProgress: this.honey.displayProgress,
            targetProgress: this.honey.targetProgress,
            potBottomY: this.honey.potBottomY,
            fullRevealed: this.honey.fullRevealed,
          }
        : null,
      /** QA: freeze honey bar / label at a given 0–1 progress (loading-light-1). */
      setProgress: (p: number) => this.setProgress(p),
      /** QA: snap progress; &lt;100% empty pot, 100% reveal full. */
      snapProgress: (p: number) => {
        this.progressHold = Phaser.Math.Clamp(p, 0, 1)
        this.setProgress(this.progressHold)
        if (this.honey) {
          setHoneyProgress(this.honey, this.progressHold)
          this.honey.displayProgress = this.progressHold
          if (this.progressHold >= 1) {
            void revealFullPot(this, this.honey)
          } else {
            showEmptyPot(this.honey)
          }
          updateLoadingHoney(this, this.honey, 1, 0)
        }
      },
      clearProgressHold: () => {
        this.progressHold = null
      },
      revealFullPot: () => (this.honey ? revealFullPot(this, this.honey) : Promise.resolve()),
    }
  }

  /** Prefer cel PNG coin over procedural koban paint (heroes + coin share style). */
  private applyCelCoinTexture() {
    if (!this.textures.exists('coin-cel')) return
    const src = this.textures.get('coin-cel').getSourceImage() as HTMLImageElement | HTMLCanvasElement
    const w = (src as { width: number }).width | 0
    const h = (src as { height: number }).height | 0
    if (w < 4 || h < 4) return
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(src as CanvasImageSource, 0, 0)
    if (this.textures.exists('coin')) this.textures.remove('coin')
    this.textures.addCanvas('coin', canvas)
  }

  /**
   * Shared resolution + outer border for cast / weapons / props.
   * NEAREST bake ×1 + 1px ink — no soft AA (bible stage 3).
   */
  private bakeCastTextures() {
    const fitH: Record<string, number> = {
      'art-enemy-barrel': TARGET_H_ENEMY_M,
      'art-enemy-elephant': TARGET_H_ENEMY_L,
      'prop-honey-stack': TARGET_H_ITEM + 4,
      'prop-honey-pot': TARGET_H_ITEM,
      // M6 hazard-durian stays at native 18×22 (same as jar) — no nearestFit upscale.
    }
    for (const [key, h] of Object.entries(fitH)) {
      if (this.textures.exists(key)) nearestFitTextureHeight(this, key, h)
    }

    const actors = [
      'art-salmon',
      'art-girl',
      'art-bear',
      'art-enemy',
      'art-enemy-barrel',
      'art-enemy-elephant',
    ] as const
    const playObjects = [
      ...actors,
      'prop-sword',
      'prop-enemy-knife',
      'prop-enemy-spear',
      'prop-enemy-club',
      'prop-enemy-trunk',
      'fx-salmon-shot',
      'fx-fish-bullet',
      'fx-honey',
      'fx-elephant-trunk-0',
      'fx-elephant-trunk-1',
      'fan3d',
      'prop-fan',
      'prop-honey-stack',
      'prop-honey-pot',
      'hazard-durian',
      'pickup-sushi',
      'pickup-sushi-tamago',
      'pickup-sushi-ebi',
      'pickup-sushi-deluxe',
      'goal3d',
      'pot3d',
      'chest3d',
      'crate3d',
      'coin',
      'prop-tent',
      'prop-picnic-table',
      'prop-campfire',
      'prop-picnic',
      'prop-shrine',
      'blk-spike',
    ] as const

    for (const key of playObjects) {
      if (!this.textures.exists(key)) continue
      if (REPLACED_STILLS.has(key)) continue
      const hdRes = this.textures.get(key).source[0]?.resolution ?? 1
      bakePixelTexture(this, key, BAKE_RES_FACTOR)
      thickenSpriteOutline(this, key, OUTLINE_WIDTH * hdRes, OUTLINE_INK)
      markHd(this.textures.get(key), hdRes)
      setActorNearestFilter(this, key)
    }

    registerWalkCycle(this, 'art-salmon', WALK_FRAMES)
    registerWalkCycle(this, 'art-girl', WALK_FRAMES)
    registerIdleBreath(this, 'art-salmon')
    registerIdleBreath(this, 'art-girl')
    registerIdleBreath(this, 'art-bear')
    registerWalkCycle(this, 'art-bear', WALK_FRAMES)
    registerEnemyCombatFrames(this, 'art-enemy')
    registerEnemyCombatFrames(this, 'art-enemy-barrel')
    registerEnemyCombatFrames(this, 'art-enemy-elephant')

    for (const key of actors) setActorNearestFilter(this, key)

    bakeFixedSizeTexture(this, 'art-salmon', 'hud-face-boy', 16)
    bakeFixedSizeTexture(this, 'art-girl', 'hud-face-girl', 16)
    bakeFixedSizeTexture(this, 'coin', 'hud-coin', 12)
  }

  private thickenPropOutlines() {
    for (const key of [
      'prop-tree3d',
      'prop-house3d',
      'prop-torii',
      'prop-bridge',
      'prop-banner',
      'prop-lantern3d',
      'prop-owl',
      'lm-mount-1',
      'lm-mount-2',
      'lm-mount-3',
      'lm-mount-4',
      'lm-cloud-1',
      'lm-cloud-2',
      'lm-cloud-3',
      'lm-river',
    ]) {
      if (!this.textures.exists(key)) continue
      const hdRes = this.textures.get(key).source[0]?.resolution ?? 1
      thickenSpriteOutline(this, key, OUTLINE_WIDTH * hdRes, OUTLINE_INK)
      if (hdRes > 1) markHd(this.textures.get(key), hdRes)
      setActorNearestFilter(this, key)
    }
  }

  private hardenSeamTiles() {
    for (const key of [
      'water-deep',
      'water-mid',
      'water-foam',
      'blk-grass',
      'til-grass',
      'blk-wood',
      'til-wood',
      'blk-stone',
      'blk-spike',
      'til-spike',
      'bg-horizon',
      'bg-sky',
    ]) {
      hardenTextureAlpha(this, key, 80)
      sealTextureSeamsX(this, key)
    }
  }

  private auditObjectCatalog() {
    const missing: string[] = []
    for (const key of allCatalogTextureKeys()) {
      if (!this.textures.exists(key)) missing.push(key)
    }
    this.registry.set('objectCatalog', {
      count: OBJECT_CATALOG.length,
      missing,
      ids: OBJECT_CATALOG.map((e) => e.id),
    })
    if (missing.length) {
      console.warn('[objectCatalog] missing textures after bake:', missing)
    }
  }
}
