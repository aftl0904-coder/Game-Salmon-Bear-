/**
 * art-wire-2 / art-scale: Manus S8–10 sheets (res:4) now fill the cell.
 * Old 1.55× bump was for empty-padding drafts — at scale 1 the content height
 * already matches Stage 1–4 (~56–70 logical px after markHd).
 * Display only; Arcade Body size is kept at the original bodyW×bodyH.
 */
import Phaser from 'phaser'
import type { AnimEnemy } from './enemies/Stage2Enemies'

/** Filled Manus sheets ≈ Stage 1–4 height at 1× (was 1.55 for padded drafts). */
export const C2_SHEET_DISPLAY_SCALE = 1

/** Optional bump for slightly shorter s7 sheets (~45–47px content → ~56). */
export const S7_SHEET_DISPLAY_SCALE = 1.18

/**
 * @param bottomPad logical px of empty padding under painted feet (frame bottom → content bottom).
 * Keeps Arcade body size (bodyW×bodyH) while aligning the box to the new filled sheets.
 */
export function applyC2SheetDisplayScale(
  enemy: AnimEnemy,
  bodyW: number,
  bodyH: number,
  scale = C2_SHEET_DISPLAY_SCALE,
  bottomPad = 2,
) {
  const s = scale
  enemy.baseScale = s
  enemy.setScale(s)
  const w = bodyW / s
  const h = bodyH / s
  const body = enemy.body as Phaser.Physics.Arcade.Body
  const fw = enemy.frame.width
  const fh = enemy.frame.height
  body.setSize(w, h)
  body.setOffset((fw - w) / 2, fh - h - bottomPad)
}
