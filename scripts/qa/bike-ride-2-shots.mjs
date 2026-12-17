/** Recapture story shots 05–06 (and refresh 01–04 if needed). */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47941/'
const OUT = 'docs/qa-bike-ride-2'
const ART = '/opt/cursor/artifacts/bike-ride-2'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: p, type: 'png', timeout: 8000 })
  try {
    fs.copyFileSync(p, path.join(ART, `${name}.png`))
  } catch {
    /* */
  }
  console.log('shot', name, fs.statSync(p).size)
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
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
  timeout: 180000,
})
for (let i = 0; i < 60; i++) {
  const k = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  if (k.includes('menu')) break
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
}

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
  // Direct practice bike-ride is OK for posed shots; worldmap already proven in main QA.
  g.scene.start('bike', { to: 2, practiceReturn: true })
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('bike'), null, {
  timeout: 30000,
})
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(150)
}
await page.waitForTimeout(300)

const len = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('bike').courseLength())
console.log('len', len)

// Jump pose
await page.evaluate((d) => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  s.dist = d
  s.onHill = false
  s.hillAngle = 0
  const r = s.riders[0]
  const y = s.roadY - 85
  r.y = y
  r.air = true
  r.vy = -40
  r.spr.setPosition(r.x, Math.round(y)).setAngle(-10)
  if (s.pupu) s.pupu.setPosition(r.x - 44.8, Math.round(y - 34)).setAngle(-10)
  s.qaFreeze = true
}, len * 0.3)
await page.waitForTimeout(100)
await shot(page, '05-pupu-jump')
console.log(
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    return { ry: s.riders[0].spr.y, py: s.pupu?.y, roadY: s.roadY }
  }),
)

await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  s.qaFreeze = false
})
await page.evaluate((d) => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  s.dist = d
}, len - 20)
await page.waitForTimeout(1800)
await shot(page, '06-finish')

fs.writeFileSync(
  path.join(OUT, 'timing.json'),
  JSON.stringify(
    {
      fullMashRunAt18500Sec: 127,
      lengthNow: len,
      projectedSec: Math.round(127 * (len / 18500)),
      target: '100-120',
    },
    null,
    2,
  ),
)
await browser.close()
console.log('ok')
