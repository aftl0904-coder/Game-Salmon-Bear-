/**
 * bike-climb-1: desktop + mobile (844×390) in-progress screenshots.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const OUT = path.join(ROOT, 'docs/qa-bike-climb-1')
const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4741/'

fs.mkdirSync(OUT, { recursive: true })

async function canvasShot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (!b64) throw new Error('no canvas')
  fs.writeFileSync(p, Buffer.from(b64.replace(/^data:image\/png;base64,/, ''), 'base64'))
  return p
}

async function bootTransit(page) {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', 2)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('transit', { from: 1, to: 2 })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, { timeout: 25000 })
  await page.waitForTimeout(500)
  for (const key of ['Space', 'Enter', 'Space']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(350)
  }
  await page.waitForFunction(
    () => {
      const texts = []
      const scan = (objs) => {
        for (const c of objs ?? []) {
          if (c?.type === 'Text' && c.text) texts.push(String(c.text))
          if (c?.list) scan(c.list)
        }
      }
      const s = window.__SAKE_GAME__?.scene?.getScene('transit')
      scan(s?.children?.list)
      return texts.some((t) => t.includes('單車上斜')) && texts.some((t) => t.includes('成功'))
    },
    null,
    { timeout: 45000 },
  )
}

async function runViewport(browser, viewport, name) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
  await bootTransit(page)
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(80)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(120)
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(200)
  const shotPath = await canvasShot(page, name)
  const tex = await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(g?.scene?.getScene('transit')?.children?.list)
    return {
      primary: g?.textures?.exists?.('m2-bike-bg'),
      fallback: g?.textures?.exists?.('aw4-bike-bg'),
      hasTitle: texts.some((t) => t.includes('單車上斜')),
      hasProgress: texts.some((t) => t.includes('成功')),
      sample: texts.slice(0, 12),
    }
  })
  await page.close()
  return { shotPath, size: fs.statSync(shotPath).size, tex }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const results = []
try {
  results.push({ vp: 'desktop', ...(await runViewport(browser, { width: 1280, height: 720 }, 'desktop-bike-climb')) })
  results.push({ vp: 'mobile', ...(await runViewport(browser, { width: 844, height: 390 }, 'mobile-bike-climb')) })
} finally {
  await browser.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
console.log(JSON.stringify(results, null, 2))