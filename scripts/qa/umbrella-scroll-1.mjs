/**
 * umbrella-scroll-1 — real keyboard QA (844×390).
 * A: hold → + jump puddles + brace wind + pause for branches
 * B: idle → wet-out fail ≤35s
 * C: hold → only → wet-out fail 60–90s
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47961/'
const OUT = 'docs/qa-umbrella-scroll-1'
const ART = '/opt/cursor/artifacts/umbrella-scroll-1'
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

async function startUmbrella(page) {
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
    g.registry.set('soloCast', 'girl')
    const seen = JSON.parse(localStorage.getItem('sake-kuma-mg-seen-v2') || '{}')
    seen['transit-umbrella'] = true
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify(seen))
    g.scene.start('practice')
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('practice'), null, {
    timeout: 30000,
  })
  await page.waitForTimeout(400)
  // Select 撐傘送熊下山 in list and Enter
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = s.entries?.findIndex((e) => e.id === 'transit-umbrella')
    if (idx >= 0) s.cursor = idx
  })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  // Tutorial: Enter to start
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(120)
  }
  await page.waitForFunction(
    () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.__qaUmbrella ||
      !!window.__SAKE_GAME__?.scene?.getScenes?.(true)?.some?.((s) => s.__qaUmbrella),
    null,
    { timeout: 20000 },
  ).catch(() => {})
  // Hook lives on practice scene (mini runs there)
  await page.waitForFunction(
    () => {
      const s = window.__SAKE_GAME__.scene.getScene('practice')
      return !!(s && (s.__qaUmbrella || s.__qaMini))
    },
    null,
    { timeout: 20000 },
  )
  // Ensure qa object: mini attaches to scene
  await page.waitForTimeout(200)
  const ok = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('practice')
    return !!s.__qaUmbrella
  })
  if (!ok) throw new Error('__qaUmbrella missing after start')
}

function qa(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('practice')
    const q = s?.__qaUmbrella
    if (!q) return { err: 'no-qa' }
    return { ...q }
  })
}

async function holdKey(page, key, down) {
  if (down) await page.keyboard.down(key)
  else await page.keyboard.up(key)
}

async function tapJump(page) {
  await page.keyboard.down(' ')
  await page.waitForTimeout(40)
  await page.keyboard.up(' ')
}

async function runA(page) {
  await startUmbrella(page)
  await shot(page, '01-start')
  let holdingRight = false
  let braceKey = null
  let stoppedForBranch = false
  let stopUntil = 0
  let parallaxShots = 0
  let gotCloud = false
  let gotWind = false
  let gotStun = false
  let gotJump = false
  const t0 = Date.now()
  const deadline = Date.now() + 130_000

  await holdKey(page, 'ArrowRight', true)
  holdingRight = true

  while (Date.now() < deadline) {
    const s = await qa(page)
    if (s.err || s.finished) {
      push({ kind: 'A-end', ...s })
      break
    }
    // Parallax strip: 10 shots every 0.5s near start
    if (parallaxShots < 10 && Date.now() - t0 > 800 + parallaxShots * 500) {
      await shot(page, `parallax-${String(parallaxShots).padStart(2, '0')}`)
      parallaxShots++
    }
    if (!gotCloud && s.cloudCount > 0) {
      gotCloud = true
      await shot(page, '02-cloud-rain')
    }
    if (!gotWind && s.windPhase === 'blow') {
      gotWind = true
      await shot(page, '03-wind-tilt')
    }
    if (!gotStun && s.stunned) {
      gotStun = true
      await shot(page, '04-branch-stun')
    }

    const now = Date.now()
    // Branch: stop 1s when warn ahead
    if (s.branchWarnAhead && !stoppedForBranch) {
      stoppedForBranch = true
      stopUntil = now + 1000
      if (holdingRight) {
        await holdKey(page, 'ArrowRight', false)
        holdingRight = false
      }
    }
    if (stoppedForBranch && now >= stopUntil) {
      stoppedForBranch = false
      if (!holdingRight && !(s.windPhase === 'blow' && braceKey)) {
        await holdKey(page, 'ArrowRight', true)
        holdingRight = true
      }
    }

    // Wind: brace into wind for blow duration
    if (s.windPhase === 'warn' || s.windPhase === 'blow') {
      const need = s.windDir > 0 ? 'ArrowLeft' : 'ArrowRight'
      if (braceKey !== need) {
        if (braceKey) await holdKey(page, braceKey, false)
        if (holdingRight) {
          await holdKey(page, 'ArrowRight', false)
          holdingRight = false
        }
        await holdKey(page, need, true)
        braceKey = need
      }
    } else if (braceKey) {
      await holdKey(page, braceKey, false)
      braceKey = null
      if (!holdingRight && !stoppedForBranch) {
        await holdKey(page, 'ArrowRight', true)
        holdingRight = true
      }
    }

    // Jump ~0.28–0.38s out at 175px/s (≈50–65px).
    if (s.puddleAhead != null && s.puddleAhead > 48 && s.puddleAhead < 70 && s.jumpLift < 4) {
      await page.keyboard.down('ArrowUp')
      await page.waitForTimeout(35)
      await page.keyboard.up('ArrowUp')
      if (!gotJump) {
        gotJump = true
        await page.waitForTimeout(120)
        await shot(page, '05-puddle-jump')
      }
    }
    await page.waitForTimeout(20)
  }

  await holdKey(page, 'ArrowRight', false)
  if (braceKey) await holdKey(page, braceKey, false)
  const end = await qa(page)
  await shot(page, end.win ? '06-finish' : '06-fail')
  const row = {
    id: 'A',
    label: 'normal-play',
    finished: !!end.win,
    timedOut: !!end.timedOut,
    wetFail: !!end.wetFail,
    elapsedSec: Math.round((end.elapsed || 0) * 10) / 10,
    wet: end.wet ?? null,
    progress: end.progress ?? null,
  }
  push(row)
  return row
}

async function runB(page) {
  await startUmbrella(page)
  const deadline = Date.now() + 40_000
  while (Date.now() < deadline) {
    const s = await qa(page)
    if (s.finished) break
    await page.waitForTimeout(100)
  }
  const end = await qa(page)
  await shot(page, 'trial-B')
  const row = {
    id: 'B',
    label: 'idle',
    finished: !!end.win,
    timedOut: !!end.timedOut,
    wetFail: !!end.wetFail,
    elapsedSec: Math.round((end.elapsed || 0) * 10) / 10,
    wet: end.wet ?? null,
    progress: end.progress ?? null,
  }
  push(row)
  return row
}

async function runC(page) {
  await startUmbrella(page)
  await holdKey(page, 'ArrowRight', true)
  const deadline = Date.now() + 100_000
  while (Date.now() < deadline) {
    const s = await qa(page)
    if (s.finished) break
    await page.waitForTimeout(80)
  }
  await holdKey(page, 'ArrowRight', false)
  const end = await qa(page)
  await shot(page, 'trial-C')
  const row = {
    id: 'C',
    label: 'hold-right-only',
    finished: !!end.win,
    timedOut: !!end.timedOut,
    wetFail: !!end.wetFail,
    elapsedSec: Math.round((end.elapsed || 0) * 10) / 10,
    wet: end.wet ?? null,
    progress: end.progress ?? null,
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
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ 'transit-umbrella': true }))
})

await bootToMenu(page)
const A = await runA(page)
const B = await runB(page)
const C = await runC(page)

const checks = {
  A_ok: A.finished && A.elapsedSec >= 95 && A.elapsedSec <= 115 && A.wet != null && A.wet <= 12,
  B_ok: B.wetFail && B.elapsedSec <= 35,
  C_ok: C.wetFail && C.elapsedSec >= 60 && C.elapsedSec <= 90,
}
push({ kind: 'checks', ...checks })

const payload = { trials: [A, B, C], checks, log }
fs.writeFileSync(path.join(OUT, 'real-input.json'), JSON.stringify(payload, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'real-input.json'), path.join(ART, 'real-input.json'))
} catch {
  /* */
}

await browser.close()
if (!checks.A_ok || !checks.B_ok || !checks.C_ok) {
  console.error('FAIL', { A, B, C, checks })
  process.exit(1)
}
console.log('OK')
