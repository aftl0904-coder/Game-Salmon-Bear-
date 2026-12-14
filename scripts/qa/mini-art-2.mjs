/**
 * mini-art-2 acceptance — each minigame phone 844×390 start + mid shots.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4533/'
const OUT = 'docs/qa-mini-art-2'
const ART = '/opt/cursor/artifacts/mini-art-2'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const GAMES = [
  { id: 'pour', fn: 'pourGame', args: [2] },
  { id: 'stir', fn: 'stirCoffee', args: [] },
  { id: 'tilt', fn: 'tiltGame', args: [2] },
  { id: 'claw', fn: 'clawGame', args: [] },
  { id: 'timing', fn: 'timingGame', args: ['火候', '出爐', 2] },
  { id: 'memory', fn: 'memoryGame', args: [] },
]

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures || g.scene.isActive('boot')) return false
      const art = g.registry?.get?.('artOverrides')
      return Array.isArray(art) && art.length > 10 && g.textures.exists('m2-pour-mould') && !!window.__SAKE_MINIGAMES__?.pourGame
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(300)
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const b64 = await page.evaluate(() => document.querySelector('#game-root canvas').toDataURL('image/png').split(',')[1])
  fs.writeFileSync(p, Buffer.from(b64, 'base64'))
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  console.log(JSON.stringify({ kind: 'shot', id, size: fs.statSync(p).size }))
}

async function bootPlay(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', 1)
    g.registry.set('difficulty', 'easy')
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('cheat', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.scene?.getScene('play')?.boy?.body, null, { timeout: 90000 })
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    try {
      sc.storyIntro?.destroy?.()
    } catch {}
    sc.storyIntro = null
    sc.started = true
    sc.startedAt = sc.time.now
    sc.coffeeDone = true
    sc.resumeHeroesAfterIntro?.()
    try {
      sc.physics?.pause?.()
    } catch {}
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
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
await waitBoot(page)
await bootPlay(page)

const tex = await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  return {
    pour: g.textures.exists('m2-pour-mould'),
    cup: g.textures.exists('m2-coffee-cup'),
    tilt: g.textures.exists('m2-tilt-board'),
    claw: g.textures.exists('m2-claw-machine'),
    fire: g.textures.exists('m2-fire-wok'),
    card: g.textures.exists('m2-card-back'),
  }
})
console.log(JSON.stringify({ kind: 'textures', ...tex }))

for (const g of GAMES) {
  const started = await page.evaluate(({ fn, args }) => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    try {
      window.__QA_MINI__?.destroy?.()
    } catch {}
    const f = window.__SAKE_MINIGAMES__?.[fn]
    if (typeof f !== 'function') return { ok: false, err: 'missing ' + fn }
    window.__QA_MINI__ = f(sc, ...args)
    return { ok: true }
  }, { fn: g.fn, args: g.args })
  console.log(JSON.stringify({ kind: 'start', id: g.id, ...started }))
  if (!started?.ok) continue
  await page.waitForTimeout(900)
  // Clear segment banners so art is visible for acceptance shots.
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    for (const c of [...(sc.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 12000) c.destroy?.(true)
      } catch {}
    }
  })
  await page.waitForTimeout(200)
  await shot(page, `${g.id}-start`)
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Space')
    await page.waitForTimeout(70)
  }
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    for (const c of [...(sc.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 12000) c.destroy?.(true)
      } catch {}
    }
  })
  await shot(page, `${g.id}-mid`)
  await page.evaluate(() => {
    try {
      window.__QA_MINI__?.destroy?.()
    } catch {}
    window.__QA_MINI__ = null
  })
  await page.waitForTimeout(200)
}

await browser.close()
console.log(JSON.stringify({ kind: 'done', out: OUT }))
