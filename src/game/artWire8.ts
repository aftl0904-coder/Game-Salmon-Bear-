/**
 * art-wire-8 — minigame BGs/props, shop décor, tip/warning signs.
 * Visual swap only — collision / gameplay numbers unchanged.
 * Keys = filename without extension.
 */
import Phaser from 'phaser'

/** All art-wire-8 stills (key = basename without extension). */
export const ART_WIRE_8: ReadonlyArray<{ key: string; url: string }> = [
  // umbrella-scroll-1 parallax layers
  { key: 'umb-scroll-sky', url: '/art/umb-scroll/sky.png' },
  { key: 'umb-scroll-mountains', url: '/art/umb-scroll/mountains.png' },
  { key: 'umb-scroll-road', url: '/art/umb-scroll/road.png' },
  // Minigame backgrounds (1280×720 JPG)
  { key: 'umbrella-bg', url: '/art/mini2/umbrella-bg.jpg' },
  { key: 'kite-bg', url: '/art/mini2/kite-bg.jpg' },
  { key: 'ferry-bg', url: '/art/mini2/ferry-bg.jpg' },
  { key: 'album-bg', url: '/art/mini2/album-bg.jpg' },
  { key: 'stealth-bg', url: '/art/mini2/stealth-bg.jpg' },
  { key: 'counter-bg', url: '/art/mini2/counter-bg.jpg' },
  { key: 'stall-bg', url: '/art/mini2/stall-bg.jpg' },
  { key: 'honeyshop-bg', url: '/art/mini2/honeyshop-bg.jpg' },
  // Minigame props
  { key: 'umbrella', url: '/art/mini2/umbrella.png' },
  { key: 'kite', url: '/art/mini2/kite.png' },
  { key: 'ferry', url: '/art/mini2/ferry.png' },
  { key: 'cutting-board', url: '/art/mini2/cutting-board.png' },
  { key: 'lantern-red', url: '/art/mini2/lantern-red.png' },
  { key: 'lantern-yellow', url: '/art/mini2/lantern-yellow.png' },
  { key: 'lantern-pink', url: '/art/mini2/lantern-pink.png' },
  { key: 'lantern-blue', url: '/art/mini2/lantern-blue.png' },
  // fix-play-8b: hazard / prop stills (Boot preload — never mid-game load.start)
  { key: 'leaf', url: '/art/mini2/leaf.png' },
  { key: 'branch', url: '/art/mini2/branch.png' },
  { key: 'branch-2', url: '/art/mini2/branch-2.png' },
  { key: 'tilt-block', url: '/art/mini2/tilt-block.png' },
  { key: 'float-crate', url: '/art/mini2/float-crate.png' },
  { key: 'float-log', url: '/art/mini2/float-log.png' },
  { key: 'wave', url: '/art/mini2/wave.png' },
  // wind-4f is queued in BootScene.queueRestAssets — do not re-queue here
  // (duplicate loader keys stall Phaser COMPLETE and skip later wire-8 stills).
  // Shop
  { key: 'shop-bg', url: '/art/shop/shop-bg.jpg' },
  { key: 'panel-dark', url: '/art/ui2/panel-dark.png' },
  { key: 'gear-heart', url: '/art/shop/gear-heart.png' },
  { key: 'gear-gun', url: '/art/shop/gear-gun.png' },
  { key: 'gear-armour', url: '/art/shop/gear-armour.png' },
  { key: 'gear-boots', url: '/art/shop/gear-boots.png' },
  { key: 'gear-charm', url: '/art/shop/gear-charm.png' },
  { key: 'weapon-sword', url: '/art/props2/weapon-sword.png' },
  // Signs
  { key: 'sign-hanging', url: '/art/props2/sign-hanging.png' },
  { key: 'sign-board', url: '/art/props2/sign-board.png' },
  { key: 'sign-warning', url: '/art/props2/sign-warning.png' },
]

export function preloadArtWire8(scene: Phaser.Scene) {
  for (const { key, url } of ART_WIRE_8) {
    if (!scene.textures.exists(key)) scene.load.image(key, url)
  }
}

/** Late-load any missing wire-8 stills (Boot rest-pack can finish without them). */
export function ensureArtWire8(scene: Phaser.Scene, onReady: () => void) {
  const missing = ART_WIRE_8.filter(({ key }) => !scene.textures.exists(key))
  if (!missing.length) {
    onReady()
    return
  }
  for (const { key, url } of missing) scene.load.image(key, url)
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    applyArtWire8Nearest(scene)
    onReady()
  })
  scene.load.start()
}

export function applyArtWire8Nearest(scene: Phaser.Scene) {
  for (const { key } of ART_WIRE_8) {
    if (scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST)
    }
  }
}
