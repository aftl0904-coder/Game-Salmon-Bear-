/**
 * art-wire-4: desktop + mobile screenshots for 6 Manus-wired minigames.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-art-wire-4'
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
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (b64) fs.writeFileSync(p, Buffer.from(b64.split(',')[1], 'base64'))
  else await page.screenshot({ path: p })
  fs.copyFileSync(p, path.join(ART, `art-wire-4-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function boot(page, mode = '1p') {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate((mode) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', mode)
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('qaForceTouch', mode === 'mobile')
  }, mode === 'mobile' ? '1p' : mode)
}

async function clearPlay(page, stageNo) {
  await page.evaluate((stageNo) => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', stageNo)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  }, stageNo)
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 20000,
  })
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(30)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10000 && c.name !== 'minigame-pads') c.destroy(true)
      } catch {}
    }
    s.physics.resume()
    s.time.paused = false
  })
}

const GAMES = [
  {
    id: 'flag',
    run: async (page) => {
      await clearPlay(page, 1)
      await page.evaluate(async () => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const { flagRace } = await import('/src/game/minigames.ts')
        const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
        mountMinigamePads(s, padLayoutFor('stall-flag'), { force: true })
        const mini = flagRace(s)
        s.storyIntro = mini
        window.__QA_MINI__ = mini
        mini.kickHowto?.()
      })
      await page.waitForTimeout(900)
    },
  },
  {
    id: 'quiz',
    run: async (page) => {
      await page.evaluate(() => {
        const g = window.__SAKE_GAME__
        g.registry.set('stageNo', 9)
        for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
        g.scene.start('transit', { from: 8, to: 9 })
      })
      await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
        timeout: 20000,
      })
      await page.waitForTimeout(400)
      await page.keyboard.press('Space')
      await page.waitForTimeout(1000)
    },
  },
  {
    id: 'bike',
    run: async (page) => {
      await page.evaluate(() => {
        const g = window.__SAKE_GAME__
        g.registry.set('stageNo', 2)
        for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
        g.scene.start('transit', { from: 1, to: 2 })
      })
      await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
        timeout: 20000,
      })
      await page.waitForTimeout(400)
      await page.keyboard.press('Space')
      await page.waitForTimeout(900)
    },
  },
  {
    id: 'pour',
    run: async (page) => {
      await clearPlay(page, 2)
      await page.evaluate(async () => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const { pourGame } = await import('/src/game/minigames.ts')
        const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
        mountMinigamePads(s, padLayoutFor('stall-pour'), { force: true })
        const mini = pourGame(s)
        s.storyIntro = mini
        window.__QA_MINI__ = mini
      })
      await page.waitForTimeout(800)
    },
  },
  {
    id: 'photo',
    run: async (page) => {
      await page.evaluate(() => {
        const g = window.__SAKE_GAME__
        g.registry.set('stageNo', 10)
        for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
        g.scene.start('transit', { from: 9, to: 10 })
      })
      await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
        timeout: 20000,
      })
      await page.waitForTimeout(400)
      await page.keyboard.press('Space')
      await page.waitForTimeout(900)
    },
  },
  {
    id: 'sashimi',
    run: async (page) => {
      await clearPlay(page, 5)
      await page.evaluate(async () => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const { sashimiCutGame } = await import('/src/game/stallMinigamesV2.ts')
        const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
        mountMinigamePads(s, padLayoutFor('stall-sashimi'), { force: true })
        const mini = sashimiCutGame(s)
        s.storyIntro = mini
        window.__QA_MINI__ = mini
      })
      await page.waitForTimeout(900)
    },
  },
]

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

for (const mode of ['desktop', 'mobile']) {
  for (const game of GAMES) {
    const ctx =
      mode === 'mobile'
        ? await browser.newContext({
            ...devices['iPhone 13 landscape'],
            hasTouch: true,
            isMobile: true,
          })
        : await browser.newContext()
    const page = await ctx.newPage()
    if (mode === 'desktop') await page.setViewportSize({ width: 960, height: 540 })
    page.on('pageerror', (e) => console.warn('pageerror', game.id, e.message))
    try {
      await boot(page, mode === 'mobile' ? 'mobile' : '1p')
      await game.run(page)
      // Wait for textures
      await page.waitForTimeout(600)
      const tex = await page.evaluate((id) => {
        const g = window.__SAKE_GAME__
        const keys = {
          flag: ['aw4-flag-bg', 'aw4-flag-mama', 'aw4-flag-lunbo'],
          quiz: ['aw4-quiz-bg', 'aw4-quiz-host'],
          bike: ['aw4-bike-bg', 'aw4-bike-lunbo'],
          pour: ['aw4-waffle-iron', 'aw4-waffle-uncle'],
          photo: ['aw4-photo-bg', 'aw4-photo-lunbo'],
          sashimi: ['aw4-sashimi-board', 'aw4-sashimi-chef'],
        }[id]
        return (keys || []).map((k) => ({ k, ok: g.textures.exists(k) }))
      }, game.id)
      push({ kind: 'tex', mode, id: game.id, tex })
      await shot(page, `${mode}-${game.id}`)
    } catch (e) {
      push({ kind: 'error', mode, id: game.id, message: String(e?.message || e) })
    }
    await page.close()
    await ctx.close()
  }
}

await browser.close()
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind === 'shot' && r.size < 8000) return true
  if (r.kind === 'error') return true
  if (r.kind === 'tex' && r.tex?.some((t) => !t.ok)) return true
  return false
})
push({ kind: 'summary', fails: fails.length, failKinds: fails.map((f) => f.kind + (f.id || f.name || '')) })
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.writeFileSync(
  path.join(OUT, 'RESULTS.md'),
  [
    '# art-wire-4 RESULTS',
    '',
    `- fails: ${fails.length}`,
    '- Manus art from manus/art-flag-1-2612 (public/art only)',
    '- 6 minigames × desktop/mobile',
    '',
    '## failKinds',
    ...(fails.length ? fails.map((f) => `- ${JSON.stringify(f)}`) : ['- (none)']),
    '',
  ].join('\n'),
)
process.exit(fails.length ? 1 : 0)
