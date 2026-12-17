/**
 * fix-play-9c — encounter cam pan log + flag hand poses (844×390).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47951/'
const OUT = 'docs/qa-fix-play-9c'
const ART = '/opt/cursor/artifacts/fix-play-9c'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const GW = 640
const GH = 360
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

async function titles(page) {
  return page.evaluate(() => {
    const texts = []
    const walk = (o, d = 0) => {
      if (!o || d > 14) return
      if (typeof o.text === 'string' && o.visible !== false && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return texts
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({}))
})
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
  timeout: 180000,
})
for (let i = 0; i < 100; i++) {
  const keys = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  if (keys.includes('menu')) break
  await page.keyboard.press('Enter')
  await page.waitForTimeout(50)
}

// ── Flag poses via practice ──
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
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  const idx = sc.entries.findIndex((e) => e.id === 'stall-flag')
  sc.cursor = idx
  sc.scroll = Math.max(0, idx - 4)
  sc.refreshList?.()
})
await page.keyboard.press('Enter')
await page.waitForTimeout(400)
for (let i = 0; i < 10; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(250)
  const playing = await page.evaluate(
    () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
  )
  const t = await titles(page)
  if (playing && !t.some((x) => x.includes('▶ 開始'))) break
}
await page.waitForFunction(
  () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.__qaMini?.forceCmd,
  null,
  { timeout: 10000 },
).catch(() => null)
await page.waitForTimeout(2800)

const poses = [
  { name: 'flag-both-down', cmd: 'lower-red', red: false, blue: false },
  { name: 'flag-red-up', cmd: 'raise-red', red: true, blue: false },
  { name: 'flag-blue-up', cmd: 'raise-blue', red: false, blue: true },
  { name: 'flag-both-up', cmd: 'raise-red', red: true, blue: true },
]
for (const pose of poses) {
  await page.evaluate((p) => {
    const m = window.__SAKE_GAME__.scene.getScene('practice').__qaMini
    m?.forceCmd?.(p.cmd)
    m?.setFlags?.(p.red, p.blue)
  }, pose)
  await page.waitForTimeout(220)
  await shot(page, pose.name)
}

// ── Camera pan: start mall stage near encounter, walk in, sample scrollX ──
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
// Dismiss any stall/dialog
for (let i = 0; i < 20; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
}

// Place boy just left of first mall encounter and hold right
const enc = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const list = s.encounters || []
  const e0 = list[0]
  const bounds = e0?.lockBounds || e0?.def || null
  const x0 = bounds?.x0 ?? 2400
  if (s.boy) {
    s.boy.x = x0 - 80
    s.boy.y = s.boy.y
  }
  // Force cam near boy without lock
  if (s.cameras?.main) {
    s.cameras.main.scrollX = Math.max(0, x0 - 400)
  }
  return { x0, x1: bounds?.x1 ?? 3100, boyX: s.boy?.x, scroll: s.cameras.main.scrollX }
})
push({ kind: 'enc-setup', ...enc })

const samples = []
const t0 = Date.now()
let panningSeen = false
for (let i = 0; i < 48; i++) {
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('KeyD')
  await page.waitForTimeout(250)
  const st = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    return {
      t: Date.now(),
      scrollX: s?.cameras?.main?.scrollX,
      boyX: s?.boy?.x,
      panning: !!s?.encCamPanning,
      lock: s?.encCamLock,
    }
  })
  samples.push({ i, dt: st.t - t0, ...st })
  if (st.panning) panningSeen = true
  // After lock settles, keep a few more samples then stop
  if (st.lock && !st.panning && panningSeen && i > 8) {
    for (let j = 0; j < 4; j++) {
      await page.waitForTimeout(250)
      const st2 = await page.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        return {
          t: Date.now(),
          scrollX: s?.cameras?.main?.scrollX,
          boyX: s?.boy?.x,
          panning: !!s?.encCamPanning,
          lock: s?.encCamLock,
        }
      })
      samples.push({ i: i + 1 + j, dt: st2.t - t0, ...st2 })
    }
    break
  }
}
await page.keyboard.up('ArrowRight')
await page.keyboard.up('KeyD')

const deltas = []
for (let i = 1; i < samples.length; i++) {
  const a = samples[i - 1].scrollX
  const b = samples[i].scrollX
  if (typeof a === 'number' && typeof b === 'number') {
    deltas.push({ i, a, b, d: Math.abs(b - a) })
  }
}
const maxDelta = deltas.reduce((m, x) => Math.max(m, x.d), 0)
const panDeltas = []
for (let i = 1; i < samples.length; i++) {
  if (samples[i - 1].panning || samples[i].panning) {
    const a = samples[i - 1].scrollX
    const b = samples[i].scrollX
    if (typeof a === 'number' && typeof b === 'number') {
      panDeltas.push(Math.abs(b - a))
    }
  }
}
const maxPanDelta = panDeltas.length ? Math.max(...panDeltas) : maxDelta
const camOk = maxPanDelta <= 120
const cameraLog = {
  enc,
  samples,
  deltas,
  maxDelta,
  maxPanDelta,
  camOk,
  panningSeen,
}
fs.writeFileSync(path.join(OUT, 'camera-log.json'), JSON.stringify(cameraLog, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'camera-log.json'), path.join(ART, 'camera-log.json'))
} catch {
  /* */
}
push({ kind: 'camera', maxDelta, maxPanDelta, camOk, panningSeen, n: samples.length })
await shot(page, 'enc-locked')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log(camOk ? 'PASS fix-play-9c cam' : 'CHECK fix-play-9c cam', { maxPanDelta, camOk })
process.exit(0)
