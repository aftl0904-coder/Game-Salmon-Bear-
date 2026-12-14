/**
 * art-wire-7 QA — MAIN MENU → map/stages/practice.
 * No import('/src'), forceCmd, or destroy scenes.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4741/'
const OUT = 'docs/qa-art-wire-7'
const ART = '/opt/cursor/artifacts/art-wire-7'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  try {
    const canvas = page.locator('#game-root canvas').first()
    if ((await canvas.count()) && (await canvas.isVisible())) {
      await canvas.screenshot({ path: p, type: 'png', timeout: 8000 })
    } else {
      await page.screenshot({ path: p, type: 'png' })
    }
  } catch {
    await page.screenshot({ path: p, type: 'png' })
  }
  fs.copyFileSync(p, path.join(ART, `${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function scenes(page) {
  return page.evaluate(() => {
    const g = window.__SAKE_GAME__
    if (!g) return []
    return g.scene.getScenes(true).map((s) => s.scene.key)
  })
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
}

async function toMenu(page) {
  for (let i = 0; i < 60; i++) {
    const s = await scenes(page)
    if (s.includes('menu')) return true
    await page.keyboard.press('Enter')
    await page.waitForTimeout(280)
    await page.mouse.click(420, 220)
    await page.waitForTimeout(120)
  }
  return false
}

async function openPractice(page) {
  for (let i = 0; i < 30; i++) {
    const s = await scenes(page)
    if (s.includes('practice')) return true
    if (s.includes('menu')) {
      await page.keyboard.press('KeyP')
      await page.waitForTimeout(600)
    } else {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
    }
  }
  return false
}

async function launchPractice(page, id) {
  const ok = await openPractice(page)
  if (!ok) return { ok: false, reason: 'no-practice' }
  const launched = await page.evaluate((want) => {
    const g = window.__SAKE_GAME__
    const sc = g?.scene?.getScene?.('practice')
    if (!sc?.entries) return { ok: false, reason: 'no-entries' }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, reason: 'missing', want }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    void sc.launchSelected?.()
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  await page.waitForTimeout(900)
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(220)
  }
  return launched
}

async function startStageViaMenu(page, stageNo) {
  // Back to menu if needed
  for (let i = 0; i < 20; i++) {
    const s = await scenes(page)
    if (s.includes('menu')) break
    await page.keyboard.press('Escape')
    await page.waitForTimeout(350)
  }
  // Cycle stage picker with ←/→ then Enter to confirm start
  await page.evaluate((stageNo) => {
    const g = window.__SAKE_GAME__
    const menu = g?.scene?.getScene?.('menu')
    if (menu && 'stageSel' in menu) menu.stageSel = stageNo
    menu?.drawStage?.()
  }, stageNo)
  await page.waitForTimeout(200)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  // Possible start dialog / character confirm
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(250)
  }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Loading landscape ─────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(BASE + '?holdLoading=1&nocache=' + Date.now(), {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return !!(t && t.exists('badge-frame-wood') && t.exists('title-s1') && t.exists('mall-bench'))
    },
    null,
    { timeout: 120000 },
  )
  await page.waitForTimeout(600)
  await shot(page, 'loading-landscape')
  const tex = await page.evaluate(() => {
    const t = window.__SAKE_GAME__?.textures
    if (!t) return null
    return {
      'badge-frame-wood': t.exists('badge-frame-wood'),
      'title-s1': t.exists('title-s1'),
      'marker-next': t.exists('marker-next'),
      'mall-bench': t.exists('mall-bench'),
      'quiz-podium': t.exists('quiz-podium'),
      'salmon-whole': t.exists('salmon-whole'),
      'stall-bg': t.exists('stall-bg'),
    }
  })
  push({ kind: 'textures-loading', tex })
  await page.close()
}

// ── Loading portrait ──────────────────────────────────────────────
{
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: { width: 390, height: 844 },
  })
  const page = await ctx.newPage()
  await page.goto(BASE + '?holdLoading=1&nocache=' + Date.now(), {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return !!(t && t.exists('badge-frame-wood') && t.exists('title-s1'))
    },
    null,
    { timeout: 120000 },
  )
  await page.waitForTimeout(600)
  await shot(page, 'loading-portrait')
  await ctx.close()
}

// ── Main flow ─────────────────────────────────────────────────────
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.warn('pageerror', e.message))
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
})
await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
await waitBoot(page)
const menuOk = await toMenu(page)
push({ kind: 'menu', ok: menuOk })
await shot(page, 'main-menu')

// Map markers (stage 2 destination) then force goNext → title splash (timing-sensitive).
for (const [from, to, mapShot, splashShot] of [
  [1, 1, 'map-or-splash-s1', 'title-splash-s1'],
  [1, 2, 'map-markers-s2', 'title-splash-s2'],
]) {
  await page.evaluate(
    ({ from, to }) => {
      const g = window.__SAKE_GAME__
      for (const key of ['play', 'gacha', 'transit', 'bike', 'practice', 'menu', 'worldmap']) {
        try {
          if (g.scene.isActive(key) || g.scene.isSleeping(key)) g.scene.stop(key)
        } catch {}
      }
      g.registry.set('stageNo', to)
      g.scene.start('worldmap', { from, to, next: 'play', pick: false })
    },
    { from, to },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('worldmap'), null, {
    timeout: 15000,
  })
  await page.waitForTimeout(500)
  await shot(page, mapShot)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('worldmap')
    s['goNext']?.()
  })
  await page.waitForTimeout(450)
  await shot(page, splashShot)
  await page.waitForTimeout(2200)
}

// Mall stage 6
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const key of ['play', 'worldmap', 'transit', 'bike']) {
    try {
      if (g.scene.isActive(key) || g.scene.isSleeping(key)) g.scene.stop(key)
    } catch {}
  }
  g.registry.set('playMode', '1p')
  g.registry.set('soloCast', 'boy')
  g.registry.set('difficulty', 'normal')
  g.registry.set('stageNo', 6)
  g.scene.start('play')
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
  timeout: 25000,
})
await page.waitForTimeout(800)
for (let i = 0; i < 20; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
}
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.storyIntro?.destroy?.()
  } catch {}
  s.storyIntro = null
  s.physics?.resume?.()
  s.time.paused = false
  s.started = true
  if (s.boy) {
    s.boy.x = 900
    s.boy.body?.reset?.(900, s.boy.y)
  }
  s.cameras.main.centerOn(900, 170)
})
await page.waitForTimeout(400)
await shot(page, 'mall-signs')

// Night market stage 3
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const key of ['play']) {
    try {
      if (g.scene.isActive(key)) g.scene.stop(key)
    } catch {}
  }
  g.registry.set('stageNo', 3)
  g.scene.start('play')
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
  timeout: 25000,
})
await page.waitForTimeout(600)
for (let i = 0; i < 16; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(60)
}
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.storyIntro?.destroy?.()
  } catch {}
  s.storyIntro = null
  s.physics?.resume?.()
  s.started = true
  if (s.boy) {
    s.boy.x = 760
    s.boy.body?.reset?.(760, s.boy.y)
  }
  s.cameras.main.centerOn(760, 170)
})
await page.waitForTimeout(400)
await shot(page, 'night-market')

// Practice minigames from main menu (KeyP)
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const key of ['play', 'worldmap']) {
    try {
      if (g.scene.isActive(key)) g.scene.stop(key)
    } catch {}
  }
  g.scene.start('menu')
})
await page.waitForTimeout(700)
await toMenu(page)

for (const [id, name] of [
  ['stall-goldfish', 'quiz'],
  ['transit-photo', 'photo'],
  ['stall-sashimi', 'sashimi'],
  ['stall-recipe', 'recipe'],
]) {
  const r = await launchPractice(page, id)
  push({ kind: 'practice', id, ...r })
  await page.waitForTimeout(500)
  await shot(page, name)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}

const finalTex = await page.evaluate(() => {
  const t = window.__SAKE_GAME__?.textures
  if (!t) return null
  const keys = [
    'title-s1',
    'title-s2',
    'title-tbc',
    'marker-cleared',
    'marker-locked',
    'marker-next',
    'mall-signboard-wide',
    'wet-floor-sign',
    'mall-painting',
    'mall-bench',
    'lantern-string',
    'food-cart',
    'cage-empty',
    'junk-pile',
    'quiz-podium',
    'quiz-answer-board',
    'camera-instant',
    'polaroid-bears',
    'salmon-whole',
    'chef-knife',
    'sashimi-plate',
    'ing-rice',
    'badge-frame-wood',
    'sparkle',
    'stall-bg',
  ]
  const out = {}
  for (const k of keys) out[k] = t.exists(k)
  return out
})
push({ kind: 'textures', tex: finalTex })

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log('done', log.filter((x) => x.kind === 'shot').length, 'shots')
