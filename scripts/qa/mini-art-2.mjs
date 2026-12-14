/**
 * mini-art-2 acceptance — each minigame phone 844×390 start + mid shots.
 * Mid shots stay inside the running mini (no finish / no stage-1 fallback).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47831/'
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

function collectTexts(scene) {
  const texts = []
  const walk = (list) => {
    for (const c of list || []) {
      if (c?.text) texts.push(String(c.text))
      if (c?.list) walk(c.list)
      if (c?.getAll) walk(c.getAll())
    }
  }
  walk(scene?.children?.list)
  return texts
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

async function startGame(page, g) {
  return page.evaluate(
    ({ fn, args }) => {
      const sc = window.__SAKE_GAME__.scene.getScene('play')
      try {
        window.__QA_MINI__?.destroy?.()
      } catch {}
      const f = window.__SAKE_MINIGAMES__?.[fn]
      if (typeof f !== 'function') return { ok: false, err: 'missing ' + fn }
      window.__QA_MINI__ = f(sc, ...args)
      return { ok: true }
    },
    { fn: g.fn, args: g.args },
  )
}

async function clearBanners(page) {
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    for (const c of [...(sc.children?.list ?? [])]) {
      try {
        // Segment banners sit above normal mini UI; keep mini root (~DEPTH.UI+260).
        if ((c.depth ?? 0) >= 13000) c.destroy?.(true)
      } catch {}
    }
  })
}

async function assertStillMini(page, titleHint) {
  return page.evaluate(
    ({ titleHint, collectSrc }) => {
      const collect = new Function(`return (${collectSrc})`)()
      const sc = window.__SAKE_GAME__.scene.getScene('play')
      const texts = collect(sc)
      const joined = texts.join('|')
      const alive = !!window.__QA_MINI__ && !joined.includes('單人．倫寶') && !joined.includes('— 揀角色 —')
      const hasTitle = !titleHint || joined.includes(titleHint)
      return { alive, hasTitle, sample: texts.filter(Boolean).slice(0, 10) }
    },
    { titleHint, collectSrc: collectTexts.toString() },
  )
}

const TITLE = {
  pour: '倒',
  stir: '攪',
  tilt: '斜',
  claw: '夾',
  timing: '火候',
  memory: '籠',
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
  const started = await startGame(page, g)
  console.log(JSON.stringify({ kind: 'start', id: g.id, ...started }))
  if (!started?.ok) continue
  await page.waitForTimeout(700)
  await clearBanners(page)
  await page.waitForTimeout(150)
  await shot(page, `${g.id}-start`)

  // Nudge gameplay without finishing: short taps only, then verify still in mini.
  if (g.id === 'memory') {
    await page.waitForTimeout(1100) // watch phase — cards face-up
  } else if (g.id === 'tilt' || g.id === 'claw') {
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(80)
    }
  } else {
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Space')
      await page.waitForTimeout(90)
    }
  }
  await page.waitForTimeout(400)
  await clearBanners(page)

  let midOk = await assertStillMini(page, TITLE[g.id])
  if (!midOk.alive) {
    console.log(JSON.stringify({ kind: 'mid-retry', id: g.id, ...midOk }))
    await startGame(page, g)
    await page.waitForTimeout(g.id === 'memory' ? 1200 : 800)
    await clearBanners(page)
    midOk = await assertStillMini(page, TITLE[g.id])
  }
  console.log(JSON.stringify({ kind: 'mid-check', id: g.id, ...midOk }))
  await shot(page, `${g.id}-mid`)

  await page.evaluate(() => {
    try {
      window.__QA_MINI__?.destroy?.()
    } catch {}
    window.__QA_MINI__ = null
  })
  await page.waitForTimeout(150)
}

await browser.close()
console.log(JSON.stringify({ kind: 'done', out: OUT }))
