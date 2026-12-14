/**
 * art-wire-7 — titles, map markers, mall/market décor, minigame props, loading frames.
 * Visual swap only — collision / gameplay numbers unchanged.
 * Keys = filename without extension.
 */
import Phaser from 'phaser'

/** All art-wire-7 stills (key = basename without extension). */
export const ART_WIRE_7: ReadonlyArray<{ key: string; url: string }> = [
  // Titles
  { key: 'title-s1', url: '/art/titles/title-s1.jpg' },
  { key: 'title-s2', url: '/art/titles/title-s2.jpg' },
  { key: 'title-s3', url: '/art/titles/title-s3.jpg' },
  { key: 'title-s4', url: '/art/titles/title-s4.jpg' },
  { key: 'title-s5', url: '/art/titles/title-s5.jpg' },
  { key: 'title-s6', url: '/art/titles/title-s6.jpg' },
  { key: 'title-s7', url: '/art/titles/title-s7.jpg' },
  { key: 'title-tbc', url: '/art/titles/title-tbc.jpg' },
  // Map markers
  { key: 'marker-cleared', url: '/art/map2/marker-cleared.png' },
  { key: 'marker-locked', url: '/art/map2/marker-locked.png' },
  { key: 'marker-next', url: '/art/map2/marker-next.png' },
  { key: 'marker-mystery', url: '/art/map2/marker-mystery.png' },
  // Mall décor
  { key: 'mall-signboard-wide', url: '/art/mall-deco/mall-signboard-wide.png' },
  { key: 'wet-floor-sign', url: '/art/mall-deco/wet-floor-sign.png' },
  { key: 'mall-painting', url: '/art/mall-deco/mall-painting.png' },
  { key: 'mall-bench', url: '/art/mall-deco/mall-bench.png' },
  { key: 'mall-kiosk', url: '/art/mall-deco/mall-kiosk.png' },
  { key: 'mall-plant', url: '/art/mall-deco/mall-plant.png' },
  // Night market
  { key: 'lantern-string', url: '/art/stage3-deco/lantern-string.png' },
  { key: 'food-cart', url: '/art/stage3-deco/food-cart.png' },
  // Props
  { key: 'cage-empty', url: '/art/props2/cage-empty.png' },
  { key: 'junk-pile', url: '/art/props2/junk-pile.png' },
  { key: 'camera-instant', url: '/art/props2/camera-instant.png' },
  { key: 'polaroid-bears', url: '/art/props2/polaroid-bears.png' },
  { key: 'quiz-podium', url: '/art/props2/quiz-podium.png' },
  { key: 'quiz-answer-board', url: '/art/props2/quiz-answer-board.png' },
  // Mini2 sashimi / recipe
  { key: 'salmon-whole', url: '/art/mini2/salmon-whole.png' },
  { key: 'chef-knife', url: '/art/mini2/chef-knife.png' },
  { key: 'sashimi-plate', url: '/art/mini2/sashimi-plate.png' },
  { key: 'ing-rice', url: '/art/mini2/ing-rice.png' },
  { key: 'ing-maki', url: '/art/mini2/ing-maki.png' },
  { key: 'ing-cucumber', url: '/art/mini2/ing-cucumber.png' },
  { key: 'ing-egg', url: '/art/mini2/ing-egg.png' },
  // Loading frames / FX
  { key: 'badge-frame-wood', url: '/art/loading/badge-frame-wood.png' },
  { key: 'badge-frame-gold', url: '/art/loading/badge-frame-gold.png' },
  { key: 'sparkle', url: '/art/loading/sparkle.png' },
]

export function preloadArtWire7(scene: Phaser.Scene) {
  for (const { key, url } of ART_WIRE_7) {
    if (!scene.textures.exists(key)) scene.load.image(key, url)
  }
}

/** Late-load any missing wire-7 stills (Boot rest-pack can finish without them). */
export function ensureArtWire7(scene: Phaser.Scene, onReady: () => void) {
  const missing = ART_WIRE_7.filter(({ key }) => !scene.textures.exists(key))
  if (!missing.length) {
    onReady()
    return
  }
  for (const { key, url } of missing) scene.load.image(key, url)
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    applyArtWire7Nearest(scene)
    onReady()
  })
  scene.load.start()
}

/** Optional nearest filter after Boot rest pack completes. */
export function applyArtWire7Nearest(scene: Phaser.Scene) {
  for (const { key } of ART_WIRE_7) {
    if (scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
  }
}

/** Fit image to display height, keep aspect. */
export function fitDisplayHeight(img: Phaser.GameObjects.Image, h: number) {
  const tw = Math.max(1, img.width || 1)
  const th = Math.max(1, img.height || 1)
  img.setDisplaySize((tw / th) * h, h)
}

/** Fit image to display width, keep aspect. */
export function fitDisplayWidth(img: Phaser.GameObjects.Image, w: number) {
  const tw = Math.max(1, img.width || 1)
  const th = Math.max(1, img.height || 1)
  img.setDisplaySize(w, (th / tw) * w)
}
