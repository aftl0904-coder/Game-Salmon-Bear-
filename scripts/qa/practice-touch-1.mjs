/**
 * practice-touch-1 — CDP touch only, viewport 844×390.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-practice-touch-1'
fs.mkdirSync(OUT, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  push({ kind: 'shot', id, path: p, size: fs.statSync(p).size })
}

async function canvasPoint(page, gx, gy) {
  const box = await page.locator('#game-root canvas').first().boundingBox()
  if (!box) throw new Error('no canvas')
  return {
    x: box.x + (box.width * gx) / 640,
    y: box.y + (box.height * gy) / 360,
  }
}

async function touchTap(cdp, page, gx, gy) {
  const { x, y } = await canvasPoint(page, gx, gy)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 0 }],
  })
  await page.waitForTimeout(40)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function touchDrag(cdp, page, gx0, gy0, gx1, gy1, steps = 10) {
  const p0 = await canvasPoint(page, gx0, gy0)
  const p1 = await canvasPoint(page, gx1, gy1)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: p0.x, y: p0.y, id: 0 }],
  })
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const x = p0.x + (p1.x - p0.x) * t
    const y = p0.y + (p1.y - p0.y) * t
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y, id: 0 }],
    })
    await page.waitForTimeout(24)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function bootToMenu(page) {
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
  for (let i = 0; i < 60; i++) {
    const scene = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((s) => s.scene.key),
    )
    if (scene?.includes('menu')) return true
    await page.keyboard.press('Enter')
    await page.waitForTimeout(350)
    await page.mouse.click(420, 200)
    await page.waitForTimeout(150)
  }
  return false
}

async function openPractice(page) {
  await page.keyboard.press('KeyP')
  await page.waitForTimeout(700)
  return page.evaluate(() =>
    window.__SAKE_GAME__?.scene?.getScenes(true)?.some((s) => s.scene.key === 'practice'),
  )
}

async function practiceState(page) {
  return page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    if (!sc) return null
    const entry = sc.entries?.[sc.cursor]
    return {
      playing: !!sc.playing,
      cursor: sc.cursor,
      scroll: sc.scroll,
      name: entry?.name ?? null,
      id: entry?.id ?? null,
    }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const ctx = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
  hasTouch: true,
})
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)

const menuOk = await bootToMenu(page)
push({ kind: 'boot-menu', ok: menuOk })
await shot(page, 'list-before-tap')

const practiceOk = await openPractice(page)
push({ kind: 'open-practice', ok: practiceOk })

const tiltGy = 68 + 7 * 28
await touchTap(cdp, page, 100, tiltGy)
await page.waitForTimeout(900)
const afterTap = await practiceState(page)
const tapPass = afterTap?.playing && afterTap?.id === 'stall-tilt'
push({ kind: 'tap-tilt', pass: tapPass, afterTap })
await shot(page, 'tilt-started')

await page.evaluate(() => {
  const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
  if (sc?.playing) {
    sc.playing = false
    sc.scene.restart()
  }
})
await page.waitForTimeout(600)

const scroll0 = (await practiceState(page))?.scroll ?? 0
await touchDrag(cdp, page, 300, 220, 300, 120)
await page.waitForTimeout(400)
const afterDrag = await practiceState(page)
const dragPass = !afterDrag?.playing && (afterDrag?.scroll ?? 0) > scroll0
push({ kind: 'drag-scroll', pass: dragPass, scroll0, afterDrag })
await shot(page, 'list-after-drag')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ log, tapPass, dragPass }, null, 2))
await browser.close()
if (!tapPass || !dragPass) process.exit(1)
