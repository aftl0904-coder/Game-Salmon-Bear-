/**
 * ui-kit-1 acceptance shots — lean memory (dpr=1).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4533/'
const OUT = 'docs/qa-ui-kit-1'
const ART = '/opt/cursor/artifacts/ui-kit-1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures) return false
      if (g.scene.isActive('boot') || g.scene.isActive('studio') === false && g.scene.isActive('logo') === false && g.scene.isActive('menu') === false && g.scene.isActive('difficulty') === false) {
        // still booting if only boot
      }
      return (
        g.textures.exists('ui2-btn-normal') &&
        g.textures.exists('ui2-panel-dark') &&
        (g.scene.isActive('studio') ||
          g.scene.isActive('logo') ||
          g.scene.isActive('menu') ||
          g.scene.isActive('difficulty') ||
          g.scene.isActive('play'))
      )
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(200)
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  await page.locator('#game-root').screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  console.log(JSON.stringify({ kind: 'shot', id, size: fs.statSync(p).size }))
}

async function bootPlay(page, stageNo = 1) {
  await page.evaluate((stageNo) => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', stageNo)
    g.registry.set('difficulty', 'easy')
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('cheat', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  }, stageNo)
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.scene?.getScene('play')?.boy?.body, null, {
    timeout: 90000,
  })
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    try {
      sc.storyIntro?.destroy?.(true)
    } catch {
      /* */
    }
    sc.storyIntro = null
    sc.started = true
    sc.startedAt = sc.time.now
    sc.coffeeDone = true
    sc.resumeHeroesAfterIntro?.()
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})

const ctx = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 1,
  hasTouch: true,
  isMobile: true,
})
const page = await ctx.newPage()
page.setDefaultTimeout(90000)

await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
await waitBoot(page)

const tex = await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  return {
    logo: g.textures.exists('ui2-logo-text'),
    panel: g.textures.exists('ui2-panel-dark'),
    btn: g.textures.exists('ui2-btn-normal'),
    hp: g.textures.exists('ui2-hp-frame'),
  }
})
console.log(JSON.stringify({ kind: 'textures', ...tex }))

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('studio')
})
await page.waitForTimeout(900)
await shot(page, 'studio-logo')

await page.evaluate(() => window.__SAKE_GAME__.scene.start('difficulty'))
await page.waitForTimeout(500)
await shot(page, 'difficulty')

await page.evaluate(() => window.__SAKE_GAME__.scene.start('menu'))
await page.waitForTimeout(500)
await shot(page, 'main-menu')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('worldmap', { from: 1, to: 1, next: 'play' })
})
await page.waitForTimeout(1000)
await shot(page, 'map-verse')

await bootPlay(page, 1)
await page.waitForTimeout(400)
await shot(page, 's1-hud-full')

await page.evaluate(() => window.__SAKE_HUD_SET_HP__?.(3))
await page.waitForTimeout(150)
await shot(page, 's1-hud-half')

await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.specialCharges = 1
  // emitScore is private — poke EventBus via SCORE path if present
  try {
    sc.emitScore?.()
  } catch {
    /* */
  }
})
await page.waitForTimeout(150)
await shot(page, 's1-hud-special-full')

await page.keyboard.press('Escape')
await page.waitForTimeout(400)
await shot(page, 'pause')
await page.keyboard.press('Enter')
await page.waitForTimeout(300)

const altar = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 5100)
  sc.cameras.main.centerOn(5100, 200)
  let found = null
  const walk = (o) => {
    if (!o) return
    const k = o.texture?.key ?? ''
    if (k.includes('stone-altar')) found = { x: Math.round(o.x), key: k }
    if (o.list) for (const c of o.list) walk(c)
  }
  for (const c of sc.children?.list ?? []) walk(c)
  return found
})
console.log(JSON.stringify({ kind: 'altar', ...(altar ?? {}), ok: !!(altar && altar.x <= 5160) }))
await page.waitForTimeout(200)
await shot(page, 's1-boss-area')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('practice')
})
await page.waitForTimeout(600)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  sc.cursor = sc.entries.findIndex((e) => e.id === 'stall-pour')
  sc.ensureCursorVisible?.()
  sc.refreshList?.()
  void sc.launchSelected?.()
})
await page.waitForTimeout(700)
await shot(page, 'howto-panel')

await ctx.close()

const ctx2 = await browser.newContext({
  ...devices['iPhone SE'],
  viewport: { width: 667, height: 375 },
  deviceScaleFactor: 1,
  hasTouch: true,
  isMobile: true,
})
const page2 = await ctx2.newPage()
await page2.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
await waitBoot(page2)
await bootPlay(page2, 1)
await page2.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 420)
  sc.cameras.main.centerOn(420, 200)
})
await page2.waitForTimeout(300)
await shot(page2, 'pads-667x375')
await ctx2.close()
await browser.close()
console.log('done ui-kit-1 qa')
