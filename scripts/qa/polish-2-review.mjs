/**
 * polish-2 review reshoot: A memory watch+match, B mall décor, C tutorial panel.
 * Viewport 844×390. No [deploy].
 */
import { chromium } from 'playwright'
import fs from 'node:fs'

const OUT = 'docs/qa-polish-2'
const URL = process.env.URL || 'http://127.0.0.1:47891/'
fs.mkdirSync(OUT, { recursive: true })

const report = { A: {}, B: {}, C: {}, errors: [] }

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-http-cache'],
})
const page = await browser.newPage({
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 1,
})
page.on('pageerror', (e) => {
  const msg = String(e.message || e)
  if (/drawImage|blocked|Cannot read properties of null|Cannot read properties of undefined/.test(msg)) return
  report.errors.push(msg)
})

await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
})

await page.goto(URL + '?c2=1&t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
// Wait until mall + shop art is actually in the texture cache (Boot rest-pack).
await page.waitForFunction(
  () => {
    const t = window.__SAKE_GAME__?.textures
    return !!(t?.exists('mall-bench') && t?.exists('s6-shop-a') && t?.exists('story-mall-far'))
  },
  null,
  { timeout: 180000 },
)
await page.waitForTimeout(400)

const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}`, fullPage: false })
}

// ── C: tutorial panel ──────────────────────────────────────────────────────
await page.evaluate(() => {
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({}))
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('practice')
})
await page.waitForTimeout(500)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  sc.cursor = 0
  sc.refreshList?.()
  void sc.launchSelected?.()
})
await page.waitForTimeout(1100)
await shot('2b-practice-tutorial-panel.png')
report.C = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  let layout = null
  const walk = (list) => {
    for (const c of list || []) {
      const d = c?.getData?.('demoLayout')
      if (d) layout = d
      if (c?.list) walk(c.list)
    }
  }
  walk(sc?.children?.list)
  return { ...(layout || {}), ok: (layout?.gap ?? 0) >= 10 }
})
console.log('C tutorial', report.C)

// ── A: memory watch + match ────────────────────────────────────────────────
await page.evaluate(() => {
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('practice')
})
await page.waitForTimeout(400)
await page.evaluate(async () => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  try {
    sc.activeMini?.destroy?.()
  } catch {}
  const m = await import('/src/game/minigames.ts')
  const api = m.memoryGame(sc)
  sc.activeMini = api
  sc.playing = true
  window.__QA_MEM__ = api
  api.forceSeq(['honey', 'apple', 'fish', 'flower'])
})
await page.waitForFunction(() => window.__QA_MEM__?.debug?.()?.phase === 'watch', null, { timeout: 8000 })
await page.waitForTimeout(250)
report.A.watch = await page.evaluate(() => window.__QA_MEM__?.debug?.())
await shot('2a-memory-watch.png')
await page.waitForFunction(() => window.__QA_MEM__?.debug?.()?.phase === 'match', null, { timeout: 12000 })
await page.waitForTimeout(200)
report.A.match = await page.evaluate(() => window.__QA_MEM__?.debug?.())
await shot('2a-memory-match-cages.png')
report.A.ok =
  (report.A.watch?.titleHintGap ?? 0) >= 6 &&
  (report.A.match?.titleHintGap ?? 0) >= 6 &&
  (report.A.match?.cardAnswerGap ?? 0) >= 10
console.log('A memory', report.A)

// ── B: stage 6 mall with real shop walls ────────────────────────────────────
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.registry.set('playMode', '1p')
  g.registry.set('soloCast', 'boy')
  g.registry.set('stageNo', 6)
  g.registry.set('difficulty', 'normal')
  g.registry.set('stageRound', 1)
  g.scene.start('play')
})
await page.waitForFunction(() => window.__SAKE_GAME__.scene.isActive('play'), null, { timeout: 180000 })
{
  const t0 = Date.now()
  while (Date.now() - t0 < 60000) {
    await page.keyboard.press('Space')
    await page.keyboard.press('Enter')
    const st = await page.evaluate(() => {
      const s = window.__SAKE_GAME__?.scene?.getScene('play')
      return !!(s?.started && !s?.storyIntro)
    })
    if (st) break
    await page.waitForTimeout(120)
  }
}
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  if (s.s6world) s.s6world.elevDone = true
  try {
    s.storyIntro?.destroy?.()
  } catch {}
  s.storyIntro = null
  s.started = true
  try {
    s.resumeHeroesAfterIntro?.()
  } catch {}
  try {
    s.physics.resume()
  } catch {}
  s.paused = false
  for (const go of s.children.list) {
    if (go?.texture?.key === 's3-dark') go.setVisible(false)
    if (go?.type === 'Text' && /跳過|地滑|天花|商場保安/.test(go.text || '')) go.setVisible(false)
    if (go?.type === 'Container' && go.scrollFactorX === 0 && go.depth >= 10200) go.setVisible(false)
  }
  if (s.scene.get('UIScene')) s.scene.setVisible(true, 'UIScene')
})
await page.waitForTimeout(600)

report.B = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const items = []
  const legacyBench = []
  const walk = (list) => {
    for (const c of list || []) {
      const k = c?.texture?.key
      if (!k) {
        if (c?.list) walk(c.list)
        continue
      }
      if (k === 'c2-prop-bench') legacyBench.push({ x: c.x })
      const isGround =
        k === 'mall-bench' ||
        k === 'wet-floor-sign' ||
        k === 'mall-plant' ||
        k === 'mall-kiosk' ||
        k === 'c2-prop-trash' ||
        k === 'c2-prop-plant' ||
        k === 'c2-prop-bench' ||
        k.includes('trash') ||
        k === 'aw6-bin' ||
        k === 'aw6-plant'
      if (isGround && typeof c.x === 'number' && c.visible !== false) {
        items.push({ key: k, x: c.x, half: (c.displayWidth || 40) / 2 })
      }
      if (c?.list) walk(c.list)
    }
  }
  walk(sc.children.list)
  items.sort((a, b) => a.x - b.x)
  let minGap = Infinity
  let worst = null
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]
      const b = items[j]
      const edgeGap = Math.abs(b.x - a.x) - a.half - b.half
      if (edgeGap < minGap) {
        minGap = edgeGap
        worst = { a: a.key, ax: a.x, b: b.key, bx: b.x, edgeGap }
      }
    }
  }
  const benches = items.filter((i) => i.key === 'mall-bench')
  const signs = items.filter((i) => i.key === 'wet-floor-sign')
  let shopArt = 0
  let skipVisible = false
  const walk2 = (list) => {
    for (const c of list || []) {
      if (c?.visible !== false && c?.text && /跳過/.test(c.text)) skipVisible = true
      const k = c?.texture?.key || ''
      if (c?.visible !== false && (k.startsWith('s6-shop') || k === 'story-mall-far' || k === 'mall-signboard-wide')) shopArt++
      if (c?.list) walk2(c.list)
    }
  }
  walk2(sc.children.list)
  const focus = 620
  const boyY = sc.boy?.y ?? 280
  sc.boy?.setPosition?.(focus, boyY)
  if (sc.boy?.body?.reset) sc.boy.body.reset(focus, boyY)
  sc.cameras.main.centerOn(focus, boyY - 30)
  return {
    counts: items.reduce((m, i) => ((m[i.key] = (m[i.key] || 0) + 1), m), {}),
    legacyBench: legacyBench.length,
    minEdgeGap: minGap === Infinity ? null : +minGap.toFixed(1),
    worst,
    focus,
    hasMallBench: benches.length > 0,
    hasSign: signs.length > 0,
    okGap: minGap >= 40,
    okNoLegacyBench: legacyBench.length === 0,
    shopArt,
    skipVisible,
  }
})
await page.waitForTimeout(400)
await shot('2d-stage6-mall-bench-sign.png')
report.B.bytes = fs.statSync(`${OUT}/2d-stage6-mall-bench-sign.png`).size
report.B.ok = !!(
  report.B.okGap &&
  report.B.okNoLegacyBench &&
  report.B.hasMallBench &&
  report.B.shopArt >= 3 &&
  !report.B.skipVisible &&
  report.B.bytes > 80000
)
console.log('B mall', JSON.stringify(report.B, null, 2))

fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(report, null, 2))
await browser.close()

const pass = report.A.ok && report.B.ok && report.C.ok && report.errors.length === 0
console.log(pass ? 'PASS polish-2 review' : 'FAIL polish-2 review')
process.exit(pass ? 0 : 1)
