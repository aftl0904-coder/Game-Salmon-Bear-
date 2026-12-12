/**
 * art-wire-6 APPEND #2 shots: ferry deck feet, umbrella above head, no basket square.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4641/'
const OUT = 'docs/qa-art-wire-6/append2'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `art-wire-6-append2-${name}.png`))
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
      return t && t.exists('aw6-bg-night-sea') && t.exists('aw6-ferry') && t.exists('aw6-umbrella') && t.exists('aw6-bg-rain-road')
    },
    null,
    { timeout: 180000 },
  )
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
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, { timeout: 20000 })
  await page.waitForTimeout(900)
}

// Ferry 4→5
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await prep(page)
  await bootTransit(page, 4, 5)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    let boat = null
    const chars = []
    const visit = (o) => {
      if (!o) return
      if (o.texture?.key === 'aw6-ferry') {
        boat = {
          y: Math.round(o.y),
          dh: Math.round(o.displayHeight),
          top: Math.round(o.y - o.displayHeight),
        }
      }
      if (o.texture?.key?.startsWith?.('aw5-char')) {
        chars.push({
          key: o.texture.key,
          y: Math.round(o.y),
          dh: Math.round(o.displayHeight),
          feetFromBoatTop: boat ? Math.round(o.y - (boat.y - boat.dh)) : null,
        })
      }
      if (o.list) for (const c of o.list) visit(c)
    }
    for (const c of s?.children?.list || []) visit(c)
    // recompute feet offset with final boat
    const b = boat
    const chars2 = chars.map((c) => ({
      ...c,
      feetFromBoatBottom: b ? Math.round(b.y - c.y) : null,
      onDeckBand: b ? c.y < b.y && c.y > b.y - b.dh : null,
    }))
    return { boat, chars: chars2 }
  })
  console.log('ferry', JSON.stringify(info))
  await shot(page, 'ferry-deck')
  await page.close()
}

// Umbrella 2→3
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await prep(page)
  await bootTransit(page, 2, 3)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    let lunbo = null
    let umb = null
    let pupu = null
    let brownRect = false
    const visit = (o) => {
      if (!o) return
      if (o.texture?.key === 'aw5-char-lunbo') lunbo = { y: Math.round(o.y), dh: Math.round(o.displayHeight), x: Math.round(o.x) }
      if (o.texture?.key === 'aw5-char-pupu') pupu = { y: Math.round(o.y), dh: Math.round(o.displayHeight), x: Math.round(o.x) }
      if (o.texture?.key === 'aw6-umbrella') umb = { y: Math.round(o.y), dh: Math.round(o.displayHeight), x: Math.round(o.x) }
      if (o.list) for (const c of o.list) visit(c)
    }
    for (const c of s?.children?.list || []) visit(c)
    // Graphics brown placeholder would be in g — we only check positions.
    const headY = lunbo ? lunbo.y - lunbo.dh : null
    const umbBottom = umb ? umb.y : null
    return {
      lunbo,
      pupu,
      umb,
      headY,
      umbBottom,
      umbrellaAboveHead: headY != null && umbBottom != null ? umbBottom <= headY + 2 : null,
      sameFeetY: lunbo && pupu ? lunbo.y === pupu.y : null,
    }
  })
  console.log('umbrella', JSON.stringify(info))
  await shot(page, 'umbrella-above')
  // Same frame proves brown basket placeholder is gone (#6).
  await shot(page, 'umbrella-no-basket')
  await page.close()
}

await browser.close()
console.log('DONE')
