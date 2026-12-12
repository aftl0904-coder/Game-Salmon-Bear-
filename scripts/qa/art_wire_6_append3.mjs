/**
 * art-wire-6 APPEND #3: five auto cutscenes with ~90px heroes.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4641/'
const OUT = 'docs/qa-art-wire-6/append3'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const LEGS = [
  { name: 'umbrella', from: 2, to: 3 },
  { name: 'kite', from: 3, to: 4 },
  { name: 'ferry', from: 4, to: 5 },
  { name: 'stealth', from: 7, to: 8 },
  { name: 'coffee', from: 8, to: 9 },
]

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `art-wire-6-append3-${name}.png`))
  console.log('shot', name, fs.statSync(p).size)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})

for (const leg of LEGS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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
      return t && t.exists('aw5-char-lunbo') && t.exists('aw6-ferry') && t.exists('aw6-umbrella')
    },
    null,
    { timeout: 180000 },
  )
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
    { from: leg.from, to: leg.to },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, { timeout: 20000 })
  await page.waitForTimeout(1000)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const chars = []
    const visit = (o) => {
      if (!o) return
      if (o.texture?.key?.startsWith?.('aw5-char')) {
        chars.push({
          key: o.texture.key,
          y: Math.round(o.y),
          dh: Math.round(o.displayHeight),
          x: Math.round(o.x),
        })
      }
      if (o.list) for (const c of o.list) visit(c)
    }
    for (const c of s?.children?.list || []) visit(c)
    return { chars, gameH: 360 }
  })
  console.log(leg.name, JSON.stringify(info))
  await shot(page, leg.name)
  await page.close()
}

await browser.close()
console.log('DONE')
