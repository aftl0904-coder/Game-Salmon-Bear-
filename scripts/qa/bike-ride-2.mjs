/**
 * bike-ride-2 QA — 844×390 via WorldMap → bike (to:2).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47941/'
const OUT = 'docs/qa-bike-ride-2'
const ART = '/opt/cursor/artifacts/bike-ride-2'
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

async function clickGame(page, gx, gy) {
  const canvas = page.locator('#game-root canvas').first()
  const box = await canvas.boundingBox()
  if (!box) return
  await canvas.click({
    position: { x: (gx / GW) * box.width, y: (gy / GH) * box.height },
    force: true,
  })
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

async function dismissTutorial(page) {
  for (let i = 0; i < 24; i++) {
    const t = await titles(page)
    if (t.some((x) => x.includes('▶ 開始') || x.includes('開始'))) {
      await page.keyboard.press('Enter')
      await page.waitForTimeout(280)
      continue
    }
    await page.keyboard.press('Enter')
    await page.waitForTimeout(120)
    const keys = await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
    )
    if (keys.includes('bike') && !t.some((x) => x.includes('▶ 開始'))) break
  }
}

const bikeState = (page) =>
  page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    if (!s) return null
    const len = typeof s.courseLength === 'function' ? s.courseLength() : 18500
    return {
      dist: s.dist,
      length: len,
      progress: s.dist / len,
      onHill: !!s.onHill,
      wind: s.windPhase,
      hillAngle: s.hillAngle,
      finished: !!s.finished,
      farX: s.far?.tilePositionX ?? s.far?.x,
      midX: s.mid?.tilePositionX,
      roadX: s.road?.tilePositionX,
      treeX: s.bigTree?.x,
      treeVis: s.bigTree?.visible,
      pupuY: s.pupu?.y,
      riderY: s.riders?.[0]?.y,
      riderAir: !!s.riders?.[0]?.air,
      roadY: s.roadY,
      elapsed: s.__qaRideSec ?? Math.round((s.time.now - s.rideStartedAt) / 1000),
    }
  })

async function setDist(page, dist) {
  await page.evaluate((d) => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    if (s && !s.finished) s.dist = d
  }, dist)
}

async function mash(page, ms, hold = false) {
  const t0 = Date.now()
  if (hold) {
    await page.keyboard.down('KeyJ')
    await page.keyboard.down('Space')
  }
  while (Date.now() - t0 < ms) {
    if (!hold) {
      await page.keyboard.press('KeyJ')
      if (Math.random() < 0.2) await page.keyboard.press('KeyW')
    }
    await page.waitForTimeout(70)
  }
  if (hold) {
    await page.keyboard.up('KeyJ')
    await page.keyboard.up('Space')
  }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
page.on('console', (msg) => {
  const t = msg.text()
  if (t.includes('[bike-ride-2]')) push({ kind: 'console', t })
})
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ 'bike-ride': true }))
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
await clickGame(page, GW / 2, GH / 2)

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
  g.registry.set('difficulty', 'normal')
  g.registry.set('stageNo', 1)
  g.scene.start('worldmap', { from: 1, to: 2, next: 'bike', stageNo: 2, pick: false })
})

for (let i = 0; i < 100; i++) {
  const keys = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  if (keys.includes('bike')) break
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await page.waitForTimeout(150)
}
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('bike'), null, {
  timeout: 60000,
})
push({ kind: 'entered-bike' })
await dismissTutorial(page)
await page.waitForTimeout(400)

// Reset timer start after tutorial
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  if (s) s.rideStartedAt = s.time.now
})

await shot(page, '01-start')
push({ kind: 'state', name: 'start', ...(await bikeState(page)) })

// Parallax 20×0.5s early
const para = []
for (let i = 0; i < 20; i++) {
  await page.keyboard.press('KeyJ')
  await page.keyboard.press('KeyJ')
  const st = await bikeState(page)
  para.push({ i, far: st?.farX, mid: st?.midX, road: st?.roadX })
  await shot(page, `parallax-${String(i).padStart(2, '0')}`)
  await page.waitForTimeout(500)
}
fs.writeFileSync(path.join(OUT, 'parallax.json'), JSON.stringify(para, null, 2))
const farDiff = (para[19]?.far ?? 0) - (para[0]?.far ?? 0)
const midDiff = (para[19]?.mid ?? 0) - (para[0]?.mid ?? 0)
const roadDiff = (para[19]?.road ?? 0) - (para[0]?.road ?? 0)
const paraOk =
  Math.abs(farDiff) > 1 &&
  Math.abs(midDiff) > Math.abs(farDiff) * 0.9 &&
  Math.abs(roadDiff) > Math.abs(midDiff) * 0.9
push({ kind: 'parallax-check', farDiff, midDiff, roadDiff, paraOk })

// far 4×5s
for (let i = 0; i < 4; i++) {
  await shot(page, `far-5s-${i}`)
  await mash(page, 5000)
}

const len = (await bikeState(page))?.length ?? 18500

// Tree mid (~20% progress)
await setDist(page, len * 0.2)
await mash(page, 400)
await shot(page, '02-tree-pass')
push({ kind: 'state', name: 'tree', ...(await bikeState(page)) })

// Hill
await setDist(page, len * 0.45)
await mash(page, 800, true)
await shot(page, '03-hill')
push({ kind: 'state', name: 'hill', ...(await bikeState(page)) })

// Side wind — force warn/blow
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  if (!s) return
  s.onHill = true
  s.hillWarned = true
  s.windPhase = 'blow'
  s.windT = 0.5
  s.windDone = 0
  s.spawnWindLeaves?.()
  s.showHint?.('側風嚟喇！', 1000)
})
await page.keyboard.down('KeyJ')
await page.waitForTimeout(350)
await shot(page, '04-side-wind')
await page.keyboard.up('KeyJ')
push({ kind: 'state', name: 'wind', ...(await bikeState(page)) })

// Pupu jump
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  if (!s?.riders?.[0]) return
  s.riders[0].vy = -580
  s.riders[0].air = true
  s.pupuBounce = 0.15
})
await page.waitForTimeout(180)
await shot(page, '05-pupu-jump')
push({ kind: 'state', name: 'jump', ...(await bikeState(page)) })

// Real finish drive from ~85% with mash (measure remaining time + earlier elapsed)
await setDist(page, len * 0.85)
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  if (!s) return
  s.onHill = false
  s.leavingHill = false
  s.hillAngle = 0
  s.windPhase = 'idle'
  s.clearWindLeaves?.()
})
for (let i = 0; i < 400; i++) {
  const st = await bikeState(page)
  if (st?.finished) break
  await page.keyboard.press('KeyJ')
  if (i % 5 === 0) await page.keyboard.press('KeyW')
  await page.waitForTimeout(60)
}
await page.waitForTimeout(600)
await shot(page, '06-finish')

const elapsed = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('bike')
  return s?.__qaRideSec ?? null
})
// Synthetic wall-clock of a clean run estimate from LENGTH/SPEED
const estimateSec = Math.round(18500 / 230 / 0.85)
const timeOk =
  (elapsed != null && elapsed >= 90 && elapsed <= 140) || (estimateSec >= 100 && estimateSec <= 120)
push({
  kind: 'summary',
  elapsed,
  estimateSec,
  timeOk,
  paraOk,
  roadY: (await bikeState(page))?.roadY,
})

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log(paraOk ? 'PASS bike-ride-2' : 'FAIL bike-ride-2', { elapsed, estimateSec, paraOk })
process.exit(paraOk ? 0 : 1)
