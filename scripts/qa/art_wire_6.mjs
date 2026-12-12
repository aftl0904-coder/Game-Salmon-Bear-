/**
 * art-wire-6: screenshots — 4 auto cutscenes, stage6, stage7, pit stage.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4632/'
const OUT = 'docs/qa-art-wire-6'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `art-wire-6-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function freshPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return !!(t && t.exists('aw6-bg-coast') && t.exists('aw6-bench') && t.exists('aw6-honey-real') && t.exists('cs-jar-real'))
    },
    null,
    { timeout: 120000 },
  )
  return page
}

async function bootTransit(page, from, to) {
  await page.evaluate(
    ({ from, to }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', '1p')
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', to)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from, to })
    },
    { from, to },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(800)
}

async function bootPlay(page, stageNo) {
  await page.evaluate((stageNo) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', stageNo)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  }, stageNo)
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 25000,
  })
  // Do not spam Space — it opens stall minigame tutorials.
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
  })
  await page.waitForTimeout(300)
}

async function clearOverlays(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const s = g.scene.getScene('play')
    for (const sc of g.scene.getScenes(true)) {
      if (!['play', 'boot', 'hud'].includes(sc.scene.key)) {
        try {
          g.scene.stop(sc.scene.key)
        } catch {}
      }
    }
    for (const c of [...(s?.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 800) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
  })
  await page.waitForTimeout(200)
}

async function scrollTo(page, x) {
  await page.evaluate((x) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    if (s?.boy) {
      s.boy.x = x
      s.boy.body?.reset?.(x, s.boy.y)
    }
    s.cameras.main.centerOn(x, 170)
  }, x)
  await page.waitForTimeout(350)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

let page = await freshPage(browser)

const tex = await page.evaluate(() => {
  const t = window.__SAKE_GAME__.textures
  const keys = [
    'aw6-bg-coast',
    'aw6-bg-night-sea',
    'aw6-bg-rain-road',
    'aw6-bg-research',
    'aw6-taxi',
    'aw6-ferry',
    'aw6-umbrella',
    'aw6-search-cone',
    'aw6-bench',
    'aw6-plant',
    'aw6-bin',
    'aw6-railing',
    'aw6-plank',
    'aw6-awning',
    'aw6-wh-shelf',
    'aw6-wh-wall',
    'aw6-honey-real',
    'aw6-honey-fake',
    'aw6-coin-spin',
    'cs-jar-real',
    'cs-jar-fake',
    'aw6-pit-wall-dirt',
    'aw6-pit-floor-dirt',
    'aw6-pit-wall-metal',
    'aw6-pit-floor-metal',
  ]
  return Object.fromEntries(keys.map((k) => [k, t.exists(k)]))
})
push({ kind: 'textures', tex })
const missing = Object.entries(tex).filter(([, v]) => !v).map(([k]) => k)
if (missing.length) push({ kind: 'warn-missing', missing })

const AUTO = [
  { id: 'kite', from: 3, to: 4 },
  { id: 'ferry', from: 4, to: 5 },
  { id: 'umbrella', from: 2, to: 3 },
  { id: 'stealth', from: 7, to: 8 },
]

for (const leg of AUTO) {
  // Fresh page each leg — avoids leftover keyboard skip listeners finishing early.
  if (page) await page.close()
  page = await freshPage(browser)
  await bootTransit(page, leg.from, leg.to)
  const info = await page.evaluate((id) => {
    const t = window.__SAKE_GAME__.textures
    const map = {
      kite: ['aw6-bg-coast', 'aw6-taxi'],
      ferry: ['aw6-bg-night-sea', 'aw6-ferry'],
      umbrella: ['aw6-bg-rain-road', 'aw6-umbrella'],
      stealth: ['aw6-bg-research', 'aw6-search-cone'],
    }
    return { id, keys: Object.fromEntries((map[id] || []).map((k) => [k, t.exists(k)])) }
  }, leg.id)
  push({ kind: 'auto', ...info })
  await shot(page, `auto-${leg.id}`)
}

await page.close()
page = await freshPage(browser)

await bootPlay(page, 6)
await scrollTo(page, 520)
await clearOverlays(page)
await shot(page, 'stage6-bench')
await scrollTo(page, 1400)
await clearOverlays(page)
await shot(page, 'stage6-corridor')
await scrollTo(page, 1920)
await clearOverlays(page)
await shot(page, 'stage6-escalator')

await page.close()
page = await freshPage(browser)

await bootPlay(page, 7)
await scrollTo(page, 650)
await clearOverlays(page)
await shot(page, 'stage7-entrance')
await scrollTo(page, 2400)
await clearOverlays(page)
await shot(page, 'stage7-shelves')

// Pit: stage 1 dirt + stage 6 metal
await page.close()
page = await freshPage(browser)
await bootPlay(page, 1)
await scrollTo(page, 700)
await clearOverlays(page)
const pit1 = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return [...keys].filter((k) => k.includes('pit'))
})
push({ kind: 'pit-tex-stage1', keys: pit1 })
await shot(page, 'pit-stage1-dirt')

await page.close()
page = await freshPage(browser)
await bootPlay(page, 6)
await scrollTo(page, 1880)
await clearOverlays(page)
const pit6 = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return [...keys].filter((k) => k.includes('pit') || k.includes('awning') || k.includes('bench') || k.includes('plank'))
})
push({ kind: 'pit-tex-stage6', keys: pit6 })
await shot(page, 'pit-stage6-metal')

// Honey / coin size check
const sizes = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const jars = s.honeyPickups?.getChildren?.() ?? []
  const coins = s.coinPickups?.getChildren?.() ?? []
  const j = jars[0]
  const c = coins[0]
  return {
    jar: j
      ? { tex: j.texture?.key, dw: j.displayWidth, dh: j.displayHeight, w: j.width, h: j.height }
      : null,
    coin: c
      ? { tex: c.texture?.key, dw: c.displayWidth, dh: c.displayHeight, w: c.width, h: c.height }
      : null,
    jarTexSize: s.textures.get('cs-jar-real')?.get?.()?.width,
  }
})
push({ kind: 'pickup-sizes', sizes })

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log('DONE', OUT)
