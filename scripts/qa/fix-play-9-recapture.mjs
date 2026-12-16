/**
 * fix-play-9 — recapture failing evidence: mall cam, flag stats, bike success, AFK end cards.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47931/'
const OUT = 'docs/qa-fix-play-9'
const ART = '/opt/cursor/artifacts/fix-play-9'
const GW = 640
const GH = 360
const MIN_SX = 160
const MAX_SX = GW - 260
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: p, type: 'png', timeout: 8000 })
  try {
    fs.copyFileSync(p, path.join(ART, `${name}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function clickGame(page, gx, gy) {
  const canvas = page.locator('#game-root canvas').first()
  const box = await canvas.boundingBox()
  if (!box) return
  await canvas.click({
    position: { x: (gx / GW) * box.width, y: (gy / GH) * box.height },
    force: true,
  })
}

async function titles(page) {
  return page.evaluate(() => {
    const texts = []
    const walk = (o, d = 0) => {
      if (!o || d > 14) return
      if (typeof o.text === 'string' && o.visible !== false && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__?.scene?.getScenes?.(true) || []) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return texts
  })
}

async function boot(page) {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  })
  await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
    timeout: 180000,
  })
  for (let i = 0; i < 100; i++) {
    const keys = await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
    )
    if (keys.includes('menu')) break
    await page.keyboard.press('Enter')
    await page.waitForTimeout(60)
  }
  await clickGame(page, GW / 2, GH / 2)
}

async function launchPractice(page, id) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) {
      try {
        if (s.scene.key !== 'boot') g.scene.stop(s.scene.key)
      } catch {
        /* */
      }
    }
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.scene.start('practice')
  })
  await page.waitForFunction(
    () => (window.__SAKE_GAME__?.scene?.getScene?.('practice')?.entries?.length ?? 0) > 0,
    null,
    { timeout: 20000 },
  )
  await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = sc.entries.findIndex((e) => e.id === want)
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
  }, id)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  for (let i = 0; i < 16; i++) {
    const pos = await page.evaluate(() => {
      let hit = null
      const walk = (o, d = 0) => {
        if (!o || d > 14 || hit) return
        if (typeof o.text === 'string' && o.text.includes('開始') && o.visible !== false) hit = { x: o.x, y: o.y }
        if (o.list) for (const c of o.list) walk(c, d + 1)
      }
      for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
        if (s?.children?.list) for (const c of s.children.list) walk(c)
      }
      return hit
    })
    if (pos) await clickGame(page, pos.x, pos.y)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await page.waitForTimeout(200)
    const playing = await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
    const t = await titles(page)
    if (playing && !t.some((x) => x.includes('▶ 開始'))) break
  }
  return page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
const consoleLines = []
page.on('console', (msg) => {
  const t = msg.text()
  if (t.includes('[flag-stats]')) consoleLines.push(t)
})
await boot(page)

// ── Flag stats ──
{
  await launchPractice(page, 'stall-flag')
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(150)
  }
  for (let r = 0; r < 130; r++) {
    await page.keyboard.press('KeyW')
    await page.waitForTimeout(50)
    await page.keyboard.press('KeyS')
    await page.waitForTimeout(50)
    await page.keyboard.press('KeyI')
    await page.waitForTimeout(50)
    await page.keyboard.press('KeyK')
    await page.waitForTimeout(350)
    const t = await titles(page)
    if (t.some((x) => x.includes('得分') || x.includes('全程') || x.includes('下次') || x.includes('贏'))) break
  }
  await page.waitForTimeout(800)
  const line = consoleLines.filter((l) => l.includes('[flag-stats]')).at(-1)
  const m = line && /movePct=([0-9.]+)/.exec(line)
  const pct = m ? Number(m[1]) : null
  push({ kind: 'flag-stats', line, pct, pass: pct != null && pct >= 75 && pct <= 85 })
  await shot(page, 'flag-stats-console')
}

// ── Bike success (TouchInput pedal) ──
{
  await launchPractice(page, 'transit-bike-climb')
  // Wait until bike HUD is live (not leftover flag UI).
  for (let i = 0; i < 40; i++) {
    const t = await titles(page)
    if (t.some((x) => x.includes('進度') && x.includes('%'))) break
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await clickGame(page, GW / 2, GH - 50)
    await page.waitForTimeout(200)
  }
  await page.evaluate(() => {
    window.__QA_BIKE_PEDAL__ = true
    window.__SAKE_TOUCH__?.set?.('attack', true)
  })
  await page.keyboard.down('KeyZ')
  const t0 = Date.now()
  let rock = false
  for (let i = 0; i < 400; i++) {
    await page.evaluate(() => {
      window.__QA_BIKE_PEDAL__ = true
      window.__SAKE_TOUCH__?.set?.('attack', true)
    })
    if (i % 7 === 0) {
      await page.keyboard.press('ArrowUp')
    }
    await page.waitForTimeout(250)
    const t = await titles(page)
    const prog = t.find((x) => x.includes('進度'))
    if (i % 16 === 0) push({ kind: 'bike-progress', prog, sec: (Date.now() - t0) / 1000 })
    if (!rock && t.some((x) => x.includes('撞石') || x.includes('跳過'))) {
      await shot(page, 'bike-rock')
      rock = true
    }
    if (t.some((x) => x.includes('到斜頂'))) {
      push({ kind: 'bike-success', sec: (Date.now() - t0) / 1000, prog })
      await shot(page, 'bike-success')
      break
    }
    if (t.some((x) => x.includes('時間到'))) {
      // Capture fail card while still visible
      await shot(page, 'bike-success')
      push({ kind: 'bike-timeout', sec: (Date.now() - t0) / 1000, prog })
      break
    }
    if (Date.now() - t0 > 95000) break
  }
  await page.evaluate(() => {
    window.__QA_BIKE_PEDAL__ = false
    window.__SAKE_TOUCH__?.set?.('attack', false)
  })
  await page.keyboard.up('KeyZ')
}

// ── Bike AFK end card ──
{
  await launchPractice(page, 'transit-bike-climb')
  await clickGame(page, GW / 2, GH / 2)
  const t0 = Date.now()
  while (Date.now() - t0 < 92000) {
    await page.waitForTimeout(500)
    const left = await page.evaluate(() => {
      const texts = []
      const walk = (o, d = 0) => {
        if (!o || d > 12) return
        if (typeof o.text === 'string') texts.push(o.text)
        if (o.list) for (const c of o.list) walk(c, d + 1)
      }
      for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
        if (s?.children?.list) for (const c of s.children.list) walk(c)
      }
      return texts.find((x) => /^\d+$/.test(x.trim()))
    })
    if (left === '1' || left === '0') {
      await shot(page, 'bike-afk-fail')
      push({ kind: 'bike-afk-pre-end', left, sec: (Date.now() - t0) / 1000 })
      break
    }
  }
  await page.waitForTimeout(1500)
  const t = await titles(page)
  if (t.some((x) => x.includes('時間到') || x.includes('未到頂'))) await shot(page, 'bike-afk-fail')
  push({ kind: 'bike-afk-done', titles: t.slice(0, 8) })
}

// ── Umbrella AFK ──
{
  await launchPractice(page, 'transit-umbrella')
  await clickGame(page, GW / 2, GH / 2)
  const t0 = Date.now()
  while (Date.now() - t0 < 40000) {
    await page.waitForTimeout(400)
    const t = await titles(page)
    const wet = t.find((x) => x.includes('淋濕'))
    if (wet && /淋濕\s*1[5-9]/.test(wet)) {
      await shot(page, 'umb-afk-fail')
      push({ kind: 'umb-afk-near', wet, sec: (Date.now() - t0) / 1000 })
    }
    if (t.some((x) => x.includes('淋濕透') || /淋濕\s*20/.test(x))) {
      await shot(page, 'umb-afk-fail')
      push({ kind: 'umb-afk-fail', sec: (Date.now() - t0) / 1000 })
      break
    }
  }
}

// ── Umbrella success ──
{
  await launchPractice(page, 'transit-umbrella')
  await clickGame(page, GW / 2, GH / 2)
  await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('right', true))
  await page.keyboard.down('KeyD')
  const t0 = Date.now()
  while (Date.now() - t0 < 130000) {
    if (Math.random() < 0.12) await page.keyboard.press('Space')
    await page.waitForTimeout(200)
    const t = await titles(page)
    if (t.some((x) => x.includes('到山腳'))) {
      await shot(page, 'umb-success')
      push({ kind: 'umb-success', sec: (Date.now() - t0) / 1000 })
      break
    }
    if (t.some((x) => x.includes('淋濕透'))) {
      push({ kind: 'umb-wet-fail', sec: (Date.now() - t0) / 1000 })
      break
    }
  }
  await page.keyboard.up('KeyD')
  await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('right', false))
}

fs.writeFileSync(path.join(OUT, 'recapture-results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log('recapture done')
