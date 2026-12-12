/**
 * hotfix-gacha-pick #1: tutorial copy + 停！ pad; mobile tutorial + in-play shots.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47651/'
const OUT = 'docs/qa-hotfix-gacha-pick'
const ART = '/opt/cursor/artifacts/hotfix-gacha-pick'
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

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'] })
await ctx.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
  // Force full party tutorial (not "seen" short-circuit for copy check).
  localStorage.removeItem('sake-kuma-mg-seen-v2')
})
const page = await ctx.newPage()
page.on('pageerror', (e) => console.warn('pageerror', e.message))
await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  g.registry.set('playMode', '1p')
  g.registry.set('soloCast', 'boy')
  g.registry.set('difficulty', 'normal')
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('gacha')
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('gacha'), null, {
  timeout: 20000,
})
// Wait for tutorial overlay texts
await page.waitForFunction(
  () => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const texts = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) texts.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    walk(s?.children?.list)
    return texts.some((t) => /對準目標撳一下|停！|轉盤轉緊/.test(t))
  },
  null,
  { timeout: 15000 },
)
await page.waitForTimeout(900)
const tutProbe = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('gacha')
  const texts = []
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.type === 'Text' && o.text) texts.push(String(o.text))
      if (o?.list) walk(o.list)
    }
  }
  walk(s?.children?.list)
  return {
    hasHowTo: texts.some((t) => /對準目標撳一下|轉盤轉緊/.test(t)),
    hasStopGlyph: texts.some((t) => t.includes('停')),
    noMashGlyph: !texts.some((t) => t === '連撳'),
    sample: texts.filter((t) => /停|轉盤|目標|Space|開始|略過/.test(t)).slice(0, 12),
  }
})
push({ kind: 'tutorial-probe', ...tutProbe })
await shot(page, '04-mobile-gacha-tutorial')

// Dismiss tutorial → play → spin pads
const box = await page.locator('canvas').boundingBox()
const tapGame = async (gx, gy) => {
  await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
}
// ▶ 開始 ~ (240, 312)
await tapGame(240, 312)
await page.waitForTimeout(500)
// Start skill
await tapGame(320, 200)
await page.waitForTimeout(800)
await page.waitForFunction(
  () => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'spin',
  null,
  { timeout: 10000 },
).catch(() => {})
await page.waitForTimeout(400)
const playProbe = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('gacha')
  const pads = s?.children?.list?.find((c) => c?.name === 'minigame-pads')
  const labels = []
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.type === 'Text' && o.text) labels.push(String(o.text))
      if (o?.list) walk(o.list)
    }
  }
  if (pads?.list) walk(pads.list)
  return {
    phase: s?.phase,
    padLabels: [...new Set(labels)],
    hasStop: labels.some((t) => /停/.test(t)),
    hasMash: labels.some((t) => /連撳|跳/.test(t)),
  }
})
push({ kind: 'play-pads', ...playProbe })
await shot(page, '05-mobile-gacha-play-stop-pad')

fs.writeFileSync(path.join(OUT, 'append1-results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'append1-results.json'), path.join(ART, 'append1-results.json'))
await browser.close()
console.log('DONE', OUT)
