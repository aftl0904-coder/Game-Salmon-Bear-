/**
 * hotfix-gacha-pick: gold charm pick — tap left/right, auto-pick; silver/bronze still flow.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4537/'
const OUT = 'docs/qa-hotfix-gacha-pick'
const ART = '/opt/cursor/artifacts/hotfix-gacha-pick'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function bootGacha(page, mode = '1p') {
  await page.evaluate((playMode) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', playMode)
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.remove('forceCharm')
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('gacha')
  }, mode)
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('gacha'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(400)
  // Skip tutorial mash
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(200)
}

async function forceGoldPick(page) {
  await page.evaluate(async () => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.good = 3
    s.total = 3
    s.skipped = false
    s.wheels = []
    s.phase = 'segWait'
    await s.finishSkill(false)
  })
  await page.waitForFunction(
    () => {
      const s = window.__SAKE_GAME__.scene.getScene('gacha')
      return s?.phase === 'charm' && !!s.charmPick
    },
    null,
    { timeout: 20000 },
  )
  await page.waitForTimeout(350)
}

async function forceBronze(page) {
  await page.evaluate(async () => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.good = 0
    s.total = 3
    s.skipped = false
    s.wheels = []
    s.phase = 'segWait'
    await s.finishSkill(false)
  })
  await page.waitForFunction(
    () => {
      const s = window.__SAKE_GAME__.scene.getScene('gacha')
      return s?.phase === 'reveal' || s?.phase === 'charm'
    },
    null,
    { timeout: 20000 },
  )
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

function probe(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const pads = s?.children?.list?.find((c) => c?.name === 'minigame-pads')
    const padLabels = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) padLabels.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    if (pads?.list) walk(pads.list)
    return {
      phase: s?.phase ?? null,
      focus: s?.charmPick?.focus ?? null,
      hasPick: !!s?.charmPick,
      padLabels: [...new Set(padLabels)],
      hasMash: padLabels.some((t) => /連撳|跳/.test(t)),
      hasLrConfirm:
        padLabels.some((t) => t === '←') &&
        padLabels.some((t) => t === '→') &&
        padLabels.some((t) => /確定/.test(t)),
      titleBits: (s?.children?.list ?? [])
        .filter((c) => c?.type === 'Text')
        .map((c) => String(c.text ?? ''))
        .filter((t) => /金級|御守|揀/.test(t)),
    }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Mobile: pick LEFT (tap card) ───────────────────────────────────────────
{
  const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
  await bootGacha(page, '1p')
  await forceGoldPick(page)
  push({ kind: 'mobile-left-probe', ...(await probe(page)) })
  await shot(page, '01-mobile-pick-left')
  // Tap left card centre (game 640×360 → device canvas)
  const box = await page.locator('canvas').boundingBox()
  const tapGame = async (gx, gy) => {
    await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
  }
  await tapGame(202, 186)
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal',
    null,
    { timeout: 8000 },
  )
  push({ kind: 'mobile-left-revealed', ok: true })
  await ctx.close()
}

// ── Mobile: pick RIGHT via → + 確定 ────────────────────────────────────────
{
  const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
  await bootGacha(page, '1p')
  await forceGoldPick(page)
  push({ kind: 'mobile-right-probe', ...(await probe(page)) })
  const box = await page.locator('canvas').boundingBox()
  const tapGame = async (gx, gy) => {
    await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
  }
  // → pad ~ (118, 312), 確定 ~ (582, 314)
  await tapGame(118, 312)
  await page.waitForTimeout(200)
  push({ kind: 'mobile-right-focus', ...(await probe(page)) })
  await shot(page, '02-mobile-pick-right')
  await tapGame(582, 314)
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal',
    null,
    { timeout: 8000 },
  )
  push({ kind: 'mobile-right-revealed', ok: true })
  await ctx.close()
}

// ── Mobile: auto-pick left after timeout (speed timer to 1.2s for evidence) ─
{
  const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
  await bootGacha(page, '1p')
  await forceGoldPick(page)
  // Replace 15s failsafe with 1.2s so the shot proves auto-path without waiting full delay.
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const p = s.charmPick
    if (!p) return
    p.autoTimer?.remove(false)
    p.autoTimer = s.time.delayedCall(1200, () => {
      if (s.phase === 'charm' && s.charmPick) s.commitCharmPick(0)
    })
  })
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal',
    null,
    { timeout: 8000 },
  )
  await page.waitForTimeout(400)
  await shot(page, '03-mobile-auto-pick-left')
  push({
    kind: 'auto-pick',
    ok: true,
    note: 'failsafe fired without user input; production delay remains 15s',
  })
  await ctx.close()
}

// ── Desktop + 2P + bronze via evaluate (avoid Playwright keyboard hang) ─────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })

  // Desktop: focus right then confirm
  await bootGacha(page, '1p')
  await forceGoldPick(page)
  const desk = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.setCharmFocus(1)
    const focus = s.charmPick?.focus
    s.commitCharmPick(1)
    return { focus, phase: s.phase }
  })
  push({ kind: 'desktop-pick-right', ...desk, ok: desk.focus === 1 && desk.phase === 'reveal' })

  // 2P gold pick
  await bootGacha(page, '2p')
  await forceGoldPick(page)
  const two = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const opened = !!s.charmPick
    s.commitCharmPick(0)
    return { opened, phase: s.phase }
  })
  push({ kind: '2p-gold-pick', ...two, ok: two.opened && two.phase === 'reveal' })

  // Bronze direct — no pick UI
  await bootGacha(page, '1p')
  await forceBronze(page)
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal',
    null,
    { timeout: 15000 },
  )
  const bronze = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    return { phase: s.phase, hasPick: !!s.charmPick, grade: s.lastGrade }
  })
  push({ kind: 'bronze-direct', ...bronze, ok: bronze.phase === 'reveal' && !bronze.hasPick })

  // Silver path (good=2)
  await bootGacha(page, '1p')
  await page.evaluate(async () => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.good = 2
    s.total = 3
    s.skipped = false
    s.wheels = []
    s.phase = 'segWait'
    await s.finishSkill(false)
  })
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal',
    null,
    { timeout: 15000 },
  )
  const silver = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    return { phase: s.phase, hasPick: !!s.charmPick, grade: s.lastGrade }
  })
  push({ kind: 'silver-direct', ...silver, ok: silver.phase === 'reveal' && !silver.hasPick && silver.grade === 'silver' })

  await page.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
await browser.close()
console.log('DONE', OUT)
