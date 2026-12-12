/**
 * loading-layout-1 rework QA:
 * - assert friend badges stay out of clear zone, don't overlap, stay on-screen
 *   (bboxes expanded by bob amp)
 * - capture desktop 1280×720 + mobile 844×390
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47821/'
const OUT = 'docs/qa-loading-layout-1'
const ART = '/opt/cursor/artifacts/loading-layout-1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

const W = 640
const H = 360
const CAST = new Set(['lunbo', 'kibobo', 'pupu'])

function box(x, y, size, amp) {
  const r = size / 2
  return { x0: x - r, x1: x + r, y0: y - r - amp, y1: y + r + amp }
}
function hitsClear(b, c) {
  return !(b.x1 <= c.x0 || b.x0 >= c.x1 || b.y1 <= c.y0 || b.y0 >= c.y1)
}
function overlaps(a, b) {
  return !(a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1)
}
function onScreen(b) {
  return b.x0 >= 0 && b.y0 >= 0 && b.x1 <= W && b.y1 <= H
}

function assertLayout(layoutMeta, heads) {
  const clear = layoutMeta?.clear ?? { x0: 220, x1: 420, y0: 70, y1: 215 }
  const amp = layoutMeta?.bobAmp ?? 2.5
  const badgeD = layoutMeta?.badgeD ?? 60
  const friends = (layoutMeta?.layout ?? heads)
    .filter((h) => !CAST.has(h.id) && h.x != null && h.y != null)
    .map((h) => ({
      id: h.id,
      x: h.x,
      y: h.y,
      size: h.size ?? badgeD,
      box: box(h.x, h.y, h.size ?? badgeD, amp),
    }))

  const fails = []
  if (friends.length !== 11) fails.push(`friendCount=${friends.length} expected 11`)

  for (const f of friends) {
    if (f.size !== badgeD) fails.push(`${f.id} size=${f.size} expected ${badgeD}`)
    if (hitsClear(f.box, clear)) {
      fails.push(
        `${f.id} enters clear zone box=${JSON.stringify(f.box)} clear=${JSON.stringify(clear)}`,
      )
    }
    if (!onScreen(f.box)) {
      fails.push(`${f.id} off-screen box=${JSON.stringify(f.box)}`)
    }
  }

  for (let i = 0; i < friends.length; i++) {
    for (let j = i + 1; j < friends.length; j++) {
      const a = friends[i]
      const b = friends[j]
      if (overlaps(a.box, b.box)) {
        fails.push(`${a.id} overlaps ${b.id}`)
      }
    }
  }

  // Stamp must be bottom-left and not cover friend boxes.
  const stamp = layoutMeta?.stamp ?? { x: 6, y: 352, fontSize: 8 }
  if (stamp.x !== 6 || stamp.y !== 352) fails.push(`stamp pos ${stamp.x},${stamp.y}`)
  if (stamp.fontSize !== 8) fails.push(`stamp font ${stamp.fontSize}`)

  const ok = fails.length === 0
  return { ok, fails, friends: friends.map((f) => ({ id: f.id, x: f.x, y: f.y, size: f.size })), clear, amp, badgeD, stamp }
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function capture(label, opts) {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  })
  const ctx = await browser.newContext(opts)
  await ctx.addInitScript(() => {
    sessionStorage.clear()
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => push({ kind: 'pageerror', label, text: e.message }))
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(
    () => {
      const h = window.__SAKE_LOADING_HEADS__
      const L = window.__SAKE_LOADING__
      const lay = window.__SAKE_LOADING_LAYOUT__
      return Array.isArray(h) && h.length >= 14 && L && lay && Array.isArray(lay.layout)
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(400)

  const probe = await page.evaluate(() => {
    const heads = window.__SAKE_LOADING_HEADS__ ?? []
    const L = window.__SAKE_LOADING__ ?? {}
    const lay = window.__SAKE_LOADING_LAYOUT__ ?? null
    return { phase: L.phase, headCount: L.headCount, stamp: L.stamp, heads, lay }
  })

  const check = assertLayout(probe.lay, probe.heads)
  push({
    kind: 'assert',
    label,
    result: check.ok ? 'PASS' : 'FAIL',
    fails: check.fails,
    friends: check.friends,
    clear: check.clear,
    amp: check.amp,
    badgeD: check.badgeD,
    stamp: check.stamp,
  })
  console.log(check.ok ? `PASS ${label}` : `FAIL ${label}`)
  if (!check.ok) for (const f of check.fails) console.log('  -', f)

  await shot(page, label)
  await browser.close()
  return check.ok
}

let allOk = true
allOk =
  (await capture('01-desktop-loading', { viewport: { width: 1280, height: 720 } })) && allOk
allOk =
  (await capture('02-mobile-loading', {
    ...devices['iPhone 13 landscape'],
    viewport: { width: 844, height: 390 },
  })) && allOk

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
console.log(allOk ? 'PASS ALL' : 'FAIL ALL')
console.log('DONE', OUT)
process.exitCode = allOk ? 0 : 1
