import Phaser from 'phaser'
import chatterRaw from '../../data/friend-chatter.json'
import scaleRaw from '../../data/friends-hd-scale.json'
import { markHd } from './heroAnims'

/**
 * 噗噗's picnic friends (docs/bible/friends.md): plush toys locked in honey-crate cages.
 * art-wire-3: Manus HD sheets in public/art/friends-hd/<id>.png
 * (4 stills: caged / cheer / wave / sit). Trail uses idle＝wave 格（企定）；冇 walk。
 */

/** Fun-1 F14: clear / shop one-liners (docs/bible/friend-chatter-copilot.json). */
type FriendChatter = { id: string; name: string; clear_chat: string; shop: string; picnic: string }
const FRIEND_CHATTER = (chatterRaw as { friends: FriendChatter[] }).friends
const CHATTER_BY_ID: Record<string, FriendChatter> = Object.fromEntries(FRIEND_CHATTER.map((f) => [f.id, f]))

export function friendChatter(id: string): FriendChatter | null {
  return CHATTER_BY_ID[id] ?? null
}

/** Pick one rescued friend at random; null if none. */
export function pickFriendChatter(ids: string[]): FriendChatter | null {
  const pool = ids.map((id) => CHATTER_BY_ID[id]).filter((f): f is FriendChatter => !!f)
  if (!pool.length) return null
  return pool[Math.floor(Math.random() * pool.length)]!
}

export type FriendId =
  | 'huihui'
  | 'guard'
  | 'denim'
  | 'brownie'
  | 'snowcat'
  | 'shiba'
  | 'ginger'
  | 'fleecy'
  | 'gnome'
  | 'tigercub'
  | 'kuro'

export type FriendPose = 'caged-idle' | 'cheer' | 'wave' | 'sit' | 'idle'

type Look = { name: string; fur: number; shirt: number; hat?: number; tall?: boolean }

export const FRIENDS: Record<FriendId, Look> = {
  huihui: { name: '熊仔', fur: 0xb78e6a, shirt: 0xf0c0cc },
  guard: { name: '英國熊', fur: 0x9a6a40, shirt: 0xc8281c, hat: 0x141014, tall: true },
  denim: { name: '小熊仔', fur: 0xd8b07a, shirt: 0x2c3e6a },
  brownie: { name: '招積熊', fur: 0x8a5a30, shirt: 0x1c1c20 },
  snowcat: { name: '北極熊', fur: 0xf4f0f0, shirt: 0xf4d8e0 },
  shiba: { name: '柴柴', fur: 0xd8904a, shirt: 0xf8f0e0 },
  ginger: { name: '薑餅', fur: 0xa86a38, shirt: 0x3a8a40, hat: 0xd02828 },
  fleecy: { name: '大pat熊', fur: 0x9a948c, shirt: 0xf8f6f0 },
  gnome: { name: '聖誕伯伯', fur: 0xf0e8e0, shirt: 0xc82828, hat: 0xd83030, tall: true },
  tigercub: { name: '虎仔', fur: 0xe8902a, shirt: 0xfaf0e0, hat: 0x3a6ac8 },
  kuro: { name: '喵仔', fur: 0x202026, shirt: 0x2a4a9a },
}

type ScaleMeta = {
  originalPx: [number, number]
  targetLogicalH: number
  contentH: { caged: number; cheer: number; wave: number; sit: number }
  displayScale: number
  frameWidth: number
  frameHeight: number
  columns: number
}

const SCALE: Record<string, ScaleMeta> = scaleRaw as unknown as Record<string, ScaleMeta>

const POSE_FRAME: Record<FriendPose, number> = {
  'caged-idle': 0,
  cheer: 1,
  wave: 2,
  sit: 3,
  // idle＝企定：reuse wave cell (standing). No walk strip on friends-hd.
  idle: 2,
}

export function friendTex(id: string) {
  return `friend-${id}`
}

export function friendAnimKey(id: string, pose: FriendPose) {
  return `friend-${id}-${pose}`
}

/** Relative display scale so HD content height ≈ original friends/ height ÷ 2. */
export function friendDisplayScale(id: string): number {
  return SCALE[id]?.displayScale ?? 0.13
}

export function friendFrameSize(id: string): { w: number; h: number; columns: number } {
  const m = SCALE[id]
  if (!m) return { w: 320, h: 384, columns: 4 }
  return { w: m.frameWidth, h: m.frameHeight, columns: m.columns }
}

/** Placeholder plush (32×40) — only if HD sheet failed to load. */
function drawFriend(scene: Phaser.Scene, id: FriendId) {
  const key = friendTex(id)
  if (scene.textures.exists(key)) return
  const f = FRIENDS[id]
  const g = scene.make.graphics({ x: 0, y: 0 }, false)
  const W = 32
  const H = 40
  const out = 0x1a1210
  const cx = W / 2
  const blob = (dx: number, col: number) => {
    g.fillStyle(col, 1)
    g.fillCircle(cx - 8, 13 + dx * 0, 4 + dx)
    g.fillCircle(cx + 8, 13, 4 + dx)
    g.fillEllipse(cx, 30, 22 + dx * 2, 18 + dx * 2)
    g.fillCircle(cx, 19, 10 + dx)
    g.fillEllipse(cx - 6, 38, 8 + dx * 2, 5 + dx * 2)
    g.fillEllipse(cx + 6, 38, 8 + dx * 2, 5 + dx * 2)
  }
  blob(1, out)
  blob(0, f.fur)
  g.fillStyle(f.shirt, 1).fillRect(cx - 10, 27, 20, 7)
  g.fillStyle(0xffffff, 0.18).fillCircle(cx - 3, 15, 4)
  g.fillStyle(out, 1).fillRect(cx - 4, 18, 2, 2).fillRect(cx + 2, 18, 2, 2).fillRect(cx - 1, 22, 2, 1)
  if (f.hat !== undefined) {
    g.fillStyle(f.hat, 1)
    if (f.tall) g.fillRect(cx - 6, 1, 12, 11)
    else g.fillTriangle(cx - 7, 11, cx + 7, 11, cx + 2, 2)
  }
  g.generateTexture(key, W, H)
  g.destroy()
}

/** Placeholder honey-crate cage (40×46). */
function drawCage(scene: Phaser.Scene) {
  if (scene.textures.exists('friend-cage')) return
  const g = scene.make.graphics({ x: 0, y: 0 }, false)
  const W = 40
  const H = 46
  g.fillStyle(0x1a1210, 1).fillRect(0, 0, W, 6).fillRect(0, H - 6, W, 6)
  g.fillStyle(0x8a5a30, 1).fillRect(1, 1, W - 2, 4).fillRect(1, H - 5, W - 2, 4)
  for (let x = 2; x < W; x += 7) {
    g.fillStyle(0x1a1210, 1).fillRect(x, 5, 4, H - 10)
    g.fillStyle(0xb07a40, 1).fillRect(x + 1, 5, 2, H - 10)
  }
  g.fillStyle(0x1a1210, 1).fillTriangle(W / 2 - 7, 30, W / 2 + 7, 30, W / 2, 18)
  g.fillStyle(0xffc030, 1).fillTriangle(W / 2 - 5, 29, W / 2 + 5, 29, W / 2, 20)
  g.generateTexture('friend-cage', W, H)
  g.destroy()
}

export function preloadFriendArt(scene: Phaser.Scene) {
  for (const id of Object.keys(FRIENDS) as FriendId[]) {
    const { w, h } = friendFrameSize(id)
    const key = friendTex(id)
    if (!scene.textures.exists(key)) {
      scene.load.spritesheet(key, `/art/friends-hd/${id}.png`, { frameWidth: w, frameHeight: h })
    }
  }
}

export function createFriendAnims(scene: Phaser.Scene) {
  for (const id of Object.keys(FRIENDS) as FriendId[]) {
    const key = friendTex(id)
    if (!scene.textures.exists(key)) {
      drawFriend(scene, id)
      continue
    }
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    // Sheets stay at native px; relative scale applied per-sprite via friendDisplayScale.
    markHd(scene.textures.get(key), 1)
    for (const pose of Object.keys(POSE_FRAME) as FriendPose[]) {
      const anim = friendAnimKey(id, pose)
      if (scene.anims.exists(anim)) continue
      const frame = POSE_FRAME[pose]
      scene.anims.create({
        key: anim,
        frames: [{ key, frame }],
        frameRate: 1,
        repeat: pose === 'cheer' ? 0 : -1,
      })
    }
  }
  drawCage(scene)
}

/** Apply pose + relative scale (origin feet). */
export function playFriendPose(
  spr: Phaser.GameObjects.Sprite,
  id: string,
  pose: FriendPose,
) {
  const key = friendTex(id)
  if (!spr.scene.textures.exists(key)) return
  const anim = friendAnimKey(id, pose)
  spr.setTexture(key, POSE_FRAME[pose])
  spr.setScale(friendDisplayScale(id))
  if (spr.scene.anims.exists(anim)) spr.anims.play(anim)
}

export function ensureFriendArt(scene: Phaser.Scene) {
  createFriendAnims(scene)
  for (const id of Object.keys(FRIENDS) as FriendId[]) {
    if (!scene.textures.exists(friendTex(id))) drawFriend(scene, id)
  }
  drawCage(scene)
}

export function isFriendId(id: string): id is FriendId {
  return id in FRIENDS
}

export function friendIds(): FriendId[] {
  return Object.keys(FRIENDS) as FriendId[]
}
