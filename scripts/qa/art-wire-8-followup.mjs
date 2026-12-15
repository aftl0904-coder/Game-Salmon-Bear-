/**
 * art-wire-8 follow-up acceptance — 844×390.
 * Stages 1/3/6 tips; kite/ferry/umbrella/stealth/sashimi mid; mall painting.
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
  return page.evaluate(() => window.__SAKE_GAME__?.scene?.getScenes(true)?.map((s) => s.scene.key) ?? [])
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(() => window.__SAKE_GAME__?.textures?.exists('sign-hanging'), null, {
    timeout: 180000,
  })
}

async function toMenu(page) {
  for (let i = 0; i < 60; i++) {
    if ((await scenes(page)).includes('menu')) return true
    await page.keyboard.press('Enter')
    await page.waitForTimeout(160)
  }
  return false
}

async function hardStop(page, keys = ['play', 'pause', 'practice', 'gacha', 'bike', 'worldmap', 'transit']) {
  await page.evaluate((keys) => {
    const g = window.__SAKE_GAME__
    for (const key of keys) {
      try {
        if (g.scene.isActive(key) || g.scene.isSleeping?.(key)) g.scene.stop(key)
      } catch {
        /* */
      }
    }
  }, keys)
}

async function startPlay(page, stageNo, camX) {
  await hardStop(page)
  await page.evaluate((n) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', n)
    g.scene.start('play')
  }, stageNo)
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, { timeout: 45000 })
  await page.waitForTimeout(600)
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(40)
  }
  await page.evaluate((x) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {
      /* */
    }
    s.storyIntro = null
    s.started = true
    s.physics?.resume?.()
    s.time.paused = false
    s.stallDone = true
    s.coffeeDone = true
    for (const c of [...(s.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 9000) c.destroy?.(true)
      } catch {
        /* */
      }
    }
    if (s.boy) {
      s.boy.x = x
      s.boy.body?.reset?.(x, s.boy.y)
    }
    s.cameras.main.centerOn(x, 170)
    try {
      window.__SAKE_GAME__.scene.stop('pause')
    } catch {
      /* */
    }
  }, camX)
  await page.waitForTimeout(350)
}

async function tipInfo(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const tips = (s.levelTipLabels || []).map((t) => ({
      text: t.text,
      x: Math.round(t.x),
      y: Math.round(t.y),
      color: t.style?.color,
      stroke: t.style?.stroke,
    }))
    const boards = (s.levelTipBoards || []).map((b) => ({
      key: b.texture?.key,
      x: Math.round(b.x),
      y: Math.round(b.y),
      dw: Math.round(b.displayWidth),
      dh: Math.round(b.displayHeight),
    }))
    return { tips, boards, cam: Math.round(s.cameras.main.scrollX) }
  })
}

async function dismissTutorial(page) {
  for (let i = 0; i < 16; i++) {
    const has = await page.evaluate(() => {
      const t = []
      const w = (list) => {
        for (const c of list || []) {
          if (c?.text) t.push(String(c.text))
          if (c?.list) w(c.list)
        }
      }
      for (const s of window.__SAKE_GAME__?.scene?.getScenes(true) || []) w(s.children?.list)
      const j = t.join('|')
      return j.includes('開始') || j.includes('略過')
    })
    if (!has) return
    await page.keyboard.press('Space')
    await page.waitForTimeout(160)
    const box = await page.locator('#game-root canvas').first().boundingBox()
    if (box) await page.mouse.click(box.x + box.width * 0.38, box.y + box.height * 0.82)
    await page.waitForTimeout(80)
  }
}

async function launchPractice(page, id) {
  await hardStop(page)
  await page.evaluate(() => window.__SAKE_GAME__.scene.start('menu'))
  await page.waitForTimeout(400)
  await toMenu(page)
  await page.keyboard.press('KeyP')
  await page.waitForTimeout(700)
  const r = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    if (!sc?.entries) return { ok: false }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, want }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    void sc.launchSelected?.()
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  await page.waitForTimeout(400)
  await dismissTutorial(page)
  await page.waitForTimeout(900)
  return r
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

// Stage tip boards
for (const [stage, cam, name] of [
  [1, 560, 'fu-stage1-tips'],
  [3, 400, 'fu-stage3-tips'],
  [6, 820, 'fu-stage6-tips'],
]) {
  await startPlay(page, stage, cam)
  const info = await tipInfo(page)
  push({ kind: 'tips', stage, ...info })
  await shot(page, name)
}

// Mall painting near shoe/electronics gap
await startPlay(page, 6, 1195)
await shot(page, 'fu-mall-painting')
const paint = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const out = []
  const walk = (list) => {
    for (const c of list || []) {
      if (c?.texture?.key === 'mall-painting') out.push({ x: Math.round(c.x), y: Math.round(c.y), dw: Math.round(c.displayWidth) })
      if (c?.list) walk(c.list)
    }
  }
  walk(s.children?.list)
  return out
})
push({ kind: 'paintings', paint })

// Minigame mids
for (const [id, name] of [
  ['transit-kite', 'fu-kite'],
  ['transit-ferry', 'fu-ferry'],
  ['transit-umbrella', 'fu-umbrella'],
  ['transit-stealth', 'fu-stealth'],
  ['stall-sashimi', 'fu-sashimi'],
]) {
  const r = await launchPractice(page, id)
  push({ kind: 'practice', id, ...r })
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(40)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(40)
    await page.keyboard.press('Space')
    await page.waitForTimeout(50)
  }
  await page.waitForTimeout(400)
  await shot(page, name)
}

await browser.close()
push({ kind: 'done' })
