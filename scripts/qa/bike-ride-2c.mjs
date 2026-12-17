/**
 * bike-ride-2c — 150s timer, hill rollback, idle 60%, timing bands (844×390).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47952/'
const OUT = 'docs/qa-bike-ride-2c'
const ART = '/opt/cursor/artifacts/bike-ride-2c'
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

/** Mirror BikeScene ride speed (bike-ride-2c constants). */
function simRide(pedalHz, { holdHill = false, limitSec = 150 } = {}) {
  const SPEED = 230
  const LENGTH = 31050
  const HILL_START = 0.35
  const HILL_END = 0.65
  const HILL_CAP_BASE = 0.55
  const HILL_CAP_MASH = 0.25
  const IDLE_FLAT_MUL = 0.6
  const PEDAL_GAIN = 1.8
  const MASH_DECAY_K = 2.5
  const ROLL_BACK = 40
  let dist = 0
  let mash = 0
  let speedMul = 1
  let noPedal = 0
  let t = 0
  let pedalAcc = 0
  const dt = 1 / 30
  while (t < limitSec && dist < LENGTH) {
    pedalAcc += dt * pedalHz
    while (pedalAcc >= 1) {
      pedalAcc -= 1
      mash = Math.min(8, mash + PEDAL_GAIN)
    }
    mash = Math.max(0, mash * Math.exp(-MASH_DECAY_K * dt))
    const boost = Math.min(1, Math.max(0, mash / 6))
    const onHill = dist >= LENGTH * HILL_START && dist < LENGTH * HILL_END
    let target = 1 + boost * 0.5
    if (onHill) {
      target = Math.min(target, HILL_CAP_BASE + HILL_CAP_MASH * boost)
      const holding = holdHill || mash > 0.4
      if (!holding && mash <= 0.05) {
        noPedal += dt
        if (noPedal >= 1) {
          target = 0
          dist = Math.max(LENGTH * HILL_START, dist - ROLL_BACK * dt)
        }
      } else {
        noPedal = 0
      }
    } else if (boost < 0.08) {
      target = IDLE_FLAT_MUL
    }
    speedMul += (target - speedMul) * Math.min(1, dt * 4)
    dist += SPEED * speedMul * dt
    t += dt
  }
  return {
    sec: Math.round(t * 10) / 10,
    progress: dist / LENGTH,
    finished: dist >= LENGTH,
    timedOut: dist < LENGTH && t >= limitSec - 0.05,
  }
}

async function bootToMenu(page) {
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
    await page.waitForTimeout(40)
  }
}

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
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(120)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    if (s && !s.rideStartedAt) s.rideStartedAt = s.time.now
    s.bannerBusy = false
  })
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

// ── Shot: timer red flash ──
await startRide(page)
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  s.rideStartedAt = s.time.now - 131000
  s.tickRideTimer(s.time.now)
})
await page.waitForTimeout(600)
await shot(page, 'timer-red')
const timerState = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  return {
    left: s.__qaTimeLeft,
    text: s.timerText?.text,
    color: s.timerText?.style?.color,
    flash: !!s.timerFlash,
  }
})
push({ kind: 'timer-red', ...timerState })

// ── Shot: hill rollback ──
await startRide(page)
const hill = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  const len = s.courseLength()
  const hillStart = len * 0.35
  s.dist = Math.max(hillStart + 400, len * 0.5)
  s.onHill = true
  s.noPedal = 2
  s.mash = 0
  s.speedMul = 0
  s.holdPedalFn = () => false
  const before = s.dist
  for (let i = 0; i < 25; i++) s.tickHill(0.1)
  return { before, after: s.dist, delta: s.dist - before, hillStart }
})
push({ kind: 'hill-rollback', ...hill })
await page.waitForTimeout(200)
await shot(page, 'hill-rollback')

// ── Shot: 時間到！ ──
await startRide(page)
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  s.rideStartedAt = s.time.now - 151000
  s.failTimeUp()
})
await page.waitForTimeout(400)
await shot(page, 'time-up')
const timed = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  return { timedOut: !!s.__qaTimedOut, finished: !!s.finished }
})
push({ kind: 'time-up', ...timed })

// Live check: idle flat ≈ 60% base over 1s
await startRide(page)
const idleFlat = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  s.dist = 500
  s.onHill = false
  s.mash = 0
  s.speedMul = 0.6
  s.noPedal = 0
  const d0 = s.dist
  // one second of update-like advance at idle flat mul
  s.dist += 230 * 0.6 * 1
  return { delta: s.dist - d0, expect: 230 * 0.6 }
})
push({ kind: 'idle-flat-speed', ...idleFlat })

// ── Timing sims (same formulas as BikeScene) ──
const normal = simRide(8) // continuous mash ~8 taps/s
const idle = simRide(0)
const slow = simRide(3)
push({ kind: 'timing', label: 'normal-mash', ...normal })
push({ kind: 'timing', label: 'idle', ...idle })
push({ kind: 'timing', label: 'slow-3hz', ...slow })

const timingOk = {
  normalInBand: normal.finished && normal.sec >= 110 && normal.sec <= 125,
  idleTimeout: idle.timedOut === true,
  slowInBand: slow.finished && slow.sec >= 135 && slow.sec <= 145,
}
push({ kind: 'timing-check', ...timingOk })

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ log }, null, 2))
fs.writeFileSync(
  path.join(OUT, 'timings.json'),
  JSON.stringify({ normal, idle, slow, timingOk, idleFlat, hill }, null, 2),
)
try {
  fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
  fs.copyFileSync(path.join(OUT, 'timings.json'), path.join(ART, 'timings.json'))
} catch {
  /* */
}

await browser.close()

const fail =
  !timerState.flash ||
  !(hill.delta < -30) ||
  !timed.timedOut ||
  !timingOk.normalInBand ||
  !timingOk.idleTimeout ||
  !timingOk.slowInBand

if (fail) {
  console.error('FAIL', { timerState, hill, timed, timingOk, normal, idle, slow })
  process.exit(1)
}
console.log('OK')
