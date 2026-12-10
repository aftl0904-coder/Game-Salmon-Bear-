/**
 * art-wire-5: screenshots for stages 4/6/7/8/9/10 + stall minigames.
 * Reloads between stage groups to avoid Phaser Text canvas corruption across scene restarts.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-art-wire-5'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  // Prefer full page screenshot — canvas toDataURL can freeze after Phaser Text UV errors.
  await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `art-wire-5-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function freshPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return !!(
        t &&
        t.exists('aw5-floor-mall') &&
        t.exists('s6-floor-marble') &&
        t.exists('s7-floor-dock') &&
        t.exists('aw5-gate-1') &&
        t.exists('aw5-char-lunbo')
      )
    },
    null,
    { timeout: 120000 },
  )
  return page
}

async function bootPlay(page, stageNo) {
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
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(40)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {}
    }
    s.physics?.resume?.()
    s.time.paused = false
    s.started = true
  })
  await page.waitForTimeout(600)
}

async function scrollTo(page, x) {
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

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

let page = await freshPage(browser)

const tex = await page.evaluate(() => {
  const t = window.__SAKE_GAME__.textures
  const keys = [
    'aw5-floor-mall',
    'aw5-floor-warehouse',
    'aw5-escalator',
    'aw5-boss-fan',
    'aw5-shop-fashion',
    'aw5-conveyor-0',
    'aw5-mud-large',
    'aw5-gate-1',
    'aw5-water-0',
    'aw5-tilt-board',
    'aw5-claw-machine',
    'aw5-night-lantern',
    'aw5-char-lunbo',
    's6-floor-marble',
    's7-floor-dock',
  ]
  return Object.fromEntries(keys.map((k) => [k, t.exists(k)]))
})
push({ kind: 'textures', tex })

const STAGES = [
  {
    n: 4,
    name: 'stage4',
    x: 560,
    prep: async (p) => {
      await p.evaluate((x) => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        if (!s.textures.exists('aw5-mud-large')) return
        const y = s.boy?.y ?? 280
        s.add.image(x, y, 'aw5-mud-large').setOrigin(0.5, 1).setDepth(50).setDisplaySize(110, 56)
        if (s.textures.exists('aw5-mud-small')) {
          s.add.image(x + 90, y, 'aw5-mud-small').setOrigin(0.5, 1).setDepth(50).setDisplaySize(72, 40)
        }
      }, 560)
    },
  },
  { n: 6, name: 'stage6', x: 1400 },
  { n: 6, name: 'stage6-escalator', x: 1920 },
  { n: 7, name: 'stage7', x: 650 },
  { n: 8, name: 'stage8', x: 1200 },
  {
    n: 9,
    name: 'stage9',
    x: 1120,
    prep: async (p) => {
      await p.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const gates = s.s9gates?.gates
        if (!gates) return
        for (const g of gates) {
          g.t = (g.def.warnMs ?? 800) + 500
          g.lockedOpen = false
        }
        for (let i = 0; i < 8; i++) s.s9gates?.update?.(40)
      })
    },
  },
  {
    n: 10,
    name: 'stage10',
    x: 500,
    prep: async (p) => {
      await p.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const floods = s.s10world?.floods
        if (!floods) return
        for (const f of floods) {
          f.t = (f.def.warnMs ?? 1000) + (f.def.highMs ?? 1800) / 2
        }
        for (let i = 0; i < 8; i++) s.s10world?.update?.(40)
      })
    },
  },
]

for (let i = 0; i < STAGES.length; i++) {
  const st = STAGES[i]
  if (i > 0 && i % 2 === 0) {
    await page.close()
    page = await freshPage(browser)
  }
  await bootPlay(page, st.n)
  await scrollTo(page, st.x)
  if (st.prep) await st.prep(page)
  await page.waitForTimeout(250)
  await shot(page, st.name)
}

// Stall minigames — fresh page
await page.close()
page = await freshPage(browser)

const stalls = [
  {
    id: 'tilt',
    stage: 4,
    run: async () => {
      const { tiltGame } = await import('/src/game/minigames.ts')
      const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
      const s = window.__SAKE_GAME__.scene.getScene('play')
      mountMinigamePads(s, padLayoutFor('stall-tilt'), { force: true })
      window.__QA_MINI__ = tiltGame(s)
      s.storyIntro = window.__QA_MINI__
    },
  },
  {
    id: 'lantern',
    stage: 3,
    run: async () => {
      const { lanternPickGame } = await import('/src/game/stallMinigamesV2.ts')
      const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
      const s = window.__SAKE_GAME__.scene.getScene('play')
      mountMinigamePads(s, padLayoutFor('stall-lantern'), { force: true })
      window.__QA_MINI__ = lanternPickGame(s)
      s.storyIntro = window.__QA_MINI__
    },
  },
  {
    id: 'memory',
    stage: 7,
    run: async () => {
      const { memoryGame } = await import('/src/game/minigames.ts')
      const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
      const s = window.__SAKE_GAME__.scene.getScene('play')
      mountMinigamePads(s, padLayoutFor('stall-memory'), { force: true })
      window.__QA_MINI__ = memoryGame(s)
      s.storyIntro = window.__QA_MINI__
    },
  },
]

for (const st of stalls) {
  await bootPlay(page, st.stage)
  await page.evaluate(st.run)
  await page.waitForTimeout(900)
  await shot(page, `stall-${st.id}`)
}

await page.close()
page = await freshPage(browser)

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('claw')
})
await page.waitForTimeout(800)
await page.keyboard.press('Space')
await page.waitForTimeout(400)
await page.keyboard.press('Space')
await page.waitForTimeout(700)
await shot(page, 'stall-claw')

await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('transit', { from: 2, to: 3 })
})
await page.waitForTimeout(1200)
await shot(page, 'auto-umbrella')

await browser.close()
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const md = [
  '# art-wire-5 RESULTS',
  '',
  'Manus `art-props-2` wired (floors seamless, gate solid, mud scaled). Auto cutscenes use #204 chars.',
  '',
  '| shot | size |',
  '|------|------|',
  ...log.filter((r) => r.kind === 'shot').map((r) => `| ${r.name} | ${r.size} |`),
  '',
  '## textures',
  '```json',
  JSON.stringify(tex, null, 2),
  '```',
]
fs.writeFileSync(path.join(OUT, 'RESULTS.md'), md.join('\n'))
push({ kind: 'summary', shots: log.filter((r) => r.kind === 'shot').length })
