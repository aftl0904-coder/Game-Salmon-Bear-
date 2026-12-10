/**
 * art-inventory: screenshot pass cover → stages 1–10 → minis → ending → gallery/guide/sticker.
 * Docs only — does not modify game code.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/art-inventory'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, 'shots', `${name}.png`)
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `art-inv-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
  return p
}

async function fresh(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-c3-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
  await page.waitForFunction(
    () => window.__SAKE_GAME__?.textures?.exists?.('aw5-floor-mall') || window.__SAKE_GAME__?.scene?.getScenes?.(true)?.length,
    null,
    { timeout: 120000 },
  )
  // wait until past boot into studio/logo/menu
  for (let i = 0; i < 60; i++) {
    const keys = await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
    )
    if (keys.some((k) => ['logo', 'menu', 'difficulty', 'studio'].includes(k))) break
    await page.waitForTimeout(500)
  }
  return page
}

async function dismissOverlays(page) {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(40)
  }
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) {
      try {
        s.storyIntro?.destroy?.()
      } catch {}
      s.storyIntro = null
      s.paused = false
      s.physics?.resume?.()
      s.time.paused = false
      if ('started' in s) s.started = true
      for (const c of [...(s.children?.list || [])]) {
        try {
          const txt =
            (c.text || '') +
            (c.list?.map?.((x) => x.text || '').join('') || '')
          if (/暫停|繼續|重新開始|開始|略過|搶答|操作 \(鍵盤\)/.test(txt) && (c.depth ?? 0) >= 100) {
            c.parentContainer?.destroy?.(true)
            c.destroy?.(true)
          }
          if ((c.depth ?? 0) >= 15000) c.destroy(true)
        } catch {}
      }
    }
  })
}

async function bootPlay(page, stageNo, x) {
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
  await dismissOverlays(page)
  await page.waitForTimeout(400)
  if (x != null) {
    await page.evaluate((x) => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      if (s?.boy) {
        s.boy.x = x
        s.boy.body?.reset?.(x, s.boy.y)
      }
      s.cameras.main.centerOn(x, 170)
    }, x)
    await page.waitForTimeout(350)
  }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

let page = await fresh(browser)

// Cover / logo / menu
{
  const keys = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  push({ kind: 'boot-scenes', keys })
  // force logo
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('logo')
  })
  await page.waitForTimeout(900)
  await shot(page, 'cover-logo')

  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('menu')
  })
  await page.waitForTimeout(800)
  await shot(page, 'main-menu')

  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('worldmap', { from: 1, to: 1, next: 'play', pick: true })
  })
  await page.waitForTimeout(1000)
  await shot(page, 'world-map')
}

// Stages 1–10 representative frames
const STAGES = [
  { n: 1, name: 'stage1', x: 600 },
  { n: 2, name: 'stage2', x: 800 },
  { n: 3, name: 'stage3', x: 700 },
  { n: 4, name: 'stage4-cranes', x: 900 },
  { n: 5, name: 'stage5', x: 800 },
  { n: 6, name: 'stage6-junk', x: 1400 },
  { n: 7, name: 'stage7-shelves', x: 2200 },
  { n: 8, name: 'stage8', x: 1200 },
  { n: 9, name: 'stage9', x: 1120 },
  { n: 10, name: 'stage10', x: 500 },
]

for (let i = 0; i < STAGES.length; i++) {
  if (i > 0 && i % 3 === 0) {
    await page.close()
    page = await fresh(browser)
  }
  const st = STAGES[i]
  try {
    await bootPlay(page, st.n, st.x)
    await shot(page, st.name)
  } catch (e) {
    push({ kind: 'error', name: st.name, msg: e.message })
    await page.close()
    page = await fresh(browser)
  }
}

// Auto cutscenes scenery (chars already Manus — capture scenery)
await page.close()
page = await fresh(browser)
for (const [from, to, name] of [
  [2, 3, 'auto-umbrella'],
  [3, 4, 'auto-kite'],
  [4, 5, 'auto-ferry'],
  [7, 8, 'auto-stealth'],
]) {
  await page.evaluate(
    ({ from, to }) => {
      const g = window.__SAKE_GAME__
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from, to })
    },
    { from, to },
  )
  await page.waitForTimeout(1400)
  await shot(page, name)
}

// Playable transit / stalls that may still show procedural bits
await page.close()
page = await fresh(browser)
await bootPlay(page, 1, 400)
await page.evaluate(async () => {
  const { flagGame } = await import('/src/game/minigames.ts')
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.storyIntro?.destroy?.()
  } catch {}
  window.__QA_MINI__ = flagGame(s)
  s.storyIntro = window.__QA_MINI__
})
await page.waitForTimeout(900)
await shot(page, 'mini-flag')

await bootPlay(page, 3, 400)
await page.evaluate(async () => {
  const { lanternPickGame } = await import('/src/game/stallMinigamesV2.ts')
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.storyIntro?.destroy?.()
  } catch {}
  window.__QA_MINI__ = lanternPickGame(s)
  s.storyIntro = window.__QA_MINI__
})
await page.waitForTimeout(900)
await shot(page, 'stall-lantern')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('claw')
})
await page.waitForTimeout(900)
await shot(page, 'claw')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('bike', { to: 7 })
})
await page.waitForTimeout(1200)
await shot(page, 'bike')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('gacha')
})
await page.waitForTimeout(1000)
await shot(page, 'gacha')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('ending-c2')
})
await page.waitForTimeout(1200)
await shot(page, 'ending-c2')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('credits')
})
await page.waitForTimeout(1000)
await shot(page, 'credits')

// Static pages
for (const [route, name] of [
  ['gallery/', 'gallery'],
  ['guide/', 'guide'],
  ['sticker/', 'sticker'],
]) {
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(800)
  await shot(page, name)
}

await browser.close()
fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(log, null, 2))
push({ kind: 'summary', shots: log.filter((r) => r.kind === 'shot').length })
