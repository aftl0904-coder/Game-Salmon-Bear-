/**
 * fix-play-7 follow-up a–c screenshots (phone 844×390).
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

async function bootToMenu(page) {
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
  for (let i = 0; i < 50; i++) {
    const scene = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((s) => s.scene.key),
    )
    if (scene?.includes('menu')) return scene
    await page.keyboard.press('Enter')
    await page.waitForTimeout(280)
    await page.mouse.click(420, 200)
    await page.waitForTimeout(100)
  }
  return null
}

async function ensurePractice(page) {
  for (let i = 0; i < 30; i++) {
    const scenes = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((s) => s.scene.key),
    )
    if (scenes?.includes('practice')) {
      await page.evaluate(() => {
        const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
        try {
          sc?.activeMini?.destroy?.()
        } catch {
          /* */
        }
        if (sc) {
          sc.playing = false
          sc.scene.restart()
        }
      })
      await page.waitForTimeout(600)
      return true
    }
    if (scenes?.includes('menu')) {
      await page.keyboard.press('KeyP')
      await page.waitForTimeout(600)
    } else {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
    }
  }
  return false
}

async function launchById(page, id) {
  await ensurePractice(page)
  const launched = await page.evaluate(async (want) => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    if (!sc?.entries) return { ok: false }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, want }
    sc.cursor = idx
    sc.ensureCursorVisible?.()
    sc.refreshList?.()
    void sc.launchSelected?.()
    return { ok: true, idx, name: sc.entries[idx]?.name, total: sc.entries.length }
  }, id)
  await page.waitForTimeout(800)
  return launched
}

async function dismissHowto(page, n = 5) {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(280)
  }
}

async function padAudit(page) {
  return page.evaluate(() => {
    const labels = []
    const walk = (o) => {
      if (!o || !o.visible) return
      if (typeof o.text === 'string' && o.text.length && o.text.length <= 4) labels.push(o.text)
      if (o.list) for (const c of o.list) walk(c)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      for (const c of s.children?.list ?? []) walk(c)
    }
    const combat = ['←', '→', '蹲', '攻', '跳', '絕', '換'].filter((t) => labels.includes(t))
    const mini = labels.filter((t) => /紅|藍|撳住|搶/.test(t))
    return { combat, mini, sample: labels.slice(0, 40) }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const phone = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
})
const page = await phone.newPage()

await bootToMenu(page)
await page.keyboard.press('KeyP')
await page.waitForTimeout(700)
await shot(page, '02-practice-list')
// scroll to last items
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
  if (!sc) return
  sc.cursor = sc.entries.length - 1
  sc.ensureCursorVisible?.()
  sc.refreshList?.()
})
await page.waitForTimeout(200)
await shot(page, '02b-practice-list-end')
const listAudit = await padAudit(page)
push({ kind: 'list-pads', listAudit })

// Flag
const flagOpen = await launchById(page, 'stall-flag')
push({ kind: 'open-flag', flagOpen })
await dismissHowto(page, 3)
await page.waitForTimeout(2800)
await shot(page, '04-flag-after-toggles')
push({ kind: 'flag-pads', audit: await padAudit(page) })

// Pour
const pourOpen = await launchById(page, 'stall-pour')
push({ kind: 'open-pour', pourOpen })
await dismissHowto(page, 4)
await page.waitForTimeout(500)
await shot(page, '05-pour-hold-hint')
push({ kind: 'pour-pads', audit: await padAudit(page) })

// Goldfish
const quizOpen = await launchById(page, 'stall-goldfish')
push({ kind: 'open-quiz', quizOpen })
await dismissHowto(page, 5)
await page.waitForTimeout(900)
await shot(page, '06-goldfish-panel')
push({ kind: 'quiz-pads', audit: await padAudit(page) })

fs.writeFileSync(path.join(OUT, 'followup-report.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'followup-report.json'), path.join(ART, 'followup-report.json'))
await browser.close()
console.log('done followup qa')
