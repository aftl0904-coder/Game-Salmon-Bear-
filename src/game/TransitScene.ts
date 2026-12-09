import Phaser from 'phaser'
import { GAME_W } from './display'
import { playSong, SFX, unlockAudio } from './audio'
import { mountTouchControls } from './TouchControls'
import { mountMinigamePads, padLayoutFor } from './minigamePads'
import { FONT_UI } from './ui/fonts'
import { showTutorial, type RoundResult } from './minigames'
import { gradeResult, showGradeResult } from './minigameFramework'
import { isTouchDevice } from './phone'
import {
  startTransitGame,
  TRANSIT_BY_LEG,
  TRANSIT_META,
  type TransitId,
} from './transitMinigames'
import { isAutoTransit, transitAutoCutscene } from './transitAuto'
import { stageTitle } from './stageNames'
import { MAX_HP } from './engine/constants'

/**
 * Transition minigames between stages (mini-3).
 * Routed from WorldMapScene when next === 'transit'. Skip → bronze.
 */
export class TransitScene extends Phaser.Scene {
  private toStage = 2
  private leaving = false
  private mini: { done: Promise<RoundResult>; destroy: () => void } | null = null
  private transitId: TransitId = 'bike-climb'

  constructor() {
    super('transit')
  }

  init(data?: { from?: number; to?: number }) {
    const from = data?.from ?? 1
    const to = data?.to ?? from + 1
    this.toStage = to
    const id = TRANSIT_BY_LEG[`${from}-${to}`]
    this.transitId = id ?? 'bike-climb'
  }

  preload() {
    const imgs: Array<[string, string]> = [
      ['mg-cone', '/art/minigames/searchlight-cone.png'],
      ['mg-cam', '/art/minigames/camera-frame.png'],
      ['mg-puzzle', '/art/minigames/puzzle-cell.png'],
    ]
    for (const [k, url] of imgs) {
      if (!this.textures.exists(k)) this.load.image(k, url)
    }
    const sheets: Array<[string, string, number, number]> = [
      ['mg-kite', '/art/minigames/kite.png', 28, 32],
      ['mg-bird', '/art/minigames/bird.png', 24, 20],
      ['mg-ferry', '/art/minigames/ferry.png', 24, 20],
      ['mg-wave', '/art/minigames/wave.png', 48, 24],
      ['mg-flash', '/art/minigames/flash.png', 32, 32],
    ]
    for (const [k, url, fw, fh] of sheets) {
      if (!this.textures.exists(k)) this.load.spritesheet(k, url, { frameWidth: fw, frameHeight: fh })
    }
  }

  create() {
    this.leaving = false
    this.mini = null
    try {
      unlockAudio()
      const songKey = `stage${Math.min(10, Math.max(1, this.toStage))}` as 'stage1'
      try {
        playSong(songKey)
      } catch {
        /* song optional */
      }
      this.cameras.main.setBackgroundColor('#0c0814')
      this.cameras.main.fadeIn(350, 12, 8, 20)

      const dest = stageTitle(this.toStage) ?? `第${this.toStage}關`
      // Destination only here — game frame() draws the big transit title (avoids stack with「第 N 段」).
      this.add
        .text(GAME_W / 2, 16, `去${dest}`, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          color: '#c8b090',
        })
        .setOrigin(0.5)

      const kb = this.input.keyboard
      const skip = () => this.leave(null, true)
      kb?.on('keydown-ESC', skip)
      this.events.once('shutdown', () => kb?.off('keydown-ESC', skip))
      void this.run().catch((err) => {
        console.warn('[transit] run failed, skipping to play', err)
        this.failSafePlay()
      })
    } catch (err) {
      console.warn('[transit] create failed, skipping to play', err)
      this.failSafePlay()
    }
  }

  /** If the minigame cannot start on phone, never leave the player stranded. */
  private failSafePlay() {
    if (this.leaving) return
    this.leaving = true
    this.mini?.destroy()
    this.mini = null
    this.registry.set('stageNo', this.toStage)
    try {
      this.scene.start('play')
    } catch {
      /* last resort */
    }
  }

  private async run() {
    const meta = TRANSIT_META[this.transitId]

    // transit-trim: 4 legs are auto cutscenes (no play / no tutorial pages).
    // 8→9 coffee-tray → 電視搶答 playable (tutorial + pads below).
    if (isAutoTransit(this.transitId)) {
      try {
        this.mini = transitAutoCutscene(this, this.transitId)
      } catch (err) {
        console.warn('[transit] auto cutscene failed', err)
        return this.failSafePlay()
      }
      const r = await this.mini.done
      if (this.leaving || !this.scene.isActive()) return
      // Medal unlocks via gold grade in leave() — 「睇完過場自動獲得」.
      this.leave(r, false)
      return
    }

    // fix-play-2：每格至少兩頁教學（玩法＋分段提示）。
    const choice = await showTutorial(this, `transit-${this.transitId}`, [
      { title: meta.name, lines: [meta.hint], tip: meta.tip },
      {
        title: '三段挑戰',
        lines: ['一共三段，愈後面愈難。', '金級解鎖紀念章。'],
        tip: isTouchDevice() ? '手機用螢幕掣／半邊畫面。' : '鍵盤：方向＋攻擊。',
      },
    ])
    if (this.leaving || !this.scene.isActive()) return
    if (choice === 'skip') return this.leave(null, true)

    // Pads after tutorial — keeps 「跳過」tappable on phone (fix-play-1 transit7).
    // fix-play-2：專用小遊戲畫面掣（左右／上下／確定），唔可以只靠鍵盤字。
    mountTouchControls(this)
    mountMinigamePads(this, padLayoutFor(`transit-${this.transitId}`))

    try {
      this.mini = startTransitGame(this, this.transitId)
    } catch (err) {
      console.warn('[transit] startTransitGame failed', err)
      return this.failSafePlay()
    }
    const r = await this.mini.done
    if (this.leaving || !this.scene.isActive()) return
    this.leave(r, false)
  }

  private leave(r: RoundResult | null, skipped: boolean) {
    if (this.leaving) return
    this.leaving = true
    this.mini?.destroy()
    this.mini = null

    this.registry.set('stageNo', this.toStage)

    const meta = TRANSIT_META[this.transitId]
    const graded = r
      ? gradeResult(r.good, r.total, meta.kind, false, this.transitId)
      : gradeResult(0, 12, meta.kind, true, this.transitId)

    const bumpCarryHp = () => {
      // Gold heal +1, never above base max (+ gear buffer applied later in play).
      const cap = MAX_HP + 4
      const hp = (this.registry.get('carryHp') as Partial<Record<'boy' | 'girl', number>> | undefined) ?? {}
      const next = { ...hp }
      for (const k of ['boy', 'girl'] as const) {
        if (typeof next[k] === 'number') next[k] = Math.min(cap, (next[k] as number) + 1)
      }
      this.registry.set('carryHp', next)
    }

    const goPlay = () => {
      this.cameras.main.fadeOut(450, 0, 0, 0)
      this.time.delayedCall(500, () => this.scene.start('play'))
    }

    if (!skipped) SFX.win()
    void showGradeResult(this, { ...graded, skipped }, {
      title: meta.name,
      onGoldHeal: bumpCarryHp,
    }).then(goPlay)
  }
}
