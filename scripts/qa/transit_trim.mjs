/**
 * transit-trim: 5 auto cutscene screenshots + playable/auto routing smoke.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-transit-trim'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

const AUTO = [
  { id: 'umbrella', from: 2, to: 3, line: '落雨落山' },
  { id: 'kite', from: 3, to: 4, line: '的士經海旁' },
  { id: 'ferry', from: 4, to: 5, line: '渡輪開啦' },
  { id: 'stealth', from: 7, to: 8, line: '燈一移開' },
  { id: 'coffee-tray', from: 8, to: 9, line: '飲啖先' },
]

const PLAYABLE = [
  { id: 'bike-climb', from: 1, to: 2 },
  { id: 'memory-pics', from: 5, to: 6 },
  { id: 'photo', from: 9, to: 10 },
]

async function shotCanvas(page, name) {
  const p = path.join(OUT, `${name}.png`)
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (b64) fs.writeFileSync(p, Buffer.from(b64.split(',')[1], 'base64'))
  else await page.screenshot({ path: p })
  fs.copyFileSync(p, path.join(ART, `transit-trim-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function bootToTransit(page, from, to, mode = '1p') {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate(
    ({ from, to, mode }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', to)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from, to })
    },
    { from, to, mode },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(400)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Auto cutscene shots (1P) ──
for (const leg of AUTO) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await bootToTransit(page, leg.from, leg.to, '1p')
  await page.waitForTimeout(700)
  const info = await page.evaluate((expectLine) => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
    return {
      active: !!s,
      hasLine: texts.some((t) => t.includes(expectLine)),
      hasSkip: texts.some((t) => t.includes('略過')),
      texts: texts.slice(0, 12),
    }
  }, leg.line)
  push({ kind: 'auto-check', id: leg.id, info })
  await shotCanvas(page, `auto-${leg.id}`)
  // Medal unlock after finish (force destroy/leave via skip)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    // Click 略過 if present
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && String(c.text || '').includes('略過')) {
          try {
            c.emit('pointerdown')
          } catch {}
        }
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
  })
  await page.waitForTimeout(900)
  const medals = await page.evaluate((id) => {
    try {
      const list = JSON.parse(localStorage.getItem('sake-kuma-medals-v1') ?? '[]')
      return { has: Array.isArray(list) && list.includes(id), list }
    } catch {
      return { has: false, list: [] }
    }
  }, leg.id)
  push({ kind: 'medal', id: leg.id, medals })
  await page.close()
}

// ── Playable routing still tutorial (not auto) ──
for (const leg of PLAYABLE) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await bootToTransit(page, leg.from, leg.to, '1p')
  await page.waitForTimeout(500)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
    return {
      hasSkipTutorial: texts.some((t) => /略過|開始|三段/.test(t)),
      hasAutoSkipOnly: texts.some((t) => t.includes('略過 ▶')),
      sample: texts.slice(0, 10),
    }
  })
  push({ kind: 'playable-check', id: leg.id, info })
  await page.close()
}

await browser.close()

// ── 2P + mobile smoke on one auto leg ──
{
  const browser2 = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  })
  for (const mode of ['2p', 'mobile']) {
    const ctx =
      mode === 'mobile'
        ? await browser2.newContext({ ...devices['iPhone 13 landscape'], hasTouch: true, isMobile: true })
        : await browser2.newContext()
    const page = await ctx.newPage()
    if (mode !== 'mobile') await page.setViewportSize({ width: 960, height: 540 })
    await bootToTransit(page, 2, 3, mode === 'mobile' ? '1p' : '2p')
    await page.waitForTimeout(600)
    const ok = await page.evaluate(() => window.__SAKE_GAME__?.scene?.isActive('transit'))
    await shotCanvas(page, `smoke-${mode}-umbrella`)
    push({ kind: 'smoke', mode, ok })
    await page.close()
    await ctx.close()
  }
  await browser2.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind === 'auto-check' && (!r.info?.hasLine || !r.info?.hasSkip)) return true
  if (r.kind === 'playable-check' && r.info?.hasAutoSkipOnly && !r.info?.hasSkipTutorial) return true
  if (r.kind === 'shot' && r.size < 8000) return true
  if (r.kind === 'smoke' && !r.ok) return true
  return false
})
push({ kind: 'summary', fails: fails.length, failKinds: fails.map((f) => f.kind + (f.id || f.mode || f.name || '')) })
process.exit(fails.length ? 1 : 0)
