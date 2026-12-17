/**
 * fix-play-9b — flag layout evidence (844×390).
 * Practice → stall-flag; capture cmd / raise-red / lower-blue; assert no overlap.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47931/'
const OUT = 'docs/qa-fix-play-9b'
const ART = '/opt/cursor/artifacts/fix-play-9b'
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

async function launchPractice(page, id) {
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
    g.scene.start('practice')
  })
  await page.waitForFunction(
    () => (window.__SAKE_GAME__?.scene?.getScene?.('practice')?.entries?.length ?? 0) > 0,
    null,
    { timeout: 20000 },
  )
  await page.waitForTimeout(300)
  const info = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, sample: sc.entries.slice(0, 12).map((e) => e.id) }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  push({ kind: 'launch', id, ...info })
  if (!info.ok) return false
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  let howtoEnterCount = 0
  for (let i = 0; i < 12; i++) {
    const t = await titles(page)
    const hasStart = t.some((x) => x.includes('▶ 開始') || x.includes('開始'))
    const hasHowto2 = t.some((x) => x.includes('舉旗大賽・圖解') || x.includes('圖解'))
    if (hasHowto2) push({ kind: 'fail', reason: 'second-howto-card', texts: t.slice(0, 8) })
    if (hasStart) {
      howtoEnterCount++
      await page.keyboard.press('Enter')
      await page.waitForTimeout(350)
    } else {
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await page.waitForTimeout(200)
    }
    const playing = await page.evaluate(
      () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
    )
    if (playing && !hasStart) break
  }
  push({ kind: 'howto-enter-count', howtoEnterCount })
  return page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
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
  await page.waitForTimeout(70)
}
await clickGame(page, GW / 2, GH / 2)

const ok = await launchPractice(page, 'stall-flag')
push({ kind: 'flag-playing', ok })
if (!ok) {
  fs.writeFileSync(path.join(OUT, 'flag-results.json'), JSON.stringify(log, null, 2))
  await browser.close()
  process.exit(1)
}

// Wait for __qaMini + countdown
await page.waitForFunction(
  () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.__qaMini?.forceCmd,
  null,
  { timeout: 10000 },
).catch(() => null)

await page.waitForTimeout(2800)
await page.evaluate(() => {
  const m = window.__SAKE_GAME__.scene.getScene('practice').__qaMini
  window.__FLAG_QA__ = m
  m?.forceCmd?.('raise-red')
})
await page.waitForTimeout(300)
await shot(page, 'flag-cmd')

await page.evaluate(() => {
  const m = window.__FLAG_QA__
  m?.setFlags?.(true, false)
})
await page.waitForTimeout(250)
await shot(page, 'flag-raise-red')

await page.evaluate(() => {
  const m = window.__FLAG_QA__
  m?.forceCmd?.('lower-blue')
  m?.setFlags?.(false, false)
})
await page.waitForTimeout(250)
await shot(page, 'flag-lower-blue')

const positions = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('practice')
  const sprs = []
  const walk = (o, d = 0) => {
    if (!o || d > 14) return
    if (o.texture?.key && o.visible !== false && (o.displayHeight || 0) > 50) {
      sprs.push({
        key: o.texture.key,
        x: Math.round(o.x),
        y: Math.round(o.y),
        w: Math.round(o.displayWidth),
        h: Math.round(o.displayHeight),
        originY: o.originY,
      })
    }
    if (o.list) for (const c of o.list) walk(c, d + 1)
  }
  if (s?.children?.list) for (const c of s.children.list) walk(c)
  return sprs
})
push({ kind: 'sprites', positions })

const ref = positions.find((p) => p.key === 'flag-referee-3f' || p.key.includes('mama') || p.key.includes('referee'))
const player = positions.find(
  (p) => p.key.includes('lunbo') || p.key === 'mg-flag-lunbo' || (p.key.includes('boy') && p.h > 80),
)
let overlap = false
if (ref && player) {
  const r0 = ref.x - ref.w / 2
  const r1 = ref.x + ref.w / 2
  const p0 = player.x - player.w / 2
  const p1 = player.x + player.w / 2
  overlap = !(r1 < p0 || p1 < r0)
}
const pass = ok && !overlap && !!ref && !!player && ref.x < player.x
push({ kind: 'summary', pass, overlap, ref, player })
fs.writeFileSync(path.join(OUT, 'flag-results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log(pass ? 'PASS flag-9b' : 'FAIL flag-9b', {
  overlap,
  refX: ref?.x,
  playerX: player?.x,
})
process.exit(pass ? 0 : 1)
