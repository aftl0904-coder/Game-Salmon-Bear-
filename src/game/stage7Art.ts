/**
 * art-wire-2 — Manus stage-7 enemy/boss sheets (s7hop / s7shield / s7can / s7trainer).
 * JSON anim lists are authoritative; aliases cover stand-in names from old tinted skins.
 */
import Phaser from 'phaser'
import { markHd } from './heroAnims'
import s7hopMeta from '../../data/anim/s7hop.json'
import s7shieldMeta from '../../data/anim/s7shield.json'
import s7canMeta from '../../data/anim/s7can.json'
import s7trainerMeta from '../../data/anim/s7trainer.json'

export type Stage7AnimId = 's7hop' | 's7shield' | 's7can' | 's7trainer'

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

const SHEETS: Record<Stage7AnimId, SheetMeta> = {
  s7hop: {
    ...(s7hopMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage7/enemies/s7hop.png',
    aliases: {
      // HopCage used honeyzombie names
      crouch: 'warning',
      reach: 'warning',
      hit: 'hurt',
      die: 'defeat',
    },
  },
  s7shield: {
    ...(s7shieldMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage7/enemies/s7shield.png',
    aliases: {
      reach: 'warning',
      hit: 'hurt',
      die: 'defeat',
    },
  },
  s7can: {
    ...(s7canMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage7/enemies/s7can.png',
    aliases: {
      reach: 'warning',
      hit: 'hurt',
      die: 'defeat',
    },
  },
  s7trainer: {
    ...(s7trainerMeta as Omit<SheetMeta, 'sheet' | 'aliases'>),
    sheet: '/art/stage7/enemies/s7trainer.png',
    aliases: {
      // SecurityDirector (trainer) used triboss names
      shield: 'warning',
      point: 'attack',
      rain: 'attack',
      unmask: 'exhausted',
      hit: 'hurt',
      die: 'defeat',
    },
  },
}

export function stage7AnimTex(id: Stage7AnimId) {
  return `anim-${id}`
}

export function hasStage7Anim(scene: Phaser.Scene, id: Stage7AnimId) {
  const first = Object.keys(SHEETS[id].anims)[0]
  return scene.textures.exists(stage7AnimTex(id)) && !!first && scene.anims.exists(`${id}-${first}`)
}

export function preloadStage7Art(scene: Phaser.Scene) {
  for (const [id, m] of Object.entries(SHEETS) as [Stage7AnimId, SheetMeta][]) {
    scene.load.spritesheet(stage7AnimTex(id), m.sheet, {
      frameWidth: m.frameWidth,
      frameHeight: m.frameHeight,
    })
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

export function createStage7Anims(scene: Phaser.Scene) {
  for (const [id, m] of Object.entries(SHEETS) as [Stage7AnimId, SheetMeta][]) {
    const key = stage7AnimTex(id)
    if (!scene.textures.exists(key)) {
      console.error(`[stage7Art] missing ${key}`)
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
        frameRate: a.fps ?? 6,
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
        frameRate: srcDef.fps ?? 6,
        repeat: srcDef.loop ? -1 : 0,
      })
    }
  }
}
