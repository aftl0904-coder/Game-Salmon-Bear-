/**
 * fix-play-9 D/E/F — flag / bike / umbrella true-flow practice shots (844×390).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47931/'
const OUT = 'docs/qa-fix-play-9'
const ART = '/opt/cursor/artifacts/fix-play-9'
const GW = 640
const GH = 360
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

function collectTexts(sc) {
  const texts = []
  const walk = (o, d = 0) => {
    if (!o || d > 14) return
    if (typeof o.text === 'string' && o.text.trim()) texts.push(o.text)
    if (o.list) for (const c of o.list) walk(c, d + 1)
  }
  if (sc?.children?.list) for (const c of sc.children.list) walk(c)
  return texts
}

async function titleOf(page) {
  return page.evaluate(() => {
    const texts = []
    const walk = (o, d = 0) => {
      if (!o || d > 14) return
      if (typeof o.text === 'string' && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__?.scene?.getScenes?.(true) || []) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return texts.slice(0, 50)
  })
}

async function toMenu(page) {
  for (let i = 0; i < 100; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (s?.includes('menu') && !s?.includes('practice')) return
    await page.keyboard.press('Escape')
    await page.waitForTimeout(80)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(60)
  }
}

async function openPractice(page) {
  for (let i = 0; i < 40; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (s?.includes('practice')) return true
    if (s?.includes('menu')) {
      await clickGame(page, GW / 2, GH / 2)
      await page.keyboard.press('KeyP')
    } else await page.keyboard.press('Escape')
    await page.waitForTimeout(350)
  }
  return false
}

async function quitMini(page) {
  for (let a = 0; a < 8; a++) {
    const playing = await page.evaluate(
      () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
    )
    if (!playing) return
    await page.keyboard.press('Escape')
    await page.waitForTimeout(280)
    const btnH = 52
    const gap = btnH + 10
    const y0 = GH / 2 - gap * 1.5
    await clickGame(page, GW / 2, y0 + gap * 3)
    await page.waitForTimeout(400)
  }
}

async function clickTutorialStart(page) {
  const pos = await page.evaluate(() => {
    let hit = null
    const walk = (o, d = 0) => {
      if (!o || d > 14 || hit) return
      if (typeof o.text === 'string' && o.text.includes('開始') && o.visible !== false) {
        hit = { x: o.x, y: o.y }
      }
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__?.scene?.getScenes?.(true) || []) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return hit
  })
  if (pos) await clickGame(page, pos.x, pos.y)
  else {
    await clickGame(page, GW / 2 - 80, GH - 56)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
  }
}

async function launch(page, id) {
  await quitMini(page)
  // Hard reset to practice list
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    if (!g) return
    for (const s of g.scene.getScenes(true)) {
      try {
        if (s.scene.key !== 'boot') g.scene.stop(s.scene.key)
      } catch {
        /* */
      }
    }
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.scene.start('practice')
  })
  await page.waitForFunction(
    () => (window.__SAKE_GAME__?.scene?.getScene?.('practice')?.entries?.length ?? 0) > 0,
    null,
    { timeout: 20000 },
  )
  await page.waitForTimeout(300)
  const info = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, sample: sc.entries.slice(0, 12).map((e) => e.id) }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    try {
      sc.refreshList?.()
    } catch {
      /* */
    }
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  push({ kind: 'launch', id, ...info })
  if (!info.ok) return false
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  for (let i = 0; i < 16; i++) {
    await clickTutorialStart(page)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await page.waitForTimeout(250)
    const playing = await page.evaluate(
      () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
    )
    const titles = await titleOf(page)
    if (playing && !titles.some((t) => t.includes('▶ 開始'))) break
  }
  const playing = await page.evaluate(
    () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
  )
  push({
    kind: 'launch-state',
    id,
    playing,
    titles: (await titleOf(page)).slice(0, 12),
  })
  return playing
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
const consoleLines = []
page.on('console', (msg) => {
  const t = msg.text()
  if (t.includes('[flag-stats]') || t.includes('flag')) consoleLines.push(t)
})
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  // Still walk tutorial→開始 via clicks; seen flag only short-circuits party card.
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({}))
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
  await page.waitForTimeout(70)
}
await clickGame(page, GW / 2, GH / 2)

// ── D flag ──
{
  const ok = await launch(page, 'stall-flag')
  push({ kind: 'flag-playing', ok })
  // Skip howto if still there
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await page.waitForTimeout(200)
  }
  await page.waitForTimeout(800)
  await shot(page, 'flag-cmd')
  // Raise red
  await page.keyboard.press('KeyW')
  await page.waitForTimeout(400)
  await shot(page, 'flag-raise-red')
  // Lower blue (I raise, K lower)
  await page.keyboard.press('KeyK')
  await page.waitForTimeout(400)
  await shot(page, 'flag-lower-blue')
  // Play through ~40 rounds (window ~2s + gap); listen for mid-run stats every 10.
  for (let r = 0; r < 120; r++) {
    await page.keyboard.press('KeyW')
    await page.waitForTimeout(60)
    await page.keyboard.press('KeyS')
    await page.waitForTimeout(60)
    await page.keyboard.press('KeyI')
    await page.waitForTimeout(60)
    await page.keyboard.press('KeyK')
    await page.waitForTimeout(400)
    const flagStatMid = consoleLines.filter((l) => l.includes('[flag-stats]')).at(-1)
    if (flagStatMid && r % 15 === 0) push({ kind: 'flag-stats-mid', line: flagStatMid })
    const titles = await titleOf(page)
    if (titles.some((t) => t.includes('得分') || t.includes('全程') || t.includes('下次') || t.includes('贏')))
      break
  }
  await page.waitForTimeout(2000)
  const flagStat = consoleLines.filter((l) => l.includes('[flag-stats]')).at(-1)
  push({ kind: 'flag-stats', line: flagStat || null, consoleLines: consoleLines.filter((l) => l.includes('[flag-stats]')).slice(-5) })
  await shot(page, 'flag-stats-console')
  if (flagStat) {
    const m = /movePct=([0-9.]+)/.exec(flagStat)
    const pct = m ? Number(m[1]) : null
    push({ kind: 'flag-movePct', pct, pass: pct != null && pct >= 75 && pct <= 85 })
  }
}

// ── E bike success ──
{
  const ok = await launch(page, 'transit-bike-climb')
  push({ kind: 'bike-playing', ok })
  if (!ok) {
    push({ kind: 'bike-success-skip', reason: 'not-playing' })
  } else {
    await clickGame(page, GW / 2, GH / 2)
    await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('attack', true))
    await page.keyboard.down('KeyZ')
    await page.keyboard.down('Space')
    const t0 = Date.now()
    let rockShot = false
    for (let i = 0; i < 400; i++) {
      if (i % 8 === 0) {
        await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('attack', false))
        await page.keyboard.up('KeyZ')
        await page.keyboard.up('Space')
        await page.keyboard.press('ArrowUp')
        await page.evaluate(() => {
          window.__SAKE_TOUCH__?.set?.('jump', true)
          window.__SAKE_TOUCH__?.pulse?.('jump')
        })
        await page.waitForTimeout(80)
        await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('jump', false))
        await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('attack', true))
        await page.keyboard.down('KeyZ')
        await page.keyboard.down('Space')
      }
      await page.waitForTimeout(250)
      const titles = await titleOf(page)
      const prog = await page.evaluate(() => {
        const texts = []
        const walk = (o, d = 0) => {
          if (!o || d > 12) return
          if (typeof o.text === 'string') texts.push(o.text)
          if (o.list) for (const c of o.list) walk(c, d + 1)
        }
        for (const s of window.__SAKE_GAME__?.scene?.getScenes?.(true) || []) {
          if (s?.children?.list) for (const c of s.children.list) walk(c)
        }
        const m = texts.find((t) => /進度\s*\d+/.test(t))
        return m || null
      })
      if (i % 20 === 0) push({ kind: 'bike-progress', prog, sec: (Date.now() - t0) / 1000 })
      if (!rockShot && titles.some((t) => t.includes('撞石') || t.includes('跳過'))) {
        await shot(page, 'bike-rock')
        rockShot = true
      }
      if (titles.some((t) => t.includes('到斜頂'))) {
        const sec = (Date.now() - t0) / 1000
        push({ kind: 'bike-success', sec, titles: titles.slice(0, 8), prog })
        await shot(page, 'bike-success')
        break
      }
      if (titles.some((t) => t.includes('時間到') || t.includes('未到頂'))) {
        push({ kind: 'bike-fail-timeout', sec: (Date.now() - t0) / 1000, prog })
        await shot(page, 'bike-success')
        break
      }
      if (Date.now() - t0 > 95000) {
        push({ kind: 'bike-timeout-watch', titles: titles.slice(0, 8), prog })
        await shot(page, 'bike-success')
        break
      }
    }
    await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('attack', false))
    await page.keyboard.up('KeyZ')
    await page.keyboard.up('Space')
    if (!rockShot) await shot(page, 'bike-rock')
  }
}

// ── E bike AFK fail ──
{
  const ok = await launch(page, 'transit-bike-climb')
  push({ kind: 'bike-afk-playing', ok })
  if (ok) {
    const t0 = Date.now()
    while (Date.now() - t0 < 95000) {
      await page.waitForTimeout(1000)
      const titles = await titleOf(page)
      if (titles.some((t) => t.includes('時間到') || t.includes('未到頂'))) {
        push({ kind: 'bike-afk-fail', sec: (Date.now() - t0) / 1000 })
        await shot(page, 'bike-afk-fail')
        break
      }
    }
  }
}

// ── E bike hit rock (no jump) ──
{
  const ok = await launch(page, 'transit-bike-climb')
  push({ kind: 'bike-nojump-playing', ok })
  if (ok) {
    await clickGame(page, GW / 2, GH / 2)
    await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('attack', true))
    await page.keyboard.down('KeyZ')
    let hit = false
    for (let i = 0; i < 80; i++) {
      await page.waitForTimeout(250)
      const titles = await titleOf(page)
      if (titles.some((t) => t.includes('撞石'))) {
        await shot(page, 'bike-hit-rock')
        hit = true
        push({ kind: 'bike-hit-rock' })
        break
      }
    }
    await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('attack', false))
    await page.keyboard.up('KeyZ')
    if (!hit) await shot(page, 'bike-hit-rock')
  }
}

// ── F umbrella success ──
{
  const ok = await launch(page, 'transit-umbrella')
  push({ kind: 'umb-playing', ok })
  if (ok) {
    await clickGame(page, GW / 2, GH / 2)
    const t0 = Date.now()
    const flags = { cloud: false, wind: false, stun: false, puddle: false }
    await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('right', true))
    await page.keyboard.down('KeyD')
    for (let i = 0; i < 500; i++) {
      if (i % 10 === 0) {
        await page.keyboard.press('Space')
        await page.evaluate(() => {
          window.__SAKE_TOUCH__?.pulse?.('jump')
          window.__SAKE_TOUCH__?.set?.('jump', true)
        })
        await page.waitForTimeout(60)
        await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('jump', false))
      }
      if (i % 25 === 12) {
        await page.evaluate(() => {
          window.__SAKE_TOUCH__?.set?.('right', false)
          window.__SAKE_TOUCH__?.set?.('left', true)
        })
        await page.keyboard.up('KeyD')
        await page.keyboard.down('KeyA')
        await page.waitForTimeout(300)
        await page.keyboard.up('KeyA')
        await page.keyboard.down('KeyD')
        await page.evaluate(() => {
          window.__SAKE_TOUCH__?.set?.('left', false)
          window.__SAKE_TOUCH__?.set?.('right', true)
        })
      }
      await page.waitForTimeout(200)
      const titles = await titleOf(page)
      if (!flags.cloud && titles.some((t) => t.includes('黑雲'))) {
        await shot(page, 'umb-cloud')
        flags.cloud = true
      }
      if (!flags.wind && titles.some((t) => t.includes('側風'))) {
        await shot(page, 'umb-wind')
        flags.wind = true
      }
      if (!flags.stun && titles.some((t) => t.includes('暈') || t.includes('樹枝'))) {
        await shot(page, 'umb-branch-stun')
        flags.stun = true
      }
      if (!flags.puddle && titles.some((t) => t.includes('水氹'))) {
        await shot(page, 'umb-puddle')
        flags.puddle = true
      }
      if (titles.some((t) => t.includes('到山腳'))) {
        push({ kind: 'umb-end', sec: (Date.now() - t0) / 1000, titles: titles.slice(0, 8) })
        await shot(page, 'umb-success')
        break
      }
      if (titles.some((t) => t.includes('淋濕透'))) {
        push({ kind: 'umb-wet-fail-during-run', sec: (Date.now() - t0) / 1000 })
        await shot(page, 'umb-success')
        break
      }
      if (Date.now() - t0 > 130000) break
    }
    await page.keyboard.up('KeyD')
    await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('right', false))
    for (const [k, v] of Object.entries(flags)) {
      if (!v)
        await shot(
          page,
          k === 'stun' ? 'umb-branch-stun' : k === 'puddle' ? 'umb-puddle' : `umb-${k}`,
        )
    }
  }
}

// ── F umbrella AFK wet fail ──
{
  const ok = await launch(page, 'transit-umbrella')
  push({ kind: 'umb-afk-playing', ok })
  if (ok) {
    await clickGame(page, GW / 2, GH / 2)
    const t0 = Date.now()
    while (Date.now() - t0 < 45000) {
      await page.waitForTimeout(500)
      const titles = await titleOf(page)
      if (titles.some((t) => /淋濕\s*20/.test(t) || t.includes('淋濕透'))) {
        push({ kind: 'umb-afk-fail', sec: (Date.now() - t0) / 1000 })
        await shot(page, 'umb-afk-fail')
        break
      }
    }
  }
}

fs.writeFileSync(path.join(OUT, 'minis-results.json'), JSON.stringify(log, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'minis-results.json'), path.join(ART, 'minis-results.json'))
} catch {
  /* */
}
await browser.close()
console.log('minis done', log.filter((x) => x.kind === 'shot').length, 'shots')
