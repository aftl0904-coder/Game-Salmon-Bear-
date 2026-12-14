import Phaser from 'phaser'
import { DEPTH } from './engine/depth'
import { isMuted, toggleMute, unlockAudio } from './audio'

/**
 * HUD mute toggle — ui-kit-1: icon-sound ~28×28, hit ≥40×40.
 */
export function mountMuteButton(
  scene: Phaser.Scene,
  x = 36,
  y = 36,
): Phaser.GameObjects.Container {
  const root = scene.add.container(x, y).setScrollFactor(0).setDepth(DEPTH.UI + 90)

  const hit = scene.add
    .rectangle(0, 0, 40, 40, 0x000000, 0.001)
    .setInteractive({ useHandCursor: true })

  const icon = scene.textures.exists('ui2-icon-sound')
    ? scene.add.image(0, 0, 'ui2-icon-sound').setDisplaySize(24, 24)
    : scene.add.circle(0, 0, 11, 0x1a1420).setStrokeStyle(1, 0xe0b86a)

  if (icon instanceof Phaser.GameObjects.Image) {
    scene.textures.get('ui2-icon-sound').setFilter(Phaser.Textures.FilterMode.NEAREST)
  }

  root.add([hit, icon])

  const refresh = () => {
    const m = isMuted()
    if (icon instanceof Phaser.GameObjects.Image) {
      icon.setAlpha(m ? 0.45 : 1)
      icon.setTint(m ? 0x886655 : 0xffffff)
    } else {
      ;(icon as Phaser.GameObjects.Arc).setFillStyle(m ? 0x3a2820 : 0x1a1420)
    }
  }
  refresh()

  const onToggle = (p?: Phaser.Input.Pointer) => {
    p?.event?.preventDefault?.()
    unlockAudio()
    toggleMute()
    refresh()
  }
  hit.on('pointerdown', onToggle)

  scene.events.once('shutdown', () => root.destroy(true))
  return root
}
