/**
 * art-s9s10 — wire Manus #173 stage 9–10 enemy/boss sheets.
 * JSON `frames` lists are authoritative; FPS are preview-only.
 */
import Phaser from 'phaser'
import { markHd } from './heroAnims'
import s9jailguardMeta from '../../data/anim/s9jailguard.json'
import s9lockbotMeta from '../../data/anim/s9lockbot.json'
import s9chiefMeta from '../../data/anim/s9chief.json'
import s10buildingguardMeta from '../../data/anim/s10buildingguard.json'
import s10leonMeta from '../../data/anim/s10leon.json'

export type Stage910AnimId =
  | 's9jailguard'
  | 's9lockbot'
  | 's9chief'
  | 's10buildingguard'
  | 's10leon'

type AnimDef = {
  start?: number
  count?: number
  frames?: number[]
  fps: number
  loop: boolean
}

type SheetMeta = {
  frameWidth: number
  frameHeight: number
  res?: number
  columns?: number
  anims: Record<string, AnimDef>
  aliases?: Record<string, string>
  sheet: string
}

const SHEETS: Record<Stage910AnimId, SheetMeta> = {
  s9jailguard: {
    ...(s9jailguardMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage9/enemies/s9jailguard.png',
    aliases: {
      // JailGuard stand-in names → sheet anims
      reach: 'warning',
      hit: 'hurt',
      die: 'defeat',
    },
  },
  s9lockbot: {
    ...(s9lockbotMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage9/enemies/s9lockbot.png',
    aliases: {
      reach: 'warning',
      hit: 'hurt',
      die: 'defeat',
    },
  },
  s9chief: {
    ...(s9chiefMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage9/enemies/s9chief.png',
    aliases: {
      // ChiefWarden used triboss names previously
      rain: 'baton_sweep',
      point: 'key_throw',
      hurt: 'hurt',
      hit: 'hurt',
      die: 'defeat',
      idle: 'idle',
      defeat: 'defeat',
      // warn/act pairs used by go()
      slamWarn: 'baton_warning',
      slam: 'baton_sweep',
      keyWarn: 'key_warning',
      keyThrow: 'key_throw',
      gateWarn: 'gate_warning',
      gateDrop: 'gate_action',
      keysDown: 'weakpoint_glow',
      open_cage: 'open_cage',
    },
  },
  s10buildingguard: {
    ...(s10buildingguardMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage10/enemies/s10buildingguard.png',
    aliases: {
      reach: 'warning',
      hit: 'hurt',
      die: 'defeat',
    },
  },
  s10leon: {
    ...(s10leonMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage10/enemies/s10leon.png',
    aliases: {
      idle: 'idle',
      walk: 'idle',
      hurt: 'hurt',
      hit: 'hurt',
      die: 'defeat',
      defeat: 'defeat',
      rain: 'charge',
      point: 'shield_bash',
      // Leon act aliases
      chargeWarn: 'charge_warning',
      charge: 'charge',
      tired: 'exhausted_glow',
      shieldWarn: 'shield_warning',
      shieldBash: 'shield_bash',
      callWarn: 'call_warning',
      unlock: 'unlock',
    },
  },
}

export function stage910AnimTex(id: Stage910AnimId) {
  return `anim-${id}`
}

export function hasStage910Anim(scene: Phaser.Scene, id: Stage910AnimId) {
  const first = Object.keys(SHEETS[id].anims)[0]
  return scene.textures.exists(stage910AnimTex(id)) && !!first && scene.anims.exists(`${id}-${first}`)
}

/** art-wire-5 append: #210 S9/S10 story stills — texture key `story-<basename>`. */
export const STAGE9_STORY_STILLS = [
  'S9_A_籠車向上',
  'S9_B_籠舍有水無水',
  'S9_C_籠中噗噗與護目鏡',
  'S9_D_舊紀錄與獄卒影子',
  'S9_E_打開籠門',
] as const

export const STAGE10_STORY_STILLS = [
  'S10_A_後巷廢液',
  'S10_B_冷清大堂',
  'S10_C_升降機戒備',
  'S10_D_原稿與摘要',
  'S10_E_頂層門前',
] as const

/** Section enter still (one plate each), same pattern as S8. */
export const STAGE9_SECTION_ENTER_STILL: Record<string, string> = {
  A: 'S9_A_籠車向上',
  B: 'S9_B_籠舍有水無水',
  C: 'S9_C_籠中噗噗與護目鏡',
  D: 'S9_D_舊紀錄與獄卒影子',
  E: 'S9_E_打開籠門',
}

export const STAGE10_SECTION_ENTER_STILL: Record<string, string> = {
  A: 'S10_A_後巷廢液',
  B: 'S10_B_冷清大堂',
  C: 'S10_C_升降機戒備',
  D: 'S10_D_原稿與摘要',
  E: 'S10_E_頂層門前',
}

export const STAGE9_BOSS_STILL = 'S9_E_打開籠門'
export const STAGE10_BOSS_STILL = 'S10_E_頂層門前'

export function preloadStage910Art(scene: Phaser.Scene) {
  for (const [id, m] of Object.entries(SHEETS) as [Stage910AnimId, SheetMeta][]) {
    scene.load.spritesheet(stage910AnimTex(id), m.sheet, {
      frameWidth: m.frameWidth,
      frameHeight: m.frameHeight,
    })
  }
  for (const id of [...STAGE9_STORY_STILLS, ...STAGE10_STORY_STILLS]) {
    scene.load.image(`story-${id}`, `/art/story/${id}.png`)
  }
}

function framesFor(scene: Phaser.Scene, texKey: string, a: AnimDef): Phaser.Types.Animations.AnimationFrame[] {
  if (a.frames?.length) {
    return a.frames.map((frame) => ({ key: texKey, frame }))
  }
  const start = a.start ?? 0
  const count = a.count ?? 1
  return scene.anims.generateFrameNumbers(texKey, { start, end: start + count - 1 })
}

export function createStage910Anims(scene: Phaser.Scene) {
  for (const [id, m] of Object.entries(SHEETS) as [Stage910AnimId, SheetMeta][]) {
    const key = stage910AnimTex(id)
    if (!scene.textures.exists(key)) {
      console.error(`[stage910Art] missing ${key}`)
      continue
    }
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    markHd(scene.textures.get(key), m.res ?? 1)
    for (const [name, a] of Object.entries(m.anims)) {
      const animKey = `${id}-${name}`
      if (scene.anims.exists(animKey)) continue
      scene.anims.create({
        key: animKey,
        frames: framesFor(scene, key, a),
        frameRate: a.fps,
        repeat: a.loop ? -1 : 0,
      })
    }
    for (const [alias, target] of Object.entries(m.aliases ?? {})) {
      const aliasKey = `${id}-${alias}`
      if (scene.anims.exists(aliasKey)) continue
      const srcDef = m.anims[target]
      if (!srcDef) continue
      scene.anims.create({
        key: aliasKey,
        frames: framesFor(scene, key, srcDef),
        frameRate: srcDef.fps,
        repeat: srcDef.loop ? -1 : 0,
      })
    }
  }
  for (const id of [...STAGE9_STORY_STILLS, ...STAGE10_STORY_STILLS]) {
    const key = `story-${id}`
    if (scene.textures.exists(key)) markHd(scene.textures.get(key), 2)
  }
}
