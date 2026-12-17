/**
 * fix-play-9d — encounter walk positions (boy.x + scrollX) + flag anchors.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47951/'
const OUT = 'docs/qa-fix-play-9d'
const ART = '/opt/cursor/artifacts/fix-play-9d'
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
for (let i = 0; i < 12; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(250)
  const playing = await page.evaluate(
    () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
  )
  if (playing) break
}
await page.waitForFunction(
  () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.__qaMini?.forceCmd,
  null,
  { timeout: 12000 },
).catch(() => null)
await page.waitForTimeout(2800)

await page.evaluate(() => {
  const m = window.__SAKE_GAME__.scene.getScene('practice').__qaMini
  m?.qaShowAnchors?.(true)
})

const poses = [
  { name: 'flag-both-down', cmd: 'lower-red', red: false, blue: false },
  { name: 'flag-red-up', cmd: 'raise-red', red: true, blue: false },
  { name: 'flag-blue-up', cmd: 'raise-blue', red: false, blue: true },
  { name: 'flag-both-up', cmd: 'raise-red', red: true, blue: true },
]
const measures = []
for (const pose of poses) {
  await page.evaluate((p) => {
    const m = window.__SAKE_GAME__.scene.getScene('practice').__qaMini
    m?.forceCmd?.(p.cmd)
    m?.setFlags?.(p.red, p.blue)
    m?.qaShowAnchors?.(true)
  }, pose)
  await page.waitForTimeout(280)
  const m = await page.evaluate(() => {
    const mini = window.__SAKE_GAME__.scene.getScene('practice').__qaMini
    return mini?.measure?.() ?? null
  })
  measures.push({ pose: pose.name, ...m })
  await shot(page, pose.name)
}
push({ kind: 'flag-measure', measures })
fs.writeFileSync(path.join(OUT, 'flag-measure.json'), JSON.stringify({ measures }, null, 2))

// ── Encounter walk: hold KeyD, sample boy.x + scrollX every 250ms ──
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
await page.waitForTimeout(1200)
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
}
// Clear intro / stall overlays that eat input (same as mall-cam QA).
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.storyIntro?.destroy?.()
  } catch {
    /* */
  }
  s.storyIntro = null
  for (const c of [...s.children.list]) {
    try {
      if ((c.depth ?? 0) >= 10000) c.destroy(true)
    } catch {
      /* */
    }
  }
  s.physics?.resume?.()
  s.time.paused = false
  s.started = true
  s.coffeeDone = true
  s.registry?.set?.('coffeeDone', true)
})
await page.locator('#game-root canvas').first().click({ position: { x: 400, y: 200 } })

const enc = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const e0 = s.encounters?.[0]
  const x0 = e0?.lockBounds?.x0 ?? 2400
  const x1 = e0?.lockBounds?.x1 ?? 3100
  // Start well left of gate (x0+60) so we walk in with keyboard.
  const bx = x0 - 120
  const by = s.boy?.y ?? 300
  if (s.boy) {
    s.boy.x = bx
    s.boy.y = by
    s.boy.hp = Math.max(s.boy.hp || 0, 6)
    const b = s.boy.body
    if (b?.reset) b.reset(bx, by)
    b?.setVelocity?.(0, 0)
  }
  const startScroll = Math.max(0, bx - 220)
  s.cameras.main.setBounds(0, 0, s.physics.world.bounds.width, s.physics.world.bounds.height)
  s.cameras.main.scrollX = startScroll
  s.cameras.main.setScroll(startScroll, s.cameras.main.scrollY)
  s.encCamLock = null
  s.encCamPanning = false
  return { x0, x1, boyX: s.boy?.x, scroll: s.cameras.main.scrollX }
})
push({ kind: 'enc-setup', ...enc })

// Prove keyboard moves boy before sampling the encounter approach.
await page.keyboard.down('d')
await page.waitForTimeout(400)
const moved = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play').boy?.x)
await page.keyboard.up('d')
push({ kind: 'walk-smoke', from: enc.boyX, to: moved, ok: moved > enc.boyX + 10 })
if (!(moved > enc.boyX + 10)) {
  // Fallback: nudge with velocity if Phaser keys not armed yet, then retry hold.
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    s.boy?.body?.setVelocity?.(140, 0)
  })
  await page.waitForTimeout(200)
  await page.locator('#game-root canvas').first().click({ position: { x: 420, y: 210 } })
}

// Reset to approach start after smoke test.
await page.evaluate((bx) => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  if (!s.boy) return
  s.boy.x = bx
  const b = s.boy.body
  if (b?.reset) b.reset(bx, s.boy.y)
  b?.setVelocity?.(0, 0)
  s.cameras.main.scrollX = Math.max(0, bx - 220)
}, enc.boyX)

const samples = []
const t0 = performance.now()
let locked = false
await page.keyboard.down('d')
await page.keyboard.down('ArrowRight')
for (let i = 0; i < 56; i++) {
  const tTarget = t0 + i * 250
  const wait = tTarget - performance.now()
  if (wait > 0) await page.waitForTimeout(wait)
  // Keep keys down; dismiss any mid-walk tutorial card.
  const texts = await page.evaluate(() => {
    const out = []
    const walk = (o, d = 0) => {
      if (!o || d > 12) return
      if (typeof o.text === 'string' && o.visible !== false && o.text.trim()) out.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return out
  })
  if (texts.some((t) => t.includes('▶ 開始') || t.includes('繼續'))) {
    await page.keyboard.up('d')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    await page.keyboard.down('d')
  }
  const st = await page.evaluate((i) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    return {
      i,
      t: performance.now(),
      boyX: s?.boy?.x ?? null,
      scrollX: s?.cameras?.main?.scrollX ?? null,
      panning: !!s?.encCamPanning,
      lock: !!s?.encCamLock,
      vx: s?.boy?.body?.velocity?.x ?? null,
    }
  }, i)
  samples.push(st)
  if (st.lock) locked = true
  if (locked && !st.panning && i > 10) {
    for (let j = 0; j < 4; j++) {
      await page.waitForTimeout(250)
      samples.push(
        await page.evaluate((ii) => {
          const s = window.__SAKE_GAME__.scene.getScene('play')
          return {
            i: ii,
            t: performance.now(),
            boyX: s?.boy?.x ?? null,
            scrollX: s?.cameras?.main?.scrollX ?? null,
            panning: !!s?.encCamPanning,
            lock: !!s?.encCamLock,
            vx: s?.boy?.body?.velocity?.x ?? null,
          }
        }, samples.length),
      )
    }
    break
  }
}
await page.keyboard.up('d')
await page.keyboard.up('ArrowRight')

const boyDeltas = []
const scrollDeltas = []
for (let i = 1; i < samples.length; i++) {
  const a = samples[i - 1]
  const b = samples[i]
  if (a.boyX != null && b.boyX != null) {
    boyDeltas.push({ i, d: Math.abs(b.boyX - a.boyX), a: a.boyX, b: b.boyX })
  }
  if (a.scrollX != null && b.scrollX != null) {
    scrollDeltas.push({ i, d: Math.abs(b.scrollX - a.scrollX), a: a.scrollX, b: b.scrollX })
  }
}
const maxBoy = boyDeltas.reduce((m, x) => Math.max(m, x.d), 0)
const maxScroll = scrollDeltas.reduce((m, x) => Math.max(m, x.d), 0)
const positions = {
  setup: enc,
  samples,
  boyDeltas,
  scrollDeltas,
  maxAbsBoyDelta: maxBoy,
  maxAbsScrollDelta: maxScroll,
  passBoy: maxBoy <= 130,
  passScroll: maxScroll <= 130,
}
fs.writeFileSync(path.join(OUT, 'positions.json'), JSON.stringify(positions, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'positions.json'), path.join(ART, 'positions.json'))
} catch {
  /* */
}
push({
  kind: 'positions',
  maxAbsBoyDelta: maxBoy,
  maxAbsScrollDelta: maxScroll,
  passBoy: maxBoy <= 130,
  passScroll: maxScroll <= 130,
  samples: samples.length,
})

await shot(page, 'enc-locked')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ log, positions, measures }, null, 2))
await browser.close()

const boyMoved = samples.some((s, i) => i > 0 && Math.abs((s.boyX ?? 0) - (samples[0].boyX ?? 0)) > 30)
const crossedGate = samples.some((s) => (s.boyX ?? 0) >= enc.x0 + 60)
if (!boyMoved || !crossedGate) {
  console.error('FAIL walk', { boyMoved, crossedGate, first: samples[0], last: samples.at(-1) })
  process.exit(1)
}
if (!positions.passBoy || !positions.passScroll) {
  console.error('FAIL deltas', { maxBoy, maxScroll })
  process.exit(1)
}
console.log('OK')
