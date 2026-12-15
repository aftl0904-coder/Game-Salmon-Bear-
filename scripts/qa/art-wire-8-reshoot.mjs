/**
 * art-wire-8 reshoot — shop / signs / shake mid / gacha / cage-chase (844×390).
 * Avoid Enter after play starts (opens pause). No import('/src') / forceCmd.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47848/'
const OUT = 'docs/qa-art-wire-8'
const ART = '/opt/cursor/artifacts/art-wire-8'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const push = (r) => console.log(JSON.stringify(r))

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if ((await canvas.count()) && (await canvas.isVisible())) {
    await canvas.screenshot({ path: p, type: 'png', timeout: 8000 })
  } else {
    await page.screenshot({ path: p, type: 'png' })
  }
  fs.copyFileSync(p, path.join(ART, `${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function scenes(page) {
  return page.evaluate(() =>
    window.__SAKE_GAME__?.scene?.getScenes(true)?.map((s) => s.scene.key) ?? [],
  )
}

async function clearPause(page) {
  for (let i = 0; i < 6; i++) {
    const s = await scenes(page)
    if (!s.includes('pause')) return
    await page.evaluate(() => {
      const p = window.__SAKE_GAME__?.scene?.getScene?.('pause')
      try {
        p?.scene?.stop?.('pause')
        window.__SAKE_GAME__?.scene?.stop?.('pause')
      } catch {
        /* */
      }
    })
    await page.waitForTimeout(200)
  }
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => window.__SAKE_GAME__?.textures?.exists('sign-warning'),
    null,
    { timeout: 180000 },
  )
}

async function toMenu(page) {
  for (let i = 0; i < 60; i++) {
    const s = await scenes(page)
    if (s.includes('menu') && !s.includes('practice')) return true
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
  }
  return false
}

async function hardMenu(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const key of ['play', 'gacha', 'bike', 'practice', 'worldmap', 'transit', 'pause', 'UIScene']) {
      try {
        if (key !== 'UIScene' && (g.scene.isActive(key) || g.scene.isSleeping?.(key))) g.scene.stop(key)
      } catch {
        /* */
      }
    }
    g.registry.remove('practiceReturn')
    g.scene.start('menu')
  })
  await page.waitForTimeout(500)
  await toMenu(page)
}

async function dismissTutorialOnly(page) {
  // Tap / Space through tutorial pages; stop once practice.playing and no「開始」.
  for (let i = 0; i < 14; i++) {
    const state = await page.evaluate(() => {
      const texts = []
      const walk = (list) => {
        for (const c of list || []) {
          if (c?.text) texts.push(String(c.text))
          if (c?.list) walk(c.list)
        }
      }
      for (const sc of window.__SAKE_GAME__?.scene?.getScenes(true) || []) walk(sc.children?.list)
      const joined = texts.join('|')
      return {
        hasStart: joined.includes('開始'),
        hasSkip: joined.includes('略過'),
        scenes: window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
      }
    })
    if (!state.hasStart && !state.hasSkip) return state
    await page.keyboard.press('Space')
    await page.waitForTimeout(220)
  }
  return null
}

async function launchPractice(page, id) {
  await hardMenu(page)
  await page.keyboard.press('KeyP')
  await page.waitForTimeout(700)
  const launched = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    if (!sc?.entries) return { ok: false, reason: 'no-practice' }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, reason: 'missing', want }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    void sc.launchSelected?.()
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  await page.waitForTimeout(500)
  await dismissTutorialOnly(page)
  await page.waitForTimeout(1000)
  await clearPause(page)
  return launched
}

async function startPlayClean(page, stageNo, camX) {
  await page.evaluate(
    ({ stageNo, camX }) => {
      const g = window.__SAKE_GAME__
      for (const key of ['play', 'pause', 'practice', 'gacha', 'bike', 'worldmap']) {
        try {
          if (g.scene.isActive(key) || g.scene.isSleeping?.(key)) g.scene.stop(key)
        } catch {
          /* */
        }
      }
      g.registry.set('playMode', '1p')
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', stageNo)
      g.scene.start('play')
    },
    { stageNo, camX },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 45000,
  })
  await page.waitForTimeout(600)
  // Skip intro with Space only (Enter can open pause later).
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(60)
  }
  await page.evaluate((x) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {
      /* */
    }
    s.storyIntro = null
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
    if (s.boy) {
      s.boy.x = x
      s.boy.body?.reset?.(x, s.boy.y)
    }
    s.cameras.main.centerOn(x, 170)
  }, camX)
  await clearPause(page)
  await page.waitForTimeout(300)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})
const ctx = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 1,
  hasTouch: true,
})
const page = await ctx.newPage()
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
})
await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
await waitBoot(page)
await toMenu(page)

// A9 mid shake
{
  const r = await launchPractice(page, 'stall-shake')
  push({ kind: 'practice', id: 'stall-shake', ...r })
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(80)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(80)
  }
  await clearPause(page)
  await shot(page, 'a9-shake')
}

// C shop — stage 5 so charm shows; no Escape/Enter
{
  await startPlayClean(page, 5, 200)
  const shopOk = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    if (typeof s.openGearShop !== 'function') return { ok: false }
    s.openGearShop()
    return { ok: true }
  })
  push({ kind: 'shop', ...shopOk })
  await page.waitForTimeout(500)
  await clearPause(page)
  await shot(page, 'c-shop')
}

// D/E stage1 near pit tip + warning
{
  await startPlayClean(page, 1, 620)
  await clearPause(page)
  await shot(page, 'd-e-stage1-signs')
}

// D/E stage6 tip + pit warning (pit at 1560; tip at 800 — two cams)
{
  await startPlayClean(page, 6, 820)
  await clearPause(page)
  await shot(page, 'd-e-stage6-signs')
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    if (s.boy) {
      s.boy.x = 1520
      s.boy.body?.reset?.(1520, s.boy.y)
    }
    s.cameras.main.centerOn(1520, 170)
  })
  await clearPause(page)
  await shot(page, 'd-e-stage6-pit-warning')
}

// F gacha
{
  const r = await launchPractice(page, 'gacha')
  push({ kind: 'practice', id: 'gacha', ...r })
  await page.waitForTimeout(800)
  const keys = await scenes(page)
  push({ kind: 'gacha-scenes', keys })
  await clearPause(page)
  await shot(page, 'f-gacha')
}

// F bike cage chase
{
  const r = await launchPractice(page, 'bike-cage-chase')
  push({ kind: 'practice', id: 'bike-cage-chase', ...r })
  await page.waitForTimeout(1500)
  const keys = await scenes(page)
  const texts = await page.evaluate(() => {
    const out = []
    const walk = (list) => {
      for (const c of list || []) {
        if (c?.text) out.push(String(c.text))
        if (c?.list) walk(c.list)
      }
    }
    for (const sc of window.__SAKE_GAME__?.scene?.getScenes(true) || []) walk(sc.children?.list)
    return out.slice(0, 16)
  })
  push({ kind: 'chase-check', keys, texts })
  await clearPause(page)
  await shot(page, 'f-bike-cage-chase')
}

await browser.close()
push({ kind: 'done' })
