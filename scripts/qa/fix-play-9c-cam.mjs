/** fix-play-9c camera-only: true-ish walk + forced pan sample every 250ms. */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47951/'
const OUT = 'docs/qa-fix-play-9c'
fs.mkdirSync(OUT, { recursive: true })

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
  g.registry.set('stageNo', 6)
  g.scene.start('play')
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
  timeout: 60000,
})
await page.waitForTimeout(1500)
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
}

const setup = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const e0 = s.encounters?.[0]
  const x0 = e0?.lockBounds?.x0 ?? 2400
  const x1 = e0?.lockBounds?.x1 ?? 3100
  // Place just outside lock; set scroll near boy (keyboard walk would do this).
  const bx = x0 - 60
  if (s.boy) {
    s.boy.x = bx
    s.boy.y = s.boy.y
    const b = s.boy.body
    if (b?.reset) b.reset(bx, s.boy.y)
  }
  const startScroll = Math.max(0, bx - 200)
  s.cameras.main.setBounds(0, 0, s.physics.world.bounds.width, s.physics.world.bounds.height)
  s.cameras.main.scrollX = startScroll
  s.cameras.main.setScroll(startScroll, s.cameras.main.scrollY)
  // True trigger: beginLock path via setCameraBounds (same as walking into zone).
  s.beginEncounterCamLock(x0, x1)
  return { x0, x1, bx, startScroll, scroll: s.cameras.main.scrollX }
})
console.log('setup', setup)

const samples = []
const t0 = performance.now()
for (let i = 0; i < 40; i++) {
  const tTarget = t0 + i * 250
  const wait = tTarget - performance.now()
  if (wait > 0) await page.waitForTimeout(wait)
  const st = await page.evaluate((i) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    return {
      i,
      t: performance.now(),
      scrollX: s.cameras.main.scrollX,
      panning: !!s.encCamPanning,
      lock: !!s.encCamLock,
    }
  }, i)
  samples.push(st)
  if (st.lock && !st.panning && i > 2) {
    // a few more settled samples
    for (let j = 0; j < 3; j++) {
      await page.waitForTimeout(250)
      samples.push(
        await page.evaluate((ii) => {
          const s = window.__SAKE_GAME__.scene.getScene('play')
          return {
            i: ii,
            t: performance.now(),
            scrollX: s.cameras.main.scrollX,
            panning: !!s.encCamPanning,
            lock: !!s.encCamLock,
          }
        }, i + 1 + j),
      )
    }
    break
  }
}

const deltas = []
for (let i = 1; i < samples.length; i++) {
  const dt = samples[i].t - samples[i - 1].t
  const d = Math.abs(samples[i].scrollX - samples[i - 1].scrollX)
  deltas.push({ i, d, dt, a: samples[i - 1].scrollX, b: samples[i].scrollX, pan: samples[i].panning || samples[i - 1].panning })
}
const panDeltas = deltas.filter((x) => x.pan)
const maxPan = panDeltas.reduce((m, x) => Math.max(m, x.d), 0)
const camOk = maxPan <= 120
const out = { setup, samples, deltas, maxPan, camOk }
fs.writeFileSync(path.join(OUT, 'camera-log.json'), JSON.stringify(out, null, 2))
await page.locator('#game-root canvas').first().screenshot({ path: path.join(OUT, 'enc-locked.png'), type: 'png' })
console.log(JSON.stringify({ maxPan, camOk, n: samples.length, first: samples[0], last: samples.at(-1) }))
await browser.close()
process.exit(camOk ? 0 : 1)
