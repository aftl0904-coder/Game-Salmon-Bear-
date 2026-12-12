/**
 * loading-layout-1: desktop 1280×720 + mobile 844×390 loading screenshots.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47651/'
const OUT = 'docs/qa-loading-layout-1'
const ART = '/opt/cursor/artifacts/loading-layout-1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function capture(label, opts) {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  })
  const ctx = await browser.newContext(opts)
  // Force cold boot so we land on BootScene loading chrome.
  await ctx.addInitScript(() => {
    sessionStorage.clear()
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => push({ kind: 'pageerror', label, text: e.message }))
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
  // Wait until heads are baked (friend badges + cast).
  await page.waitForFunction(
    () => {
      const h = window.__SAKE_LOADING_HEADS__
      const L = window.__SAKE_LOADING__
      return Array.isArray(h) && h.length >= 14 && L && (L.phase === 'rest' || L.phase === 'boot' || L.headCount >= 10)
    },
    null,
    { timeout: 120000 },
  )
  await page.waitForTimeout(500)
  const probe = await page.evaluate(() => {
    const heads = window.__SAKE_LOADING_HEADS__ ?? []
    const L = window.__SAKE_LOADING__ ?? {}
    return {
      phase: L.phase,
      headCount: L.headCount,
      stamp: L.stamp,
      friends: heads.filter((h) => h.crop === 'friend-hd').map((h) => ({ id: h.id, size: h.size, file: h.file })),
      cast: heads.filter((h) => ['lunbo', 'kibobo', 'pupu'].includes(h.id)).map((h) => ({ id: h.id, size: h.size })),
      noLoadingHeads: heads.every((h) => !String(h.file || '').includes('loading-heads')),
    }
  })
  push({ kind: 'probe', label, ...probe })
  await shot(page, label)
  await browser.close()
}

await capture('01-desktop-loading', { viewport: { width: 1280, height: 720 } })
await capture('02-mobile-loading', {
  ...devices['iPhone 13 landscape'],
  viewport: { width: 844, height: 390 },
})

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
console.log('DONE', OUT)
