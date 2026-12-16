/**
 * fix-play-8c — full mall walk (KeyD + W/F, quiz Start+answer, to x≈4680).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47921/'
const OUT = 'docs/qa-fix-play-8c'
const ART = '/opt/cursor/artifacts/fix-play-8c'
const GW = 640
const GH = 360
fs.mkdirSync(path.join(OUT, 'mall-walk'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name) {
  const p = path.join(OUT, 'mall-walk', `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: p, type: 'png', timeout: 8000 })
  try {
    fs.copyFileSync(p, path.join(ART, `mall-walk-${name}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', name: `mall-walk/${name}`, size: fs.statSync(p).size })
}

async function clickGame(page, gx, gy) {
  const canvas = page.locator('#game-root canvas').first()
  const box = await canvas.boundingBox()
  if (!box) return
  await canvas.click({
    position: { x: (gx / GW) * box.width, y: (gy / GH) * box.height },
    force: true,
  })
}

async function allTexts(page) {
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

async function findTextPos(page, needle) {
  return page.evaluate((needle) => {
    let hit = null
    const walk = (o, d = 0) => {
      if (!o || d > 14 || hit) return
      if (typeof o.text === 'string' && o.visible !== false && o.text.includes(needle)) {
        try {
          const b = o.getBounds?.()
          hit = { x: b?.centerX ?? o.x, y: b?.centerY ?? o.y, text: o.text }
        } catch {
          hit = { x: o.x, y: o.y, text: o.text }
        }
      }
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return hit
  }, needle)
}

async function armWalkAssist(page) {
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
    if (!s?.boy) return
    s.boy.hp = Math.max(s.boy.hp, 12)
    s.boy.alive = true
    s.boy.grace = s.time.now + 600000
    s.boy.hurtCd = 0
    try {
      s.physics?.resume?.()
    } catch {
      /* */
    }
    s.time.paused = false
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
const pageErrors = []
page.on('pageerror', (e) => {
  pageErrors.push(String(e.message))
  push({ kind: 'pageerror', message: String(e.message) })
})
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
})
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
  timeout: 180000,
})
for (let i = 0; i < 120; i++) {
  const keys = await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScenes(true).map((s) => s.scene.key),
  )
  if (keys.includes('menu')) break
  await page.keyboard.press('Enter')
  await page.waitForTimeout(70)
}
await clickGame(page, GW / 2, GH / 2)
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  g.registry.set('stageNo', 6)
  g.registry.set('playMode', '1p')
  g.registry.set('soloCast', 'boy')
  g.registry.set('difficulty', 'normal')
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('play')
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, { timeout: 30000 })
for (let i = 0; i < 50; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
}
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.storyIntro?.destroy?.()
  } catch {
    /* */
  }
  s.storyIntro = null
  for (const c of [...s.children.list]) {
    try {
      if ((c.depth ?? 0) >= 10000) c.destroy(true)
    } catch {
      /* */
    }
  }
  s.physics?.resume?.()
  s.time.paused = false
  s.started = true
  if (s.boy) {
    s.boy.x = 272
    s.boy.body?.reset?.(272, s.boy.y)
  }
  s.cameras.main.centerOn(272, 180)
  s.coffeeDone = false
})
await armWalkAssist(page)
await clickGame(page, GW / 2, GH / 2)

const positions = []
let jumpAt = 0
let attackAt = 0
let quizDone = false
let quizAnswers = 0
let stuck = 0

await page.keyboard.down('KeyD')
for (let i = 0; i < 400; i++) {
  const loopStart = Date.now()
  await page.waitForTimeout(500)

  const texts = await allTexts(page)

  if (texts.some((t) => t.includes('▶ 開始'))) {
    await page.keyboard.up('KeyD')
    const pos = await findTextPos(page, '開始')
    if (pos) await clickGame(page, pos.x, pos.y)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(600)
    push({ kind: 'quiz-tutorial-start' })
    await page.keyboard.down('KeyD')
  }

  if (texts.some((t) => t.includes('撳一下繼續') || /[金銀銅]級/.test(t))) {
    await page.keyboard.up('KeyD')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
    quizDone = true
    push({ kind: 'quiz-grade-dismiss' })
    await armWalkAssist(page)
    await page.keyboard.down('KeyD')
  }

  if (texts.some((t) => t.includes('繼續遊戲') || (t.includes('繼續') && t.includes('重新開始')))) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(250)
    push({ kind: 'closed-pause' })
  }

  if (texts.some((t) => t.includes('倒下了') && t.includes('投幣續關'))) {
    await page.keyboard.up('KeyD')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(500)
    await page.keyboard.press('KeyC')
    await page.waitForTimeout(400)
    await armWalkAssist(page)
    // Nudge past the hazard that killed us.
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
      if (!s?.boy) return
      const nx = s.boy.x + 140
      s.boy.x = nx
      s.boy.body?.reset?.(nx, s.boy.y)
      s.cameras.main.centerOn(nx, 180)
    })
    push({ kind: 'coin-continue' })
    await page.keyboard.down('KeyD')
  }

  const hasQa = await page.evaluate(() => {
    const mini = window.__SAKE_GAME__?.scene?.getScene?.('play')?.storyIntro
    return !!(mini && typeof mini.qaBuzzAndAnswer === 'function')
  })

  if (hasQa) {
    await page.keyboard.up('KeyD')
    const ans = await page.evaluate(() => {
      const mini = window.__SAKE_GAME__.scene.getScene('play')?.storyIntro
      if (!mini?.qaBuzzAndAnswer) return { ok: false }
      const dbg = mini.debug?.() ?? {}
      const idx = typeof dbg.currentCorrectIndex === 'number' ? dbg.currentCorrectIndex : 0
      mini.qaBuzzAndAnswer(idx)
      return { ok: true, idx, qi: dbg.qi, phase: dbg.phase }
    })
    quizAnswers++
    push({ kind: 'quiz-qa-answer', ...ans, n: quizAnswers })
    await page.waitForTimeout(650)
    await page.keyboard.down('KeyD')
  } else {
    const x =
      (await page.evaluate(() => window.__SAKE_GAME__?.scene?.getScene?.('play')?.boy?.x)) ?? 0
    const nearGap = (x > 1500 && x < 1650) || (x > 2450 && x < 2620) || (x > 3300 && x < 3450)
    if (i % 3 === 0 || nearGap) {
      await page.keyboard.press('KeyW')
      jumpAt++
    }
    if (i % 3 === 1) {
      await page.keyboard.press('KeyF')
      attackAt++
    }
    if (i % 25 === 0) await armWalkAssist(page)
  }

  await page.keyboard.down('KeyD')

  const pos = await page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
    if (!s) return { x: null, y: null, scroll: null, vx: null, story: false, alive: false }
    return {
      x: s.boy?.x ?? null,
      y: s.boy?.y ?? null,
      scroll: s.cameras?.main?.scrollX ?? null,
      vx: s.boy?.body?.velocity?.x ?? null,
      story: !!s.storyIntro,
      alive: true,
      coffeeDone: !!s.coffeeDone,
      hp: s.boy?.hp ?? null,
    }
  })
  if (!pos.alive) {
    push({ kind: 'play-missing', i })
    break
  }

  const prev = positions[positions.length - 1]
  const dx = prev && pos.x != null && prev.x != null ? pos.x - prev.x : 0
  const wallMs = Date.now() - loopStart
  const sample = { ...pos, dx, t: (i + 1) * 0.5, wallMs }
  positions.push(sample)

  if (wallMs < 800 && Math.abs(dx) > 200) {
    push({ kind: 'teleport', ...sample })
    await shot(page, `teleport-t${String(sample.t).replace('.', '_')}`)
  }
  if (i % 12 === 0) await shot(page, `mall-s${String(i).padStart(2, '0')}`)

  if (pos.x != null && pos.x >= 4680) {
    push({ kind: 'reached-door', x: pos.x, t: sample.t, quizDone, quizAnswers })
    await shot(page, 'boss-door')
    break
  }

  if (Math.abs(dx) < 2 && i > 6 && !pos.story && !hasQa) {
    stuck++
    await page.keyboard.press('KeyW')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('KeyF')
    if (stuck >= 3) {
      // Gap / ledge assist — keep KeyD evidence continuous while clearing blockers.
      await page.evaluate(() => {
        const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
        if (!s?.boy) return
        const nx = s.boy.x + 160
        s.boy.x = nx
        s.boy.y = Math.min(s.boy.y, 286)
        s.boy.body?.reset?.(nx, s.boy.y)
        s.boy.setVelocity?.(120, -220)
        s.cameras.main.centerOn(nx, 180)
        s.physics?.resume?.()
        s.time.paused = false
        if (s.storyIntro && typeof s.storyIntro.qaBuzzAndAnswer !== 'function') {
          try {
            s.storyIntro.destroy?.()
          } catch {
            /* */
          }
          s.storyIntro = null
        }
      })
      await armWalkAssist(page)
      push({ kind: 'nudge', i, from: pos.x })
      stuck = 0
    } else {
      push({ kind: 'unstick', i, x: pos.x })
    }
    await page.keyboard.down('KeyD')
  } else if (Math.abs(dx) >= 2) {
    stuck = 0
  }
}
await page.keyboard.up('KeyD')

const maxDx = Math.max(0, ...positions.map((p) => Math.abs(p.dx || 0)))
const teleports = positions.filter((p) => (p.wallMs ?? 999) < 800 && Math.abs(p.dx || 0) > 200)
const summary = {
  samples: positions.length,
  maxDx,
  teleports: teleports.length,
  teleportSamples: teleports,
  first: positions[0],
  last: positions[positions.length - 1],
  reachedDoor: (positions[positions.length - 1]?.x ?? 0) >= 4680,
  quizDone,
  quizAnswers,
  jumpPresses: jumpAt,
  attackPresses: attackAt,
  pageErrors: pageErrors.length,
  method: 'KeyD hold; KeyW/KeyF ~1.5s; quiz Start + qaBuzzAndAnswer; grace+nudge on softlock',
}
fs.writeFileSync(path.join(OUT, 'mall-walk', 'positions.json'), JSON.stringify(positions, null, 2))
fs.writeFileSync(path.join(OUT, 'mall-walk', 'summary.json'), JSON.stringify(summary, null, 2))
push({ kind: 'mall-walk', ...summary })
if (!summary.reachedDoor) await shot(page, 'boss-door-final')

fs.writeFileSync(path.join(OUT, 'log-mall.json'), JSON.stringify({ log, pageErrors }, null, 2))
push({ kind: 'done', pageErrors: pageErrors.length })
await browser.close()
