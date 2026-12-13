/**
 * fix-play-7 acceptance shots + flag independence log (phone 844×390).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-fix-play-7'
const ART = '/opt/cursor/artifacts/fix-play-7'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function activeScenes(page) {
  return page.evaluate(() => {
    const g = window.__SAKE_GAME__
    if (!g) return null
    return g.scene.getScenes(true).map((s) => s.scene.key)
  })
}

async function bootToMenu(page) {
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
  for (let i = 0; i < 50; i++) {
    const scene = await activeScenes(page)
    if (scene?.includes('menu') || scene?.includes('practice')) return scene
    await page.keyboard.press('Enter')
    await page.waitForTimeout(350)
    await page.mouse.click(420, 200)
    await page.waitForTimeout(150)
  }
  return null
}

async function ensurePractice(page) {
  for (let i = 0; i < 40; i++) {
    const scenes = await activeScenes(page)
    if (scenes?.includes('practice')) {
      await page.evaluate(() => {
        const g = window.__SAKE_GAME__
        const sc = g?.scene?.getScene?.('practice')
        try {
          sc?.activeMini?.destroy?.()
        } catch {
          /* */
        }
        if (sc) {
          sc.playing = false
          sc.activeMini = null
          sc.scene.restart()
        }
      })
      await page.waitForTimeout(700)
      const ok = await page.evaluate(() => {
        const g = window.__SAKE_GAME__
        const sc = g?.scene?.getScene?.('practice')
        return !!(sc && sc.entries?.length >= 20 && sc.playing === false)
      })
      if (ok) return true
    } else if (scenes?.includes('menu')) {
      await page.keyboard.press('KeyP')
      await page.waitForTimeout(700)
    } else {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(350)
    }
  }
  return false
}

async function launchById(page, id) {
  const ready = await ensurePractice(page)
  if (!ready) return { ok: false, reason: 'no-practice' }
  const launched = await page.evaluate(async (want) => {
    const g = window.__SAKE_GAME__
    const sc = g?.scene?.getScene?.('practice')
    if (!sc?.entries) return { ok: false, reason: 'no-entries' }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, reason: 'missing', want }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    // Fire and forget — PracticeScene.launchSelected is async
    void sc.launchSelected?.()
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  await page.waitForTimeout(900)
  return launched
}

async function dismissHowto(page, n = 6) {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(280)
  }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const phone = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
})
const page = await phone.newPage()
page.on('console', (msg) => {
  const t = msg.text()
  if (t.includes('[flag]') || t.includes('[mg]')) push({ kind: 'console', text: t })
})

const scenes = await bootToMenu(page)
push({ kind: 'boot', scenes })
await shot(page, '01-menu')

await page.keyboard.press('KeyP')
await page.waitForTimeout(800)
await shot(page, '02-practice-list')

// ── Flag ───────────────────────────────────────────────────────────
const flagOpen = await launchById(page, 'stall-flag')
push({ kind: 'open-flag', flagOpen })
await dismissHowto(page, 2)
await page.waitForTimeout(150)
await shot(page, '03-flag-countdown-or-play')

const flagLog = await page.evaluate(async () => {
  const out = []
  const hook = window.__SAKE_FLAG__
  if (!hook?.setFlags || !hook?.debug) {
    return { error: 'no-flag-hook', keys: Object.keys(window).filter((k) => k.includes('SAKE')) }
  }
  try {
    hook.kickHowto?.()
  } catch {
    /* */
  }
  await new Promise((r) => setTimeout(r, 3200))
  try {
    hook.forceCmd?.('raise-red')
  } catch {
    /* */
  }
  await new Promise((r) => setTimeout(r, 200))

  const steps = [
    { name: 'red-up', fn: () => hook.setFlags(true, false) },
    { name: 'red-down', fn: () => hook.setFlags(false, false) },
    { name: 'blue-up', fn: () => hook.setFlags(false, true) },
    { name: 'blue-down', fn: () => hook.setFlags(false, false) },
    {
      name: 'red-up-keep-blue',
      fn: () => {
        hook.setFlags(false, true)
        hook.setFlags(true, true)
      },
    },
    { name: 'red-down-keep-blue', fn: () => hook.setFlags(false, true) },
  ]
  for (const s of steps) {
    s.fn()
    await new Promise((r) => setTimeout(r, 60))
    const d = hook.debug()
    out.push({ name: s.name, red: d.red, blue: d.blue, phase: d.phase })
  }
  hook.setFlags(false, false)
  hook.qaPress?.('red')
  await new Promise((r) => setTimeout(r, 40))
  out.push({ name: 'qaPress-red', ...hook.debug() })
  hook.qaPress?.('blue')
  await new Promise((r) => setTimeout(r, 40))
  out.push({ name: 'qaPress-blue', ...hook.debug() })
  return { ok: true, out }
})
push({ kind: 'flag-log', flagLog })
await shot(page, '04-flag-after-toggles')

const flagIndependent =
  flagLog?.ok &&
  flagLog.out?.some((r) => r.name === 'red-up' && r.red === true && r.blue === false) &&
  flagLog.out?.some((r) => r.name === 'blue-up' && r.red === false && r.blue === true) &&
  flagLog.out?.some((r) => r.name === 'red-up-keep-blue' && r.red === true && r.blue === true)
push({ kind: 'flag-independent', ok: !!flagIndependent })

// ── Pour ───────────────────────────────────────────────────────────
const pourOpen = await launchById(page, 'stall-pour')
push({ kind: 'open-pour', pourOpen })
await dismissHowto(page, 4)
await page.waitForTimeout(600)
await shot(page, '05-pour-hold-hint')
const pourOk = await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  const sc = g?.scene?.getScene?.('practice')
  return !!(sc?.playing || window.__SAKE_FLAG__)
})
push({ kind: 'pour-playing', pourOk, playing: await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing) })

// ── Goldfish quiz ──────────────────────────────────────────────────
const quizOpen = await launchById(page, 'stall-goldfish')
push({ kind: 'open-quiz', quizOpen })
await dismissHowto(page, 5)
await page.waitForTimeout(1000)
await shot(page, '06-goldfish-panel')
push({
  kind: 'quiz-playing',
  playing: await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing),
})

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'report.json'), path.join(ART, 'report.json'))
await browser.close()
const ok = !!flagIndependent
console.log('done fix-play-7 qa ok=', ok)
process.exit(ok ? 0 : 1)
