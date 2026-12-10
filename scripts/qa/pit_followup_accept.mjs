/**
 * Follow-up for failed computerUse pit QA: Playwright E1/E2/F1/G1.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47697/'
const OUT = 'docs/qa-art-wire-6/pit-followup'
const ART = '/opt/cursor/artifacts/pit-followup'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}
push({ kind: 'start', BASE, t: Date.now() })

async function fresh(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  push({ kind: 'goto' })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  push({ kind: 'booted' })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return !!(t && t.exists('aw6-pit-wall-dirt') && t.exists('aw6-pit-wall-metal'))
    },
    null,
    { timeout: 90000 },
  )
  push({ kind: 'textures-ready' })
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
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(30)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 2000) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
  })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
}

async function view(page, viewX, boyX) {
  await page.evaluate(
    ({ viewX, boyX }) => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const y = 286
      for (const a of [s.boy, s.girl, s.bear]) {
        if (!a) continue
        a.x = boyX
        a.y = y
        a.body?.reset?.(boyX, y)
        a.body?.setVelocity?.(0, 0)
      }
      try {
        s.cameras.main.stopFollow()
      } catch {}
      s.cameras.main.centerOn(viewX, 170)
    },
    { viewX, boyX },
  )
  await page.waitForTimeout(450)
}

async function probePits(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const keys = new Set()
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.texture?.key) keys.add(o.texture.key)
        if (o?.list) walk(o.list)
      }
    }
    walk(s.children.list)
    const pit = [...keys].filter((k) => k.includes('pit'))
    let missing = 0
    for (const o of s.children.list) if (String(o?.texture?.key || '').includes('MISSING')) missing++
    const tex = window.__SAKE_GAME__.textures
    return {
      pit,
      missing,
      hasDirtWall: tex.exists('aw6-pit-wall-dirt'),
      hasDirtFloor: tex.exists('aw6-pit-floor-dirt'),
      hasMetalWall: tex.exists('aw6-pit-wall-metal'),
      hasMetalFloor: tex.exists('aw6-pit-floor-metal'),
      hasBench: tex.exists('aw6-bench'),
      stageNo: s.stageNo,
    }
  })
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
push({ kind: 'browser-launched' })

try {
  let page = await fresh(browser)

  // E1 Stage 1 dirt pit ~700
  await bootPlay(page, 1)
  await view(page, 700, 640)
  const e1 = await probePits(page)
  const e1pass =
    e1.pit.includes('aw6-pit-wall-dirt') && e1.pit.includes('aw6-pit-floor-dirt') && e1.missing === 0
  push({ kind: 'E1-stage1-dirt', pass: e1pass, ...e1 })
  await shot(page, 'E1-stage1-dirt-pit')

  // E2 Stage 6 metal pit at 1560
  await page.close()
  page = await fresh(browser)
  await bootPlay(page, 6)
  await view(page, 1560, 1500)
  const e2 = await probePits(page)
  const e2pass =
    e2.pit.includes('aw6-pit-wall-metal') &&
    e2.pit.includes('aw6-pit-floor-metal') &&
    e2.missing === 0
  push({ kind: 'E2-stage6-metal', pass: e2pass, ...e2 })
  await shot(page, 'E2-stage6-metal-pit')

  // F1 extreme mash
  const keys = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'KeyZ',
    'KeyX',
    'Space',
    'KeyA',
    'KeyD',
    'KeyW',
    'KeyG',
    'KeyF',
  ]
  for (let i = 0; i < 60; i++) {
    await page.keyboard.down(keys[i % keys.length])
    await page.waitForTimeout(15)
    await page.keyboard.up(keys[i % keys.length])
  }
  await page.waitForTimeout(300)
  const stillPlay = await page.evaluate(() => window.__SAKE_GAME__?.scene?.isActive('play'))
  push({ kind: 'F1-extreme', pass: !!stillPlay, stillPlay })
  await shot(page, 'F1-extreme-after')

  // G1 restart + bench
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.registry.set('stageNo', 6)
    g.scene.start('play')
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 25000,
  })
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(25)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 2000) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
  })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const g1 = await probePits(page)
  const g1pass = g1.hasBench && g1.missing === 0 && g1.pit.includes('aw6-pit-wall-metal')
  push({ kind: 'G1-restart-bench', pass: g1pass, ...g1 })
  await shot(page, 'G1-restart-s6')
} catch (e) {
  push({ kind: 'FATAL', pass: false, error: String(e?.message || e) })
} finally {
  await browser.close().catch(() => {})
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
const fails = log.filter((r) => r.pass === false)
push({ kind: 'SUMMARY', pass: fails.length === 0, fails: fails.map((f) => f.kind) })
console.log('DONE', OUT)
