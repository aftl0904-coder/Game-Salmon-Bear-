#!/usr/bin/env node
/**
 * controls-3p-1: every action must have phone / keyboard / gamepad;
 * every showTutorial(id) in src must exist in data/minigame-controls.json.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const jsonPath = path.join(root, 'data/minigame-controls.json')
const srcDir = path.join(root, 'src')

function fail(msg) {
  console.error(`FAIL minigame-controls: ${msg}`)
  process.exitCode = 1
}

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) walk(p, out)
    else if (/\.(ts|tsx|js|mjs)$/.test(ent.name)) out.push(p)
  }
  return out
}

const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
const games = raw.games
if (!Array.isArray(games) || !games.length) fail('games[] empty')

const byId = new Map()
for (const g of games) {
  if (!g?.id || typeof g.id !== 'string') {
    fail(`entry missing id: ${JSON.stringify(g)}`)
    continue
  }
  if (byId.has(g.id)) fail(`duplicate id ${g.id}`)
  byId.set(g.id, g)
  if (!Array.isArray(g.actions) || !g.actions.length) fail(`${g.id}: actions empty`)
  const checkActs = (acts, label) => {
    if (acts == null) return
    if (!Array.isArray(acts)) {
      fail(`${g.id}: ${label} not array`)
      return
    }
    for (const a of acts) {
      for (const col of ['action', 'phone', 'keyboard', 'gamepad']) {
        if (!a?.[col] || String(a[col]).trim() === '') {
          fail(`${g.id}: ${label} missing ${col} (${JSON.stringify(a)})`)
        }
      }
    }
  }
  checkActs(g.actions, 'actions')
  checkActs(g.twoPlayer, 'twoPlayer')
}

/** Collect literal showTutorial(this|scene, 'id'|`…`) ids from source. */
const showIds = new Set()
const reCall =
  /showTutorial\s*\(\s*[^,]+,\s*(?:'([^']+)'|"([^"]+)"|`([^`$]*)`)/g
const reTplStall = /showTutorial\s*\(\s*[^,]+,\s*`stall-\$\{[^}]+\}`/g
const reTplTransit = /showTutorial\s*\(\s*[^,]+,\s*`transit-\$\{[^}]+\}`/g
const reTplBike = /showTutorial\s*\(\s*[^,]+,\s*id\s*,/

for (const file of walk(srcDir)) {
  const text = fs.readFileSync(file, 'utf8')
  let m
  while ((m = reCall.exec(text))) {
    const id = m[1] || m[2] || m[3]
    if (id) showIds.add(id)
  }
  if (reTplStall.test(text)) {
    // Expand known stall games from stalls.json + legacy timing
    const stalls = JSON.parse(fs.readFileSync(path.join(root, 'data/stalls.json'), 'utf8'))
    for (const st of Object.values(stalls.stalls || {})) {
      if (st.game) showIds.add(`stall-${st.game}`)
    }
    showIds.add('stall-timing') // still branched in GameScene
  }
  reTplStall.lastIndex = 0
  if (reTplTransit.test(text)) {
    // TransitScene: transit-${transitId}
    const transitIds = [
      'bike-climb',
      'umbrella',
      'kite',
      'ferry',
      'memory-pics',
      'stealth',
      'coffee-tray',
      'photo',
    ]
    for (const t of transitIds) showIds.add(`transit-${t}`)
  }
  reTplTransit.lastIndex = 0
  if (reTplBike.test(text) && file.includes('BikeScene')) {
    showIds.add('bike-cage-chase')
    showIds.add('bike-ride')
  }
}

for (const id of showIds) {
  if (!byId.has(id)) fail(`showTutorial id "${id}" missing from minigame-controls.json`)
}

for (const id of byId.keys()) {
  // JSON may include extras (ok) — warn only if clearly orphaned later
  void id
}

if (process.exitCode) {
  console.error(`minigame-controls: FAILED (${showIds.size} showTutorial ids, ${byId.size} json ids)`)
  process.exit(1)
}
console.log(
  `PASS minigame-controls: ${byId.size} games, ${showIds.size} showTutorial ids covered`,
)
