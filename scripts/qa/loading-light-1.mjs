/**
 * loading-light-1 QA:
 * - freeze loading at 20% / 60% / 95% (and legacy 30/80)
 * - desktop 1280×720 + phone 844×390
 * - before (?nolit=1) vs after comparison
 * - assert centre luminance delta ≤10%
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-loading-light-1'
const ART = '/opt/cursor/artifacts/loading-light-1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function waitLoading(page) {
  await page.waitForFunction(
    () => {
      const h = window.__SAKE_LOADING_HEADS__
      const L = window.__SAKE_LOADING__
      const lay = window.__SAKE_LOADING_LAYOUT__
      return Array.isArray(h) && h.length >= 14 && L && typeof L.snapProgress === 'function' && lay
    },
    null,
    { timeout: 180000 },
  )
}

async function freezeAt(page, pct) {
  await page.evaluate((p) => {
    const L = window.__SAKE_LOADING__
    if (window.__SAKE_LOADING_HOLD__) {
      clearInterval(window.__SAKE_LOADING_HOLD__)
      window.__SAKE_LOADING_HOLD__ = null
    }
    L.snapProgress(p)
    // Re-snap below 100% so loader can't overwrite; at 100% only once (reveal anim).
    if (p < 1) {
      const hold = setInterval(() => {
        try {
          L.snapProgress(p)
        } catch {
          clearInterval(hold)
        }
      }, 50)
      window.__SAKE_LOADING_HOLD__ = hold
    }
  }, pct)
  if (pct >= 1) {
    await page.waitForFunction(
      () => window.__SAKE_LOADING__?.honey?.fullRevealed === true || !window.__SAKE_LOADING__?.honey?.hasPot,
      null,
      { timeout: 5000 },
    )
    await page.waitForTimeout(200)
  } else {
    await page.waitForTimeout(400)
  }
  const shown = await page.evaluate(() => window.__SAKE_LOADING__?.pct)
  if (shown !== Math.round(pct * 100)) {
    console.log(JSON.stringify({ kind: 'freeze-warn', want: Math.round(pct * 100), shown }))
  }
}

async function captureSuite(label, viewport, query = '') {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  })
  const ctx = await browser.newContext({ viewport })
  await ctx.addInitScript(() => {
    sessionStorage.clear()
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => push({ kind: 'pageerror', label, text: e.message }))
  const qs = new URLSearchParams(query.replace(/^\?/, ''))
  qs.set('holdLoading', '1')
  qs.set('nocache', String(Date.now()))
  const url = `${BASE}?${qs.toString()}`
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitLoading(page)

  const probe = await page.evaluate(() => {
    const lay = window.__SAKE_LOADING_LAYOUT__ ?? {}
    const L = window.__SAKE_LOADING__ ?? {}
    return {
      phase: L.phase,
      headCount: L.headCount,
      honey: L.honey ?? null,
      litDelta: lay.litDelta ?? [],
    }
  })
  push({ kind: 'probe', label, probe })

  const over = (probe.litDelta || []).filter((d) => d.pct != null && d.pct > 0.1)
  push({
    kind: 'luminance',
    label,
    result: over.length === 0 ? 'PASS' : 'FAIL',
    over,
    sample: (probe.litDelta || []).slice(0, 3),
  })

  for (const pct of [0.2, 0.6, 0.95, 1.0]) {
    await freezeAt(page, pct)
    const tag = `${label}-p${Math.round(pct * 100)}`
    await shot(page, tag)
    const honey = await page.evaluate(() => window.__SAKE_LOADING__?.honey ?? null)
    push({
      kind: 'pot-state',
      label: tag,
      fullRevealed: honey?.fullRevealed ?? null,
      expectFull: pct >= 1,
    })
  }

  // Extra hold frames for bee motion strip (after mode only).
  if (!query.includes('nolit')) {
    await freezeAt(page, 0.6)
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(400)
      await shot(page, `${label}-bee-${String(i).padStart(2, '0')}`)
    }
  }

  await browser.close()
  return over.length === 0
}

let ok = true
ok = (await captureSuite('desktop', { width: 1280, height: 720 })) && ok
ok = (await captureSuite('phone', { width: 844, height: 390 })) && ok
ok = (await captureSuite('desktop-before', { width: 1280, height: 720 }, 'nolit=1')) && ok
ok = (await captureSuite('phone-before', { width: 844, height: 390 }, 'nolit=1')) && ok

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'report.json'), path.join(ART, 'report.json'))
console.log(ok ? 'PASS loading-light-1' : 'FAIL loading-light-1')
process.exit(ok ? 0 : 1)
