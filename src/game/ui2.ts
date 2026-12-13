/**
 * ui-kit-1 helpers — NineSlice panels, menu buttons, crop-based HUD fills.
 * Texture keys are `ui2-*` (loaded in BootScene). Corner insets use 48px of source art.
 */
import Phaser from 'phaser'
import { FONT_UI } from './ui/fonts'
import { DEPTH } from './engine/depth'

/** Source-pixel corner kept when NineSlicing ui2 panels (original art size). */
export const UI2_PANEL_CORNER = 48
/** Menu button art aspect ~824×191 — display height for menu rows. */
export const UI2_BTN_H = 28
export const UI2_BTN_W = 160
/** Pressed-state flash duration (ms). */
export const UI2_BTN_PRESS_MS = 120

export function ui2Ready(scene: Phaser.Scene, key: string) {
  return scene.textures.exists(key)
}

/** NineSlice panel; falls back to stretched image / rectangle. */
export function addUi2Panel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  dark: boolean,
  depth = DEPTH.UI + 20,
): Phaser.GameObjects.GameObject {
  const key = dark ? 'ui2-panel-dark' : 'ui2-panel-light'
  if (ui2Ready(scene, key) && typeof (scene.add as unknown as { nineslice?: unknown }).nineslice === 'function') {
    const c = UI2_PANEL_CORNER
    const ns = scene.add
      .nineslice(x, y, key, undefined, w, h, c, c, c, c)
      .setOrigin(0.5)
      .setDepth(depth)
    ns.setScrollFactor?.(0)
    return ns
  }
  if (ui2Ready(scene, key)) {
    return scene.add.image(x, y, key).setDisplaySize(w, h).setOrigin(0.5).setDepth(depth).setScrollFactor(0)
  }
  return scene.add
    .rectangle(x, y, w, h, dark ? 0x1c120c : 0xf4e8d0, 0.94)
    .setStrokeStyle(2, 0xc8902a)
    .setDepth(depth)
    .setScrollFactor(0)
}

export type Ui2MenuBtn = {
  root: Phaser.GameObjects.Container
  bg: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle
  label: Phaser.GameObjects.Text
  setSelected: (on: boolean) => void
  flashPressed: () => void
}

/** Menu row button using btn-normal / selected / pressed. */
export function addUi2MenuButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  opts?: { w?: number; h?: number; depth?: number; fontSize?: string },
): Ui2MenuBtn {
  const w = opts?.w ?? UI2_BTN_W
  const h = opts?.h ?? UI2_BTN_H
  const depth = opts?.depth ?? DEPTH.UI + 30
  const root = scene.add.container(x, y).setDepth(depth).setScrollFactor(0)
  let bg: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle
  if (ui2Ready(scene, 'ui2-btn-normal')) {
    bg = scene.add.image(0, 0, 'ui2-btn-normal').setDisplaySize(w, h).setOrigin(0.5)
  } else {
    bg = scene.add.rectangle(0, 0, w, h, 0x2a1a10, 0.92).setStrokeStyle(1, 0xc8902a)
  }
  const label = scene.add
    .text(0, 0, text, {
      fontFamily: FONT_UI,
      fontSize: opts?.fontSize ?? '12px',
      color: '#fff4d0',
      stroke: '#1a0e06',
      strokeThickness: 3,
    })
    .setOrigin(0.5)
  root.add([bg, label])

  let selected = false
  const setSelected = (on: boolean) => {
    selected = on
    if (bg instanceof Phaser.GameObjects.Image) {
      const key = on && ui2Ready(scene, 'ui2-btn-selected') ? 'ui2-btn-selected' : 'ui2-btn-normal'
      if (ui2Ready(scene, key)) bg.setTexture(key)
      bg.setAlpha(on ? 1 : 0.72)
    } else {
      bg.setStrokeStyle(on ? 2 : 1, on ? 0xffe08a : 0xc8902a)
    }
    label.setColor(on ? '#ffe08a' : '#d0c0a0')
  }
  const flashPressed = () => {
    if (!(bg instanceof Phaser.GameObjects.Image) || !ui2Ready(scene, 'ui2-btn-pressed')) return
    bg.setTexture('ui2-btn-pressed')
    scene.time.delayedCall(UI2_BTN_PRESS_MS, () => {
      if (!bg.scene) return
      setSelected(selected)
    })
  }
  return { root, bg, label, setSelected, flashPressed }
}

/** 2-frame menu cursor to the left of a selected row. */
export function addUi2MenuCursor(scene: Phaser.Scene, depth = DEPTH.UI + 40) {
  if (!ui2Ready(scene, 'ui2-menu-cursor')) {
    const t = scene.add
      .text(0, 0, '▶', { fontFamily: FONT_UI, fontSize: '12px', color: '#ffd76a' })
      .setOrigin(0.5)
      .setDepth(depth)
      .setScrollFactor(0)
    return {
      spr: t as unknown as Phaser.GameObjects.Image,
      place: (x: number, y: number) => {
        t.setPosition(x, y)
      },
    }
  }
  const spr = scene.add
    .sprite(0, 0, 'ui2-menu-cursor', 0)
    .setDisplaySize(28, 20)
    .setOrigin(0.5)
    .setDepth(depth)
    .setScrollFactor(0)
  if (!scene.anims.exists('ui2-menu-cursor-blink')) {
    scene.anims.create({
      key: 'ui2-menu-cursor-blink',
      frames: scene.anims.generateFrameNumbers('ui2-menu-cursor', { start: 0, end: 1 }),
      frameRate: 2.5,
      repeat: -1,
    })
  }
  spr.play('ui2-menu-cursor-blink')
  return {
    spr,
    place: (x: number, y: number) => {
      spr.setPosition(x, y)
    },
  }
}

/** Crop fill from left → right by percent (no scaleX). */
export function setCropFill(img: Phaser.GameObjects.Image, pct: number, fullW: number, fullH: number) {
  const p = Phaser.Math.Clamp(pct, 0, 1)
  const w = Math.max(0, Math.round(fullW * p))
  img.setCrop(0, 0, w, fullH)
  // Keep left-aligned visual: origin 0,0 at frame top-left of slot.
  img.setDisplaySize(fullW, fullH)
}

export function addCropFillBar(
  scene: Phaser.Scene,
  x: number,
  y: number,
  frameKey: string,
  fillKey: string,
  frameW: number,
  frameH: number,
  /** Inset of transparent slot inside frame (approx). */
  inset: { l: number; t: number; r: number; b: number },
  depth = DEPTH.UI + 42,
) {
  const frame = ui2Ready(scene, frameKey)
    ? scene.add.image(x, y, frameKey).setDisplaySize(frameW, frameH).setOrigin(0, 0).setScrollFactor(0).setDepth(depth)
    : scene.add.rectangle(x, y, frameW, frameH, 0x2a1a10).setOrigin(0, 0).setScrollFactor(0).setDepth(depth)
  const slotW = Math.max(4, frameW - inset.l - inset.r)
  const slotH = Math.max(2, frameH - inset.t - inset.b)
  const fill = ui2Ready(scene, fillKey)
    ? scene.add
        .image(x + inset.l, y + inset.t, fillKey)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(depth + 1)
    : scene.add.rectangle(x + inset.l, y + inset.t, slotW, slotH, 0xe8384a).setOrigin(0, 0).setScrollFactor(0).setDepth(depth + 1)
  if (fill instanceof Phaser.GameObjects.Image) {
    fill.setDisplaySize(slotW, slotH)
    setCropFill(fill, 1, slotW, slotH)
  }
  return {
    frame,
    fill,
    slotW,
    slotH,
    setPct: (pct: number) => {
      if (fill instanceof Phaser.GameObjects.Image) setCropFill(fill, pct, slotW, slotH)
      else (fill as Phaser.GameObjects.Rectangle).width = slotW * Phaser.Math.Clamp(pct, 0, 1)
    },
  }
}
