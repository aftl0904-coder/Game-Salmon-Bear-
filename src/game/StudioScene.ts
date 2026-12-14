import { GAME_W, GAME_H } from './display'
import Phaser from 'phaser'
import { TouchInput } from './touchInput'

/**
 * Publisher splash before the title — classic arcade "studio logo" beat.
 * ui-kit-1: logo-text.jpg already carries「ALAN FONG PRESENTS」— no extra text.
 */
export class StudioScene extends Phaser.Scene {
  private leaving = false

  constructor() {
    super('studio')
  }

  create() {
    this.leaving = false
    const cx = Math.round(GAME_W / 2)
    const cy = Math.round(GAME_H / 2)
    this.cameras.main.setBackgroundColor('#000000')

    const targetH = Math.round(GAME_H * 0.7)
    let logo: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle
    if (this.textures.exists('ui2-logo-text')) {
      const src = this.textures.get('ui2-logo-text').getSourceImage() as HTMLImageElement
      const aspect = (src?.width || 1024) / (src?.height || 576)
      const h = targetH
      const w = Math.round(h * aspect)
      logo = this.add.image(cx, cy, 'ui2-logo-text').setDisplaySize(w, h).setOrigin(0.5).setAlpha(0)
      // Pixel-ish nearest for jpg still looks cleaner than blurry bilinear on splash.
      this.textures.get('ui2-logo-text').setFilter(Phaser.Textures.FilterMode.NEAREST)
    } else {
      logo = this.add.rectangle(cx, cy, Math.round(GAME_W * 0.7), targetH, 0x111111).setAlpha(0)
    }

    // Glint: white ADD flash over the logo (kept from prior splash).
    const glint = this.add
      .rectangle(cx, cy, (logo as Phaser.GameObjects.Image).displayWidth || 400, targetH, 0xffffff, 0)
      .setOrigin(0.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)

    this.tweens.add({ targets: logo, alpha: 1, duration: 420, ease: 'Sine.out' })
    this.tweens.add({ targets: glint, alpha: 0.55, duration: 140, delay: 760, yoyo: true, ease: 'Sine.out' })
    this.time.delayedCall(2200, () => this.leave())

    this.input.keyboard?.once('keydown', () => this.leave())
    this.input.once('pointerdown', () => this.leave())
  }

  update() {
    if (TouchInput.justPressed('start') || TouchInput.justPressed('jump') || TouchInput.justPressed('attack')) this.leave()
  }

  private leave() {
    if (this.leaving) return
    this.leaving = true
    this.cameras.main.fadeOut(360, 0, 0, 0)
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('logo'))
  }
}
