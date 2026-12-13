#!/usr/bin/env node
/**
 * controls-3p-1: regenerate docs/controls.md from data/minigame-controls.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const jsonPath = path.join(root, 'data/minigame-controls.json')
const outPath = path.join(root, 'docs/controls.md')

const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
const games = raw.games

const lines = []
lines.push('# 小遊戲操作總表（controls-3p-1）')
lines.push('')
lines.push('> 本檔由 `scripts/gen-controls-doc.mjs` 由 `data/minigame-controls.json` 生成。唔好手改；改 JSON 再跑：')
lines.push('> `node scripts/gen-controls-doc.mjs`')
lines.push('')
lines.push(raw.note || '')
lines.push('')
lines.push('三平台：📱手機畫面掣／⌨️鍵盤／🎮手掣（Xbox：十字／左棍、A、B、X、Y、Start）。唔涵蓋滑鼠。')
lines.push('')
lines.push('| # | id | 名 | 動作 | 📱手機 | ⌨️鍵盤 | 🎮手掣 | hold | 2P |')
lines.push('|---|----|----|------|--------|--------|--------|------|----|')

games.forEach((g, i) => {
  const acts = g.actions || []
  acts.forEach((a, ai) => {
    const idCell = ai === 0 ? `\`${g.id}\`` : ''
    const nameCell = ai === 0 ? g.name : ''
    const two =
      ai === 0
        ? g.twoPlayer
          ? g.twoPlayer.map((t) => `${t.action}:${t.phone}/${t.keyboard}/${t.gamepad}`).join('<br>')
          : '—'
        : ''
    lines.push(
      `| ${ai === 0 ? i : ''} | ${idCell} | ${nameCell} | ${a.action} | ${a.phone} | ${a.keyboard} | ${a.gamepad} | ${a.hold ? 'Y' : ''} | ${two} |`,
    )
  })
})

lines.push('')
lines.push('## 教學頁規則')
lines.push('')
lines.push('- 資料來源：`data/minigame-controls.json`（`minigameTutorial.ts` 讀取）')
lines.push('- 三欄：📱手機｜⌨️鍵盤｜🎮手掣；目前平台金邊＋排最左')
lines.push('- 平台偵測：touch＋`pointer:coarse`＝手機；`navigator.getGamepads` 有嘢＝手掣；其餘＝鍵盤')
lines.push('- 開始＝A／略過＝B（手掣）；扭蛋停＝A；揀卡＝十字＋A；搶答＝十字揀＋A')
lines.push('')
lines.push('## 生成資訊')
lines.push('')
lines.push(`- games: **${games.length}**`)
lines.push(`- generated: ${new Date().toISOString()}`)
lines.push('')

fs.writeFileSync(outPath, lines.join('\n'))
console.log(`Wrote ${outPath} (${games.length} games)`)
