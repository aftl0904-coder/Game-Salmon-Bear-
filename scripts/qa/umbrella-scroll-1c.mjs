/**
 * umbrella-scroll-1c — real keyboard QA (844×390).
 * A dodge 95–115s wet≤12; B idle fail ≤35s; C hold → fail 60–90s;
 * D hold → + jump 1.5s, three runs, ≥2 clears with wet 14–19.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47971/'
const OUT = 'docs/qa-umbrella-scroll-1c'
const ART = '/opt/cursor/artifacts/umbrella-scroll-1c'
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
  return p
}

async function stampBoxes(page, name) {
  const q = await qa(page)
  const p = await shot(page, name)
  if (q.err) return q
  try {
    const sharp = (await import('sharp')).default
    const meta = await sharp(p).metadata()
    const sx = (meta.width || 640) / 640
    const sy = (meta.height || 360) / 360
    const gb = q.girlBox || { x: 0, y: 0, w: 0, h: 0 }
    const ub = q.umbCanopyBox || { x: 0, y: 0, w: 0, h: 0 }
    const svg = Buffer.from(
      `<svg width="${meta.width}" height="${meta.height}">` +
        `<rect x="${gb.x * sx}" y="${gb.y * sy}" width="${gb.w * sx}" height="${gb.h * sy}" fill="none" stroke="#ffe14a" stroke-width="2"/>` +
        `<rect x="${ub.x * sx}" y="${ub.y * sy}" width="${ub.w * sx}" height="${ub.h * sy}" fill="none" stroke="#40d0ff" stroke-width="2"/>` +
        `<circle cx="${q.handX * sx}" cy="${q.handY * sy}" r="4" fill="#ff2244"/>` +
        `<circle cx="${q.umbHandleX * sx}" cy="${q.umbHandleY * sy}" r="2.5" fill="#2288ff"/>` +
        `</svg>`,
    )
    const out = await sharp(p).composite([{ input: svg, top: 0, left: 0 }]).png().toBuffer()
    fs.writeFileSync(p, out)
    try {
      fs.copyFileSync(p, path.join(ART, `${name}.png`))
    } catch {
      /* */
    }
  } catch (e) {
    push({ kind: 'stamp-err', err: String(e) })
  }
  return q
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
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = s.entries?.findIndex((e) => e.id === 'transit-umbrella')
    if (idx >= 0) s.cursor = idx
  })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(120)
  }
  await page.waitForFunction(() => !!window.__SAKE_GAME__.scene.getScene('practice')?.__qaUmbrella, null, {
    timeout: 20000,
  })
  await page.waitForTimeout(200)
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

async function newPage(browser) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ 'transit-umbrella': true }))
  })
  await bootToMenu(page)
  return page
}

async function runA(page) {
  await startUmbrella(page)
  const layout = await stampBoxes(page, '01-start')
  let holdingRight = false
  let braceKey = null
  let stoppedForBranch = false
  let stopUntil = 0
  let gotWind = false
  let gotJump = false
  const deadline = Date.now() + 130_000
  await holdKey(page, 'ArrowRight', true)
  holdingRight = true
  while (Date.now() < deadline) {
    const s = await qa(page)
    if (s.err || s.finished) break
    if (!gotWind && s.windPhase === 'blow') {
      gotWind = true
      await stampBoxes(page, '03-wind')
    }
    const now = Date.now()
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
    if (s.puddleAhead != null && s.puddleAhead > 18 && s.puddleAhead < 42 && s.jumpLift < 1) {
      if (!gotJump) {
        gotJump = true
        // Soles and puddle top share the dirt line; jump follows this frame.
        await shot(page, '02-puddle-jump')
      }
      await page.keyboard.down('ArrowUp')
      await page.waitForTimeout(35)
      await page.keyboard.up('ArrowUp')
    } else if (s.puddleAhead != null && s.puddleAhead > 48 && s.puddleAhead < 70 && s.jumpLift < 4) {
      await page.keyboard.down('ArrowUp')
      await page.waitForTimeout(35)
      await page.keyboard.up('ArrowUp')
    }
    await page.waitForTimeout(20)
  }
  await holdKey(page, 'ArrowRight', false)
  if (braceKey) await holdKey(page, braceKey, false)
  const end = await qa(page)
  await shot(page, end.win ? '04-finish' : '04-fail')
  const row = {
    id: 'A',
    finished: !!end.win,
    timedOut: !!end.timedOut,
    wetFail: !!end.wetFail,
    elapsedSec: Math.round((end.elapsed || 0) * 10) / 10,
    wet: end.wet ?? null,
    progress: end.progress ?? null,
    layout: {
      feetY: layout.feetY,
      girlSoleY: layout.girlSoleY,
      girlVisW: layout.girlVisW,
      girlVisH: layout.girlVisH,
      umbCanopyW: layout.umbCanopyW,
      canopyRatio: layout.girlVisW ? layout.umbCanopyW / layout.girlVisW : null,
      canopyAboveHead: layout.canopyAboveHead,
      girlBox: layout.girlBox,
      umbCanopyBox: layout.umbCanopyBox,
      handX: layout.handX,
      handY: layout.handY,
      puddleY: layout.puddleY,
    },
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
  const row = {
    id: 'B',
    finished: !!end.win,
    wetFail: !!end.wetFail,
    elapsedSec: Math.round((end.elapsed || 0) * 10) / 10,
    wet: end.wet ?? null,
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
  const row = {
    id: 'C',
    finished: !!end.win,
    wetFail: !!end.wetFail,
    elapsedSec: Math.round((end.elapsed || 0) * 10) / 10,
    wet: end.wet ?? null,
    progress: end.progress ?? null,
  }
  push(row)
  return row
}

async function runD(page, n) {
  await startUmbrella(page)
  await holdKey(page, 'ArrowRight', true)
  let lastJump = Date.now()
  const deadline = Date.now() + 125_000
  while (Date.now() < deadline) {
    const s = await qa(page)
    if (s.err || s.finished) break
    const now = Date.now()
    if (now - lastJump >= 1500 && !s.stunned) {
      await page.keyboard.down('ArrowUp')
      await page.waitForTimeout(35)
      await page.keyboard.up('ArrowUp')
      lastJump = now
    }
    await page.waitForTimeout(40)
  }
  await holdKey(page, 'ArrowRight', false)
  const end = await qa(page)
  const row = {
    id: `D${n}`,
    finished: !!end.win,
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

const pageA = await newPage(browser)
const A = await runA(pageA)
await pageA.close()

const pageB = await newPage(browser)
const B = await runB(pageB)
await pageB.close()

const pageC = await newPage(browser)
const C = await runC(pageC)
await pageC.close()

const Ds = []
for (let i = 1; i <= 3; i++) {
  const p = await newPage(browser)
  Ds.push(await runD(p, i))
  await p.close()
}

const dClears = Ds.filter((d) => d.finished && d.wet != null && d.wet >= 14 && d.wet <= 19).length
const checks = {
  A_ok: A.finished && A.elapsedSec >= 95 && A.elapsedSec <= 115 && A.wet != null && A.wet <= 12,
  B_ok: B.wetFail && B.elapsedSec <= 35,
  C_ok: C.wetFail && C.elapsedSec >= 60 && C.elapsedSec <= 90,
  D_ok: dClears >= 2,
  dClears,
}
push({ kind: 'checks', ...checks })

const payload = { trials: [A, B, C, ...Ds], checks, log }
fs.writeFileSync(path.join(OUT, 'real-input.json'), JSON.stringify(payload, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'real-input.json'), path.join(ART, 'real-input.json'))
} catch {
  /* */
}
await browser.close()
if (!checks.A_ok || !checks.B_ok || !checks.C_ok || !checks.D_ok) {
  console.error('FAIL', checks)
  process.exit(1)
}
console.log('OK')
