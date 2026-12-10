/**
 * art-wire-6 APPEND #1 shots: kite art, ferry scale, escalator wall placement.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4641/'
const OUT = 'docs/qa-art-wire-6/append1'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `art-wire-6-append1-${name}.png`))
  console.log('shot', name, fs.statSync(p).size)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})

async function prep(page) {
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
      return t && t.exists('aw6-bg-coast') && t.exists('aw6-ferry') && (t.exists('mg-kite') || t.exists('aw5-escalator'))
    },
    null,
    { timeout: 180000 },
  )
}

// Kite transit
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await prep(page)
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', 4)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('transit', { from: 3, to: 4 })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, { timeout: 20000 })
  await page.waitForTimeout(900)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const keys = new Set()
    const visit = (o) => {
      if (!o) return
      if (o.texture?.key) keys.add(o.texture.key)
      if (o.list) for (const c of o.list) visit(c)
    }
    for (const c of s?.children?.list || []) visit(c)
    return {
      hasMgKite: keys.has('mg-kite'),
      hasAnim: window.__SAKE_GAME__.anims.exists('aw6-auto-kite'),
      keys: [...keys].filter((k) => /kite|taxi|coast|pupu|char/i.test(k)),
    }
  })
  console.log('kite', info)
  await shot(page, 'kite')
  await page.close()
}

// Ferry transit
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await prep(page)
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', 5)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('transit', { from: 4, to: 5 })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, { timeout: 20000 })
  await page.waitForTimeout(900)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const chars = []
    const visit = (o) => {
      if (!o) return
      if (o.texture?.key?.startsWith?.('aw5-char')) {
        chars.push({ key: o.texture.key, dh: Math.round(o.displayHeight), y: Math.round(o.y) })
      }
      if (o.list) for (const c of o.list) visit(c)
    }
    for (const c of s?.children?.list || []) visit(c)
    let boat = null
    const visit2 = (o) => {
      if (!o) return
      if (o.texture?.key === 'aw6-ferry') boat = { dh: Math.round(o.displayHeight), y: Math.round(o.y) }
      if (o.list) for (const c of o.list) visit2(c)
    }
    for (const c of s?.children?.list || []) visit2(c)
    return { boat, chars }
  })
  console.log('ferry', info)
  await shot(page, 'ferry')
  await page.close()
}

// Escalator stage 6 — clear overlays AFTER scroll (stall tutorials spawn on proximity)
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await prep(page)
  await page.waitForFunction(() => window.__SAKE_GAME__.textures.exists('aw5-escalator'), null, { timeout: 60000 }).catch(() => {})
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', 6)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, { timeout: 25000 })
  // Dismiss intro without Space (Space opens stall tutorials).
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
  // Park boy left of escalator so shops stay visible; camera on escalator bay.
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    if (s.boy) {
      s.boy.x = 1780
      s.boy.body?.reset?.(1780, s.boy.y)
    }
    s.cameras.main.centerOn(1920, 170)
  })
  await page.waitForTimeout(400)
  // Clear stall tutorials only (do not wipe mall props / signs at depth 800–9999).
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const s = g.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const sc of g.scene.getScenes(true)) {
      if (!['play', 'boot', 'hud'].includes(sc.scene.key)) {
        try {
          g.scene.stop(sc.scene.key)
        } catch {}
      }
    }
    for (const c of [...(s?.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
  })
  await page.waitForTimeout(250)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const esc = []
    const visit = (o) => {
      if (!o) return
      if (o.texture?.key === 'aw5-escalator') {
        esc.push({
          x: Math.round(o.x),
          y: Math.round(o.y),
          dw: Math.round(o.displayWidth),
          dh: Math.round(o.displayHeight),
          angle: Math.round(o.angle || 0),
          originX: o.originX,
          originY: o.originY,
          depth: o.depth,
          parentDepth: o.parentContainer?.depth ?? null,
        })
      }
      if (o.list) for (const c of o.list) visit(c)
    }
    for (const c of s.children.list || []) visit(c)
    return { esc, ESCALATOR: { x0: 1860, x1: 1980 } }
  })
  console.log('escalator', info)
  await shot(page, 'escalator')
  await page.close()
}

await browser.close()
console.log('DONE')
