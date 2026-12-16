/**
 * fix-play-8c — lantern dim, quiz-skip×3, full mall walk to boss door, tutorial finger.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47921/'
const OUT = 'docs/qa-fix-play-8c'
const ART = '/opt/cursor/artifacts/fix-play-8c'
const GW = 640
const GH = 360
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(path.join(OUT, 'mall-walk'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, name, sub = '') {
  const dir = sub ? path.join(OUT, sub) : OUT
  fs.mkdirSync(dir, { recursive: true })
  const p = path.join(dir, `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: p, type: 'png', timeout: 8000 })
  try {
    fs.copyFileSync(p, path.join(ART, sub ? `${sub}-${name}.png` : `${name}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', name: sub ? `${sub}/${name}` : name, size: fs.statSync(p).size })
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
        // Prefer world/container-local that maps near center.
        const x = typeof o.getWorldTransformMatrix === 'function' ? o.getBounds().centerX : o.x
        const y = typeof o.getWorldTransformMatrix === 'function' ? o.getBounds().centerY : o.y
        hit = { x, y, text: o.text }
      }
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return hit
  }, needle)
}

async function freshPage(browser) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
  const pageErrors = []
  page.on('pageerror', (e) => {
    pageErrors.push(String(e.stack || e.message))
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
  return { page, pageErrors }
}

async function startStage6(page) {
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
  })
  await clickGame(page, GW / 2, GH / 2)
}

async function openPractice(page, entryId) {
  await clickGame(page, GW / 2, GH / 2)
  await page.keyboard.press('KeyP')
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScenes(true).some((s) => s.scene.key === 'practice'),
    null,
    { timeout: 20000 },
  )
  await page.waitForFunction(
    () => (window.__SAKE_GAME__.scene.getScene('practice')?.entries?.length ?? 0) > 0,
    null,
    { timeout: 20000 },
  )
  await page.evaluate((entryId) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = sc.entries.findIndex((e) => e.id === entryId)
    sc.cursor = Math.max(0, idx)
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
  }, entryId)
  await clickGame(page, GW / 2, GH / 2)
  await page.keyboard.press('Space')
  await page.waitForTimeout(500)
}

async function dismissTutorialStart(page) {
  for (let i = 0; i < 20; i++) {
    const texts = await allTexts(page)
    const hasTut = texts.some((t) => t.includes('▶ 開始') || t.includes('略過'))
    const inGame = texts.some((t) => t.includes('記住') || t.includes('夜市又') || t.includes('著返'))
    if (!hasTut && inGame) return true
    const pos = await findTextPos(page, '開始')
    if (pos) await clickGame(page, pos.x, pos.y)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await page.waitForTimeout(280)
  }
  return false
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const allPageErrors = []

// ── 1 Lantern dim (practice → watch) ──
{
  const { page, pageErrors } = await freshPage(browser)
  allPageErrors.push(...pageErrors)
  await openPractice(page, 'stall-lantern')
  await shot(page, 'tutorial-finger-label') // finger on lantern tutorial
  const started = await dismissTutorialStart(page)
  push({ kind: 'lantern-tutorial-started', started })
  await page.waitForTimeout(700)
  const dimInfo = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    let night = null
    let order = null
    const walk = (o, d = 0, parent = null) => {
      if (!o || d > 16) return
      if (
        o.type === 'Rectangle' &&
        (o.width ?? 0) >= 600 &&
        (o.height ?? 0) >= 300 &&
        (o.fillAlpha ?? 0) >= 0.5 &&
        (o.fillAlpha ?? 0) <= 0.62
      ) {
        night = {
          alpha: o.fillAlpha,
          color: o.fillColor,
          w: o.width,
          h: o.height,
          idx: parent?.list ? parent.list.indexOf(o) : null,
        }
        if (parent?.list) {
          order = parent.list.slice(0, 12).map((c, i) => ({
            i,
            type: c.type,
            key: c.texture?.key,
            alpha: c.fillAlpha ?? c.alpha,
            color: c.fillColor,
            w: c.width,
            h: c.height,
          }))
        }
      }
      if (o.list) for (const c of o.list) walk(c, d + 1, o)
    }
    if (sc?.children?.list) for (const c of sc.children.list) walk(c)
    const texts = []
    const tw = (o, d = 0) => {
      if (!o || d > 14) return
      if (typeof o.text === 'string' && o.visible !== false && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) tw(c, d + 1)
    }
    if (sc?.children?.list) for (const c of sc.children.list) tw(c)
    return { night, order, texts: texts.slice(0, 20) }
  })
  push({ kind: 'lantern-dim', dimInfo })
  await shot(page, 'lantern-watch-dim')
  await page.close()
}

// ── 2 Quiz skip Esc→Enter ×3 ──
{
  for (let trial = 1; trial <= 3; trial++) {
    const { page, pageErrors } = await freshPage(browser)
    const before = allPageErrors.length
    allPageErrors.push(...pageErrors)
    await startStage6(page)
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      if (s.boy) {
        s.boy.x = 1480
        s.boy.body?.reset?.(1480, s.boy.y)
      }
      s.cameras.main.centerOn(1480, 180)
      s.coffeeDone = false
    })
    await page.keyboard.down('KeyD')
    for (let i = 0; i < 50; i++) {
      const texts = await allTexts(page)
      if (texts.some((t) => t.includes('▶ 開始') || t.includes('Esc 略過'))) break
      await page.waitForTimeout(180)
    }
    await page.keyboard.up('KeyD')
    await page.waitForTimeout(200)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(600)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
    const after = allPageErrors.length
    push({
      kind: 'quiz-skip-trial',
      trial,
      ok: after === before,
      newErrors: allPageErrors.slice(before),
      story: await page.evaluate(() => !!window.__SAKE_GAME__.scene.getScene('play')?.storyIntro),
      x: await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play')?.boy?.x),
    })
    if (trial === 1) await shot(page, 'quiz-skip-after-enter')
    await page.close()
  }
}

// ── 3 Full mall walk to boss door ──
{
  const { page, pageErrors } = await freshPage(browser)
  allPageErrors.push(...pageErrors)
  await startStage6(page)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    if (s.boy) {
      s.boy.x = 272
      s.boy.body?.reset?.(272, s.boy.y)
    }
    s.cameras.main.centerOn(272, 180)
    s.coffeeDone = false
  })
  const positions = []
  let jumpAt = 0
  let attackAt = 0
  let quizDone = false
  await page.keyboard.down('KeyD')
  for (let i = 0; i < 280; i++) {
    const t0 = Date.now()
    await page.waitForTimeout(500)
    if (i % 3 === 0) {
      await page.keyboard.press('KeyW')
      jumpAt++
    }
    if (i % 3 === 1) {
      await page.keyboard.press('KeyF')
      attackAt++
    }
    const texts = await allTexts(page)
    if (texts.some((t) => t.includes('▶ 開始'))) {
      const pos = await findTextPos(page, '開始')
      if (pos) await clickGame(page, pos.x, pos.y)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(400)
      push({ kind: 'quiz-started' })
    }
    if (
      texts.some((t) => t.includes('搶答') || t.includes('紅掣') || /^A\s/.test(t) || t.includes('揀答案'))
    ) {
      await page.keyboard.press('KeyF')
      await page.waitForTimeout(250)
      await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(100)
      await page.keyboard.press('KeyF')
      await page.waitForTimeout(200)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(200)
      await page.keyboard.press('Space')
      await page.waitForTimeout(250)
      quizDone = true
      push({ kind: 'quiz-answer-tap' })
    }
    if (texts.some((t) => t.includes('撳一下繼續') || /[金銀銅]級/.test(t))) {
      await page.keyboard.press('Enter')
      await page.waitForTimeout(300)
    }
    if (texts.some((t) => t.includes('繼續') && (t.includes('重新開始') || t.includes('返主選單')))) {
      await page.keyboard.press('Enter')
      await page.waitForTimeout(250)
      push({ kind: 'closed-pause' })
    }
    await page.keyboard.down('KeyD')

    const pos = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      return {
        x: s.boy?.x ?? null,
        y: s.boy?.y ?? null,
        scroll: s.cameras.main.scrollX,
        vx: s.boy?.body?.velocity?.x ?? null,
        story: !!s.storyIntro,
      }
    })
    const prev = positions[positions.length - 1]
    const dx = prev && pos.x != null && prev.x != null ? pos.x - prev.x : 0
    const sample = { ...pos, dx, t: (i + 1) * 0.5, wallMs: Date.now() - t0 }
    positions.push(sample)
    if (Math.abs(dx) > 200) {
      push({ kind: 'teleport', ...sample })
      await shot(page, `teleport-t${String(sample.t).replace('.', '_')}`, 'mall-walk')
    }
    if (i % 12 === 0) await shot(page, `mall-s${String(i).padStart(2, '0')}`, 'mall-walk')
    if (pos.x != null && pos.x >= 4680) {
      push({ kind: 'reached-door', x: pos.x, t: sample.t })
      await shot(page, 'boss-door', 'mall-walk')
      break
    }
    if (Math.abs(dx) < 2 && i > 6 && !pos.story) {
      await page.keyboard.press('KeyW')
      await page.keyboard.press('KeyF')
      await page.keyboard.press('ArrowUp')
      await page.keyboard.press('Enter')
      await page.keyboard.down('KeyD')
      push({ kind: 'unstick', i, x: pos.x })
    }
  }
  await page.keyboard.up('KeyD')
  const maxDx = Math.max(0, ...positions.map((p) => Math.abs(p.dx || 0)))
  const teleports = positions.filter((p) => Math.abs(p.dx || 0) > 200)
  const summary = {
    samples: positions.length,
    maxDx,
    teleports: teleports.length,
    teleportSamples: teleports,
    first: positions[0],
    last: positions[positions.length - 1],
    reachedDoor: (positions[positions.length - 1]?.x ?? 0) >= 4680,
    quizDone,
    jumpPresses: jumpAt,
    attackPresses: attackAt,
    pageErrors: allPageErrors.length,
    method: 'KeyD hold + KeyW jump / KeyF attack every 1.5s; quiz Start+answer (no skip)',
  }
  fs.writeFileSync(path.join(OUT, 'mall-walk', 'positions.json'), JSON.stringify(positions, null, 2))
  fs.writeFileSync(path.join(OUT, 'mall-walk', 'summary.json'), JSON.stringify(summary, null, 2))
  push({ kind: 'mall-walk', ...summary })
  if (!summary.reachedDoor) await shot(page, 'boss-door-final', 'mall-walk')
  await page.close()
}

fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify({ log, pageErrors: allPageErrors }, null, 2))
push({ kind: 'done', pageErrors: allPageErrors.length })
await browser.close()
