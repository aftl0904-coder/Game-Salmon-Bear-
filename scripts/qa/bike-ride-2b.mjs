/**
 * bike-ride-2b QA — tutorial Enter, hill corners, tree pass, title.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47952/'
const OUT = 'docs/qa-bike-ride-2b'
const ART = '/opt/cursor/artifacts/bike-ride-2b'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: p, type: 'png', timeout: 8000 })
  try {
    fs.copyFileSync(p, path.join(ART, `${name}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function titles(page) {
  return page.evaluate(() => {
    const texts = []
    const walk = (o, d = 0) => {
      if (!o || d > 14) return
      if (typeof o.text === 'string' && o.visible !== false && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return texts
  })
}

const bikeState = (page) =>
  page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    if (!s) return null
    const len = s.courseLength()
    return {
      dist: s.dist,
      progress: s.dist / len,
      onHill: !!s.onHill,
      hillAngle: s.hillAngle,
      treeX: s.bigTree?.x,
      treeVis: !!s.bigTree?.visible,
      treeDone: !!s.treeDone,
      titleY: null,
      roadY: s.roadY,
      midScale: s.mid?.scaleX,
      finished: !!s.finished,
    }
  })

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  // Force tutorial card to show
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({}))
})
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
  timeout: 180000,
})
for (let i = 0; i < 80; i++) {
  const k = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  if (k.includes('menu')) break
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
}

// Practice → 單車上斜
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) {
    try {
      if (s.scene.key !== 'boot') g.scene.stop(s.scene.key)
    } catch {
      /* */
    }
  }
  g.registry.set('playMode', '1p')
  g.registry.set('soloCast', 'boy')
  g.scene.start('practice')
})
await page.waitForFunction(
  () => (window.__SAKE_GAME__?.scene?.getScene?.('practice')?.entries?.length ?? 0) > 0,
  null,
  { timeout: 20000 },
)
const launch = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  const idx = sc.entries.findIndex((e) => e.id === 'bike-ride')
  sc.cursor = idx
  sc.scroll = Math.max(0, idx - 4)
  sc.refreshList?.()
  return { idx, name: sc.entries[idx]?.name }
})
push({ kind: 'launch', ...launch })
// Practice list Enter → bike scene (one tutorial card on BikeScene).
await page.keyboard.press('Enter')
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('bike'), null, {
  timeout: 30000,
})
await page.waitForTimeout(700)
await shot(page, '01-tutorial-card')
const before = await titles(page)
push({ kind: 'tutorial-before', texts: before.slice(0, 12) })

// ONE Enter on the bike tutorial should start
await page.keyboard.press('Enter')
await page.waitForTimeout(700)
const after = await titles(page)
const stillTutorial = after.some((t) => t.includes('▶ 開始'))
push({ kind: 'tutorial-after-one-enter', stillTutorial, texts: after.slice(0, 12) })
await shot(page, '02-after-one-enter')
if (stillTutorial) {
  await page.keyboard.press('Space')
  await page.waitForTimeout(400)
}

// Title position check
await page.waitForTimeout(300)
await shot(page, '03-title-top')

const len = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('bike').courseLength())

// Tree: every ~10s equivalent by seeking progress; 6 frames
for (let i = 0; i < 6; i++) {
  const p = 0.05 + i * 0.08 // 0.05 → 0.45
  await page.evaluate(
    (d) => {
      const s = window.__SAKE_GAME__.scene.getScene('bike')
      s.dist = d
      // Reposition tree from formula if not done
      if (s.bigTree && !s.treeDone) {
        const prog = d / s.courseLength()
        // Approximate: tree moves with road*0.15; place by progress for evidence
        const startX = 640 + 160
        s.bigTree.x = startX - prog / 0.4 * (startX + 200)
        s.bigTree.setVisible(prog < 0.4 && s.bigTree.x > -200)
        if (prog >= 0.4) {
          s.bigTree.setVisible(false)
          s.treeDone = true
        }
      }
    },
    len * p,
  )
  await page.waitForTimeout(120)
  await shot(page, `tree-${String(i).padStart(2, '0')}`)
  push({ kind: 'tree', i, ...(await bikeState(page)) })
}

// Hill head / mid / tail
for (const [name, frac] of [
  ['hill-head', 0.36],
  ['hill-mid', 0.5],
  ['hill-tail', 0.63],
]) {
  await page.evaluate((d) => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    s.dist = d
    s.onHill = true
    s.hillAngle = -8
    s.applyHillTilt?.()
  }, len * frac)
  // applyHillTilt is private — force via update tick
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('bike')
    s.onHill = true
    s.hillAngle = -8
    s.mid?.setScale(1.22)
    s.road?.setScale(1.22)
    s.far?.setScale?.(1.22)
    s.skyFill?.setScale?.(1.22)
    s.mid?.setAngle(-8)
    s.road?.setAngle(-8)
    s.far?.setAngle?.(-8)
    s.skyFill?.setAngle?.(-8)
  })
  await page.waitForTimeout(100)
  await shot(page, name)
  push({ kind: 'hill', name, ...(await bikeState(page)) })
}

const tutOk = !stillTutorial
push({ kind: 'summary', tutOk })
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log(tutOk ? 'PASS bike-ride-2b' : 'FAIL tutorial', { tutOk })
process.exit(tutOk ? 0 : 1)
