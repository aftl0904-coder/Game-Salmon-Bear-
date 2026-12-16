/**
 * fix-play-9 E/F recapture — bike success/AFK + umbrella AFK/success.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47931/'
const OUT = 'docs/qa-fix-play-9'
const GW = 640
const GH = 360
fs.mkdirSync(OUT, { recursive: true })
const push = (r) => console.log(JSON.stringify(r))

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: p, type: 'png' })
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function clickGame(page, gx, gy) {
  const c = page.locator('#game-root canvas').first()
  const b = await c.boundingBox()
  if (!b) return
  await c.click({ position: { x: (gx / GW) * b.width, y: (gy / GH) * b.height }, force: true })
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

async function launch(page, id) {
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
  for (let i = 0; i < 24; i++) {
    const pos = await page.evaluate(() => {
      let hit = null
      const walk = (o, d = 0) => {
        if (!o || d > 14 || hit) return
        if (typeof o.text === 'string' && o.text.includes('開始') && o.visible !== false)
          hit = { x: o.x, y: o.y }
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
    const t = await titles(page)
    if (t.some((x) => x.includes('進度') || x.includes('淋濕') || x.includes('距離'))) return
  }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
})
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
  timeout: 180000,
})
for (let i = 0; i < 80; i++) {
  const k = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  if (k.includes('menu')) break
  await page.keyboard.press('Enter')
  await page.waitForTimeout(50)
}
await clickGame(page, GW / 2, GH / 2)

try {
  // Bike success — shot at ≥95% before end banner
  await launch(page, 'transit-bike-climb')
  await page.evaluate(() => {
    window.__QA_BIKE_PEDAL__ = true
    window.__SAKE_TOUCH__?.set?.('attack', true)
  })
  const t0 = Date.now()
  let rock = false
  let successShot = false
  for (let i = 0; i < 400; i++) {
    await page.evaluate(() => {
      window.__QA_BIKE_PEDAL__ = true
    })
    if (i % 7 === 0) await page.keyboard.press('ArrowUp')
    await page.waitForTimeout(250)
    const t = await titles(page)
    const prog = t.find((x) => x.includes('進度'))
    const pct = prog ? Number(/(\d+)/.exec(prog)?.[1] ?? 0) : 0
    if (i % 12 === 0) push({ kind: 'bike-progress', prog, sec: (Date.now() - t0) / 1000 })
    if (!rock && t.some((x) => x.includes('撞石') || x.includes('跳過'))) {
      await shot(page, 'bike-rock')
      rock = true
    }
    if (!successShot && pct >= 95) {
      await shot(page, 'bike-success')
      successShot = true
      push({ kind: 'bike-near-top', pct, sec: (Date.now() - t0) / 1000 })
    }
    if (t.some((x) => x.includes('到斜頂'))) {
      if (!successShot) await shot(page, 'bike-success')
      push({ kind: 'bike-success', sec: (Date.now() - t0) / 1000, prog })
      break
    }
    if (t.some((x) => x.includes('時間到'))) {
      if (!successShot) await shot(page, 'bike-success')
      push({ kind: 'bike-timeout', sec: (Date.now() - t0) / 1000, prog })
      break
    }
    if (Date.now() - t0 > 95000) break
  }
  await page.evaluate(() => {
    window.__QA_BIKE_PEDAL__ = false
  })
  push({ kind: 'bike-success-phase-done' })

  // Bike AFK
  await launch(page, 'transit-bike-climb')
  push({ kind: 'bike-afk-start' })
  const a0 = Date.now()
  while (Date.now() - a0 < 92000) {
    await page.waitForTimeout(400)
    const t = await titles(page)
    // Prefer the top-right timer near 90 countdown — look for lone number 0–90
    const timers = t.filter((x) => /^\d{1,2}$/.test(x.trim())).map((x) => Number(x.trim()))
    const timer = timers.find((n) => n <= 90)
    if (timer != null && timer <= 3) {
      await shot(page, 'bike-afk-fail')
      push({ kind: 'bike-afk', timer, sec: (Date.now() - a0) / 1000 })
      break
    }
    if (t.some((x) => x.includes('時間到') || x.includes('未到頂'))) {
      await shot(page, 'bike-afk-fail')
      push({ kind: 'bike-afk-end', sec: (Date.now() - a0) / 1000 })
      break
    }
  }
  push({ kind: 'bike-afk-phase-done' })

  // Umb AFK
  await launch(page, 'transit-umbrella')
  push({ kind: 'umb-afk-start' })
  const u0 = Date.now()
  while (Date.now() - u0 < 40000) {
    await page.waitForTimeout(400)
    const t = await titles(page)
    const wet = t.find((x) => x.includes('淋濕'))
    if (wet && /淋濕\s*(1[5-9]|20)/.test(wet)) {
      await shot(page, 'umb-afk-fail')
      push({ kind: 'umb-afk', wet, sec: (Date.now() - u0) / 1000 })
    }
    if (t.some((x) => x.includes('淋濕透'))) {
      await shot(page, 'umb-afk-fail')
      push({ kind: 'umb-afk-fail', sec: (Date.now() - u0) / 1000 })
      break
    }
  }
  push({ kind: 'umb-afk-phase-done' })

  // Umb success
  await launch(page, 'transit-umbrella')
  push({ kind: 'umb-success-start' })
  await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('right', true))
  await page.keyboard.down('KeyD')
  const s0 = Date.now()
  while (Date.now() - s0 < 130000) {
    if (Math.random() < 0.15) await page.keyboard.press('Space')
    if (Math.random() < 0.08) {
      await page.evaluate(() => {
        window.__SAKE_TOUCH__?.set?.('right', false)
        window.__SAKE_TOUCH__?.set?.('left', true)
      })
      await page.keyboard.up('KeyD')
      await page.keyboard.down('KeyA')
      await page.waitForTimeout(400)
      await page.keyboard.up('KeyA')
      await page.keyboard.down('KeyD')
      await page.evaluate(() => {
        window.__SAKE_TOUCH__?.set?.('left', false)
        window.__SAKE_TOUCH__?.set?.('right', true)
      })
    }
    await page.waitForTimeout(200)
    const t = await titles(page)
    const dist = t.find((x) => x.includes('距離山腳'))
    const pct = dist ? Number(/(\d+)/.exec(dist)?.[1] ?? 0) : 0
    if (pct >= 90) {
      await shot(page, 'umb-success')
      push({ kind: 'umb-near-end', pct, sec: (Date.now() - s0) / 1000 })
    }
    if (t.some((x) => x.includes('到山腳'))) {
      await shot(page, 'umb-success')
      push({ kind: 'umb-success', sec: (Date.now() - s0) / 1000 })
      break
    }
    if (t.some((x) => x.includes('淋濕透'))) {
      push({ kind: 'umb-wet', sec: (Date.now() - s0) / 1000 })
      await shot(page, 'umb-success')
      break
    }
  }
  await page.keyboard.up('KeyD')
  await page.evaluate(() => window.__SAKE_TOUCH__?.set?.('right', false))
} catch (err) {
  push({ kind: 'error', message: String(err?.stack || err) })
}

await browser.close()
push({ kind: 'done' })
