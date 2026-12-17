/**
 * bike-ride-2d — real Playwright keyboard input (844×390). No simRide acceptance.
 *
 * A: J every 125ms (8Hz), W every 1.5s
 * B: J every 333ms (3Hz), W every 1.5s
 * C: idle
 *
 * Uses keyboard.down/up (press() is too short for Phaser JustDown).
 * Runs at real game time (SCALE=1) so 8Hz stays within ~30fps input limits.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47952/'
const OUT = 'docs/qa-bike-ride-2d'
const ART = '/opt/cursor/artifacts/bike-ride-2d'
const ONLY = (process.env.QA_ONLY || '').toUpperCase() // e.g. A, B, C
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const results = []
const push = (r) => {
  results.push(r)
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
  return p
}

async function tap(page, key) {
  await page.keyboard.down(key)
  await page.waitForTimeout(16)
  await page.keyboard.up(key)
}

async function bootToMenu(page) {
  await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
    timeout: 180000,
  })
  for (let i = 0; i < 100; i++) {
    const k = await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
    )
    if (k.includes('menu')) break
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
}

/** Practice-mode「單車上斜」(to:2), Enter to start. */
async function startRide(page) {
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
    g.registry.set('practiceReturn', true)
    const seen = JSON.parse(localStorage.getItem('sake-kuma-mg-seen-v2') || '{}')
    seen['bike-ride'] = true
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify(seen))
    g.scene.start('bike', { to: 2, practiceReturn: true })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('bike'), null, {
    timeout: 30000,
  })
  await page.waitForTimeout(400)
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(100)
  }
  await page.waitForFunction(
    () => {
      const s = window.__SAKE_GAME__?.scene?.getScene?.('bike')
      return !!(s && s.rideStartedAt && !s.bannerBusy)
    },
    null,
    { timeout: 20000 },
  )
}

async function pageEvalRide(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    if (!s) return { err: 'no-bike' }
    const len = typeof s.courseLength === 'function' ? s.courseLength() : 31050
    const elapsed = s.rideStartedAt ? (s.time.now - s.rideStartedAt) / 1000 : 0
    const rideSec =
      typeof s.__qaRideSec === 'number' ? s.__qaRideSec : Math.round(elapsed * 10) / 10
    const scenes = window.__SAKE_GAME__.scene.getScenes(true).map((x) => x.scene.key)
    return {
      finished: !!s.finished,
      timedOut: !!s.__qaTimedOut,
      elapsedSec: s.finished && !s.__qaTimedOut ? rideSec : Math.round(elapsed * 10) / 10,
      progress: Math.round((s.dist / len) * 1000) / 1000,
      crashes: s.crashes ?? 0,
      dist: Math.round(s.dist),
      onHill: !!s.onHill,
      timeLeft: s.__qaTimeLeft,
      sceneKeys: scenes,
      mash: s.mash,
    }
  })
}

async function runTrial(page, { id, pedalMs, jumpMs, label }) {
  await startRide(page)
  let nextPedal = Date.now()
  let nextJump = Date.now()
  let lastPoll = 0
  const deadline = Date.now() + 158_000
  let snap = await pageEvalRide(page)

  while (Date.now() < deadline) {
    const now = Date.now()
    // Tight key loop — do NOT evaluate every tick (that drops mash rate).
    if (pedalMs > 0 && now >= nextPedal) {
      await tap(page, 'j')
      nextPedal = now + pedalMs
    }
    if (jumpMs > 0 && now >= nextJump) {
      await tap(page, 'w')
      nextJump = now + jumpMs
    }
    if (now - lastPoll >= 1000) {
      lastPoll = now
      snap = await pageEvalRide(page)
      console.log(JSON.stringify({ kind: 'progress', id, ...snap }))
      if (snap.finished || snap.timedOut) break
      if (!snap.sceneKeys?.includes('bike') && snap.elapsedSec > 1) break
    }
    await page.waitForTimeout(4)
  }

  // Snapshot immediately on finish so elapsed isn't inflated by overlay wait.
  snap = await pageEvalRide(page)
  const shotName = `trial-${id}`
  await shot(page, shotName)
  if (snap.timedOut) {
    await page.waitForTimeout(1600)
    const after = await pageEvalRide(page)
    if (after.err !== 'no-bike') snap = { ...snap, ...after, timedOut: true }
  }
  if (snap.err === 'no-bike' || !snap.sceneKeys?.includes('bike')) {
    snap = {
      ...snap,
      finished: false,
      timedOut: true,
      elapsedSec: snap.elapsedSec || 150,
    }
  }

  const finished = !!snap.finished && !snap.timedOut
  const timedOut =
    !!snap.timedOut || (!finished && (snap.elapsedSec >= 149.5 || snap.progress < 1))
  const row = {
    id,
    label,
    pedalHz: pedalMs > 0 ? Math.round((1000 / pedalMs) * 10) / 10 : 0,
    jumpEverySec: jumpMs > 0 ? jumpMs / 1000 : null,
    finished,
    timedOut: finished ? false : timedOut,
    elapsedSec: snap.elapsedSec,
    progress: snap.progress,
    crashes: snap.crashes ?? 0,
    screenshot: `${OUT}/${shotName}.png`,
  }
  push(row)
  return row
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ 'bike-ride': true }))
})

await bootToMenu(page)

const trials = []
if (!ONLY || ONLY === 'A') {
  trials.push(
    await runTrial(page, { id: 'A', label: 'normal-8hz', pedalMs: 125, jumpMs: 1500 }),
  )
}
if (!ONLY || ONLY === 'B') {
  trials.push(
    await runTrial(page, { id: 'B', label: 'slow-3hz', pedalMs: 333, jumpMs: 1500 }),
  )
}
if (!ONLY || ONLY === 'C') {
  trials.push(await runTrial(page, { id: 'C', label: 'idle', pedalMs: 0, jumpMs: 0 }))
}

const A = trials.find((t) => t.id === 'A')
const B = trials.find((t) => t.id === 'B')
const C = trials.find((t) => t.id === 'C')
const checks = {
  A_inBand: A ? A.finished && A.elapsedSec >= 115 && A.elapsedSec <= 125 : null,
  B_inBand: B ? B.finished && B.elapsedSec >= 140 && B.elapsedSec <= 150 : null,
  C_timeout: C ? C.timedOut === true && !C.finished : null,
}
push({ kind: 'checks', ...checks })

const payload = { trials, checks }
fs.writeFileSync(path.join(OUT, 'real-input.json'), JSON.stringify(payload, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'real-input.json'), path.join(ART, 'real-input.json'))
} catch {
  /* */
}

await browser.close()

const fail =
  (A && !checks.A_inBand) || (B && !checks.B_inBand) || (C && !checks.C_timeout)
if (fail) {
  console.error('FAIL', payload)
  process.exit(1)
}
console.log('OK')
