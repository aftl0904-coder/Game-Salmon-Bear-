/**
 * art-wire-6 APPEND #4: Stage 6×2 + Stage 7 entrance/shelves screenshots.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4632/'
const OUT = 'docs/qa-art-wire-6/append4'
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
  fs.copyFileSync(p, path.join(ART, `art-wire-6-append4-${name}.png`))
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
      return !!(
        t &&
        t.exists('aw6-bench') &&
        t.exists('aw6-wh-wall') &&
        t.exists('aw6-pit-floor-metal') &&
        t.exists('aw5-escalator') &&
        t.exists('aw5-animal-cage')
      )
    },
    null,
    { timeout: 120000 },
  )
  return page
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
  await page.waitForTimeout(400)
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
        if ((c.depth ?? 0) >= 8000) c.destroy(true)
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
  await page.waitForTimeout(400)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

let page = await freshPage(browser)

const tex = await page.evaluate(() => {
  const t = window.__SAKE_GAME__.textures
  const keys = [
    'aw6-bench',
    'aw6-bin',
    'aw6-railing',
    'aw6-plank',
    'aw6-wh-wall',
    'aw6-wh-shelf',
    'aw6-pit-floor-metal',
    'aw6-pit-wall-metal',
    'aw5-escalator',
    'aw5-animal-cage',
    's6-floor-marble',
  ]
  return Object.fromEntries(keys.map((k) => [k, t.exists(k)]))
})
push({ kind: 'textures', tex })

await bootPlay(page, 6)
// Position 1: corridor junk + pit (~1340 junk unlock / step)
await scrollTo(page, 1400)
await clearOverlays(page)
const s6a = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const texts = s.children.list
    .filter((c) => c?.type === 'Text' && typeof c.text === 'string')
    .map((c) => c.text)
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return {
    has雜物Label: texts.some((t) => t === '雜物'),
    has扶手: texts.some((t) => /扶手電梯/.test(t)),
    has上層: texts.some((t) => /上層繼續前進/.test(t)),
    has會員: texts.some((t) => /會員中心/.test(t)),
    pit: [...keys].filter((k) => k.includes('pit')),
    props: [...keys].filter((k) => /aw6-(bench|bin|railing|plank)/.test(k)),
  }
})
push({ kind: 'stage6-corridor-probe', ...s6a })
await shot(page, 'stage6-corridor')

// Position 2: escalator bay
await scrollTo(page, 1920)
await clearOverlays(page)
const s6b = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const texts = s.children.list
    .filter((c) => c?.type === 'Text' && typeof c.text === 'string')
    .map((c) => ({ text: c.text, x: c.x, y: c.y }))
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return {
    texts: texts.filter((t) => /扶手|上層|會員|雜物/.test(t.text)),
    hasEscalator: keys.has('aw5-escalator'),
    plantNearEsc: s.children.list.some(
      (c) =>
        c?.texture?.key === 'aw6-plant' &&
        typeof c.x === 'number' &&
        c.x >= 1860 &&
        c.x <= 2100,
    ),
  }
})
push({ kind: 'stage6-escalator-probe', ...s6b })
await shot(page, 'stage6-escalator')

await page.close()
page = await freshPage(browser)
await bootPlay(page, 7)
await scrollTo(page, 450)
await clearOverlays(page)
const s7a = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const texts = s.children.list
    .filter((c) => c?.type === 'Text' && typeof c.text === 'string')
    .map((c) => c.text)
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return {
    sign: texts.find((t) => /森友展銷/.test(t)) ?? null,
    wall: keys.has('aw6-wh-wall'),
    cage: keys.has('aw5-animal-cage'),
    pit: [...keys].filter((k) => k.includes('pit')),
  }
})
push({ kind: 'stage7-entrance-probe', ...s7a })
await shot(page, 'stage7-entrance')

await scrollTo(page, 2400)
await clearOverlays(page)
const s7b = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return {
    shelf: keys.has('aw6-wh-shelf'),
    wall: keys.has('aw6-wh-wall'),
    pit: [...keys].filter((k) => k.includes('pit')),
  }
})
push({ kind: 'stage7-shelves-probe', ...s7b })
await shot(page, 'stage7-shelves')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log('DONE', OUT)
