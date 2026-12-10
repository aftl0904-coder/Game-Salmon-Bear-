/**
 * art-wire-6 ACCEPT-16: before/after shots for Alan's 16 items.
 * Items 1–6 (APPEND #1–2) + a–j (APPEND #4).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47697/'
const OUT = 'docs/qa-art-wire-6/accept16'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(path.join(OUT, 'before'), { recursive: true })
fs.mkdirSync(path.join(OUT, 'after'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

/** Seed before/ from prior QA shots (committed history). */
const BEFORE_MAP = {
  '01-kite': 'docs/qa-art-wire-6/auto-kite.png',
  '02-ferry-scale': 'docs/qa-art-wire-6/append1/ferry.png',
  '03-escalator-wall': 'docs/qa-art-wire-6/append1/escalator.png',
  '04-ferry-feet': 'docs/qa-art-wire-6/append1/ferry.png',
  '05-umbrella-head': 'docs/qa-art-wire-6/auto-umbrella.png',
  '06-umbrella-basket': 'docs/qa-art-wire-6/auto-umbrella.png',
  '07a-junk': 'docs/qa-art-wire-6/stage6-corridor.png',
  '08b-floor-tiles': 'docs/qa-art-wire-6/stage6-corridor.png',
  '09c-mall-pit': 'docs/qa-art-wire-6/pit-stage6-metal.png',
  '10d-escalator-clean': 'docs/qa-art-wire-6/pit-stage6-metal.png',
  '11e-tips': 'docs/qa-art-wire-6/append1/escalator.png',
  '12f-warehouse-wall': 'docs/qa-art-wire-6/stage7-entrance.png',
  '13g-no-slash': 'docs/qa-art-wire-6/append4/stage7-shelves.png',
  '14h-cages': 'docs/qa-art-wire-6/stage7-entrance.png',
  '15i-sign': 'docs/qa-art-wire-6/stage7-entrance.png',
  '16j-warehouse-pit': 'docs/qa-art-wire-6/stage7-shelves.png',
}

for (const [id, src] of Object.entries(BEFORE_MAP)) {
  const dest = path.join(OUT, 'before', `${id}.png`)
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest)
    push({ kind: 'before-seed', id, src, ok: true })
  } else {
    push({ kind: 'before-seed', id, src, ok: false })
  }
}

async function shot(page, id) {
  const p = path.join(OUT, 'after', `${id}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `aw6-accept16-after-${id}.png`))
  push({ kind: 'after', id, size: fs.statSync(p).size })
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
      return !!(t && t.exists('aw6-bench') && t.exists('aw6-wh-wall') && t.exists('aw5-escalator'))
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
  await page.waitForTimeout(900)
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
  for (let i = 0; i < 35; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(35)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 8000) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
  })
  await page.waitForTimeout(500)
}

async function clearOverlays(page) {
  // Esc closes pause if Enter accidentally opened it; never spam Enter mid-stage.
  await page.keyboard.press('Escape')
  await page.waitForTimeout(80)
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const s = g.scene.getScene('play')
    for (const sc of g.scene.getScenes(true)) {
      const k = sc.scene.key
      if (!['play', 'boot', 'hud'].includes(k)) {
        try {
          g.scene.stop(k)
        } catch {}
      }
    }
    // Kill story / dialog / float overlays
    for (const c of [...(s?.children?.list ?? [])]) {
      try {
        const d = c.depth ?? 0
        const t = String(c.text ?? '')
        if (d >= 2000) c.destroy(true)
        // Transient float tips (not permanent mall labels)
        else if (c.type === 'Text' && /見天花|碎石|新機制|弱點/.test(t)) c.destroy(true)
      } catch {}
    }
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
  })
  await page.waitForTimeout(200)
}

/** Place boy on safe footing; center camera on viewX (may differ from boy). */
async function scrollTo(page, viewX, boyX = viewX) {
  await page.evaluate(
    ({ viewX, boyX }) => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const floor = s.laneFloorY ?? s.FLOOR_Y ?? 288
      const y = floor - 2
      const place = (actor) => {
        if (!actor) return
        actor.setPosition?.(boyX, y)
        actor.x = boyX
        actor.y = y
        actor.body?.reset?.(boyX, y)
        actor.body?.setVelocity?.(0, 0)
        actor.setVelocity?.(0, 0)
      }
      place(s.boy)
      place(s.girl)
      place(s.bear)
      // Freeze follow so centerOn sticks for the screenshot
      try {
        s.cameras.main.stopFollow()
      } catch {}
      s.cameras.main.centerOn(viewX, 170)
    },
    { viewX, boyX },
  )
  await page.waitForTimeout(500)
  await page.evaluate((viewX) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    s.cameras.main.centerOn(viewX, 170)
  }, viewX)
  await page.waitForTimeout(200)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

let page = await freshPage(browser)

// --- Transit items 1–6 ---
const TRANSIT = [
  { id: '01-kite', from: 3, to: 4 },
  { id: '02-ferry-scale', from: 4, to: 5 },
  { id: '04-ferry-feet', from: 4, to: 5 },
  { id: '05-umbrella-head', from: 2, to: 3 },
  { id: '06-umbrella-basket', from: 2, to: 3 },
]
for (const leg of TRANSIT) {
  if (page) await page.close()
  page = await freshPage(browser)
  await bootTransit(page, leg.from, leg.to)
  await shot(page, leg.id)
}

// --- Stage 6 items ---
await page.close()
page = await freshPage(browser)
await bootPlay(page, 6)

await scrollTo(page, 1400, 1350)
await clearOverlays(page)
const s6probe = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const texts = s.children.list.filter((c) => c?.type === 'Text').map((c) => c.text)
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  let missing = 0
  for (const o of s.children.list) if (o?.texture?.key === '__MISSING' || o?.texture?.key === '__MISSING__') missing++
  return {
    has雜物: texts.some((t) => t === '雜物'),
    tips: texts.filter((t) => /扶手|上層|會員|維修/.test(String(t))),
    pit: [...keys].filter((k) => k.includes('pit')),
    missing,
  }
})
push({ kind: 'probe-s6-corridor', ...s6probe })
await shot(page, '07a-junk')
await shot(page, '08b-floor-tiles')

// Pit at 1560–1624 — stand left of gap, look at pit center
await scrollTo(page, 1560, 1500)
await clearOverlays(page)
await shot(page, '09c-mall-pit')

// Escalator bay 1860–1980 — stand before ramp so camera sticks
await scrollTo(page, 1920, 1780)
await clearOverlays(page)
// Clear nearby enemies so tip / escalator aren't covered for Claude review
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  for (const e of [...(s.enemies?.getChildren?.() ?? []), ...(s.enemyGroup?.getChildren?.() ?? [])]) {
    try {
      if (Math.abs((e.x ?? 0) - 1920) < 220) e.destroy?.(true)
    } catch {}
  }
  for (const c of [...(s.children?.list ?? [])]) {
    try {
      if (c?.type === 'Text' && /見天花|碎石|新機制/.test(String(c.text ?? ''))) c.destroy(true)
    } catch {}
  }
})
const esc = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const texts = s.children.list
    .filter((c) => c?.type === 'Text')
    .map((c) => ({ text: c.text, x: c.x, y: c.y }))
    .filter((t) => /扶手|上層|會員/.test(String(t.text)))
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return {
    texts,
    hasEsc: keys.has('aw5-escalator'),
    plantOnEsc: s.children.list.some(
      (c) => c?.texture?.key === 'aw6-plant' && c.x >= 1860 && c.x <= 2100,
    ),
  }
})
push({ kind: 'probe-s6-esc', ...esc })
await shot(page, '03-escalator-wall')
await shot(page, '10d-escalator-clean')
await shot(page, '11e-tips')

// --- Stage 7 items ---
await page.close()
page = await freshPage(browser)
await bootPlay(page, 7)
await scrollTo(page, 450, 420)
await clearOverlays(page)
const s7e = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const texts = s.children.list.filter((c) => c?.type === 'Text').map((c) => c.text)
  const keys = new Set()
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  let missing = 0
  for (const o of s.children.list) if (String(o?.texture?.key || '').includes('MISSING')) missing++
  return {
    sign: texts.find((t) => /森友展銷/.test(String(t))) ?? null,
    wall: keys.has('aw6-wh-wall'),
    cage: keys.has('aw5-animal-cage'),
    pit: [...keys].filter((k) => k.includes('pit')),
    missing,
    skyVis: s.palette?.skyImg?.visible ?? null,
  }
})
push({ kind: 'probe-s7-entrance', ...s7e })
await shot(page, '12f-warehouse-wall')
await shot(page, '14h-cages')
await shot(page, '15i-sign')

await scrollTo(page, 2350, 2260)
await clearOverlays(page)
await page.waitForTimeout(900) // allow delayed missing sweep
const s7s = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  // Force another sweep if available
  try {
    s.sweepMissingTextures?.()
  } catch {}
  const keys = new Set()
  let missing = 0
  const missList = []
  const walk = (objs) => {
    for (const o of objs ?? []) {
      if (o?.texture?.key) keys.add(o.texture.key)
      if (String(o?.texture?.key || '').includes('MISSING')) {
        missing++
        missList.push({ x: o.x, y: o.y, d: o.depth, vis: o.visible })
      }
      if (o?.width === 32 && o?.height === 32 && o?.visible !== false && (o?.displayWidth === 32)) {
        missList.push({ x: o.x, y: o.y, d: o.depth, vis: o.visible, maybeSlash: true, key: o.texture?.key })
      }
      if (o?.list) walk(o.list)
    }
  }
  walk(s.children.list)
  return {
    shelf: keys.has('aw6-wh-shelf'),
    wall: keys.has('aw6-wh-wall'),
    pit: [...keys].filter((k) => k.includes('pit')),
    missing,
    missList: missList.slice(0, 12),
  }
})
push({ kind: 'probe-s7-shelves', ...s7s })
await shot(page, '13g-no-slash')
await shot(page, '16j-warehouse-pit')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))

const report = `# art-wire-6 ACCEPT-16（Alan 逐項）

Branch tip after this run — see git hash in Cursor report.

| # | Item | Before | After | Probe notes |
|---|------|--------|-------|-------------|
| 1 | 風箏 kite.png+線 | before/01-kite.png | after/01-kite.png | |
| 2 | 渡輪角色放大 | before/02-ferry-scale.png | after/02-ferry-scale.png | |
| 3 | 電梯貼牆 | before/03-escalator-wall.png | after/03-escalator-wall.png | ${JSON.stringify(esc)} |
| 4 | 渡輪腳底甲板 | before/04-ferry-feet.png | after/04-ferry-feet.png | |
| 5 | 遮喺頭頂 | before/05-umbrella-head.png | after/05-umbrella-head.png | |
| 6 | 拎走啡色籃方塊 | before/06-umbrella-basket.png | after/06-umbrella-basket.png | |
| 7a | 雜物→真圖無字 | before/07a-junk.png | after/07a-junk.png | 雜物=${s6probe.has雜物} |
| 8b | 台階地磚/木板 | before/08b-floor-tiles.png | after/08b-floor-tiles.png | |
| 9c | 商場金屬坑 | before/09c-mall-pit.png | after/09c-mall-pit.png | pit=${s6probe.pit} |
| 10d | 單電梯無盆栽 | before/10d-escalator-clean.png | after/10d-escalator-clean.png | plantOnEsc=${esc.plantOnEsc} |
| 11e | 提示唔重疊 | before/11e-tips.png | after/11e-tips.png | tips=${JSON.stringify(esc.texts)} |
| 12f | 倉庫牆+貨架 | before/12f-warehouse-wall.png | after/12f-warehouse-wall.png | wall=${s7e.wall} skyVis=${s7e.skyVis} |
| 13g | 無斜線方塊 | before/13g-no-slash.png | after/13g-no-slash.png | missing=${s7s.missing} |
| 14h | Manus 籠 | before/14h-cages.png | after/14h-cages.png | cage=${s7e.cage} |
| 15i | 招牌完整 | before/15i-sign.png | after/15i-sign.png | sign=${s7e.sign} |
| 16j | 倉庫金屬坑 | before/16j-warehouse-pit.png | after/16j-warehouse-pit.png | pit=${s7s.pit} |

鐵則：無程式畫方塊、無重疊字、無浮空角色。
`
fs.writeFileSync(path.join(OUT, 'REPORT.md'), report)
await browser.close()
console.log('DONE', OUT)
