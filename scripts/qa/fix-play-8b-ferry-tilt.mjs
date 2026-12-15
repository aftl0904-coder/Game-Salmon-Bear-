/**
 * Recapture ferry 5/15/30 + tilt R2/R3 only.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47921/'
const OUT = 'docs/qa-fix-play-8b'
const ART = '/opt/cursor/artifacts/fix-play-8b'
const GW = 640
const GH = 360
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
      if (typeof o.text === 'string' && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return texts
  })
}

async function inMini(page, needle) {
  const texts = await allTexts(page)
  const onList = texts.some((t) => t.includes('共 23') || t.includes('小遊戲練習'))
  const hit = texts.some((t) => t.includes(needle))
  const tut = texts.some((t) => t.includes('▶ 開始'))
  return { ok: hit && !onList && !tut, texts: texts.slice(0, 15), onList, tut }
}

async function clickStart(page) {
  const pos = await page.evaluate(() => {
    let hit = null
    const walk = (o, d = 0) => {
      if (!o || d > 14 || hit) return
      if (typeof o.text === 'string' && o.text.includes('開始') && o.visible !== false) hit = { x: o.x, y: o.y }
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return hit
  })
  if (pos) await clickGame(page, pos.x, pos.y)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
}

async function toMenu(page) {
  for (let i = 0; i < 100; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScenes(true).map((x) => x.scene.key),
    )
    if (s.includes('menu') && !s.includes('practice')) return
    await page.keyboard.press('Enter')
    await page.waitForTimeout(80)
  }
}

async function quitMini(page) {
  for (let a = 0; a < 6; a++) {
    const playing = await page.evaluate(
      () => !!window.__SAKE_GAME__.scene.getScene('practice')?.playing,
    )
    if (!playing) return
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
    await clickGame(page, GW / 2, GH / 2 + 90)
    await page.waitForTimeout(350)
  }
}

async function launch(page, id) {
  await quitMini(page)
  await toMenu(page)
  await clickGame(page, GW / 2, GH / 2)
  await page.keyboard.press('KeyP')
  await page.waitForFunction(
    () => window.__SAKE_GAME__.scene.getScenes(true).some((s) => s.scene.key === 'practice'),
    null,
    { timeout: 15000 },
  )
  await page.waitForFunction(
    () => (window.__SAKE_GAME__.scene.getScene('practice')?.entries?.length ?? 0) > 0,
    null,
    { timeout: 15000 },
  )
  const info = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    const idx = sc.entries.findIndex((e) => e.id === want)
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    return { idx, name: sc.entries[idx]?.name }
  }, id)
  push({ kind: 'launch', id, ...info })
  await clickGame(page, GW / 2, GH / 2)
  await page.waitForTimeout(150)
  await page.keyboard.press('Space')
  await page.waitForTimeout(500)
  for (let i = 0; i < 15; i++) {
    const st = await inMini(page, info.name.slice(0, 2))
    if (st.ok) {
      push({ kind: 'in-mini', id, ...st })
      return true
    }
    await clickStart(page)
    await page.waitForTimeout(280)
  }
  push({ kind: 'in-mini-fail', id, ...(await inMini(page, info.name.slice(0, 2))) })
  return false
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
})
await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing, null, {
  timeout: 180000,
})
await toMenu(page)
await page.waitForFunction(
  () =>
    window.__SAKE_GAME__.textures.exists('float-log') &&
    window.__SAKE_GAME__.textures.exists('wave') &&
    window.__SAKE_GAME__.textures.exists('tilt-block'),
  null,
  { timeout: 60000 },
)

// Ferry AFK
{
  if (await launch(page, 'transit-ferry')) {
    const t0 = Date.now()
    const wait = async (ms) => {
      while (Date.now() - t0 < ms) await page.waitForTimeout(150)
    }
    await wait(5000)
    await shot(page, 'ferry-t05s')
    await wait(15000)
    await shot(page, 'ferry-t15s')
    const art = await page.evaluate(() => {
      const keys = new Set()
      const walk = (o, d = 0) => {
        if (!o || d > 14) return
        if (o.visible && o.texture?.key) keys.add(o.texture.key)
        if (o.list) for (const c of o.list) walk(c, d + 1)
      }
      for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
        if (s?.children?.list) for (const c of s.children.list) walk(c)
      }
      return [...keys].filter((k) => /float|wave|ferry/.test(k))
    })
    push({ kind: 'ferry-art', art })
    await wait(30000)
    await shot(page, 'ferry-t30s')
    const hearts = await page.evaluate(() => {
      let h = null
      const walk = (o, d = 0) => {
        if (!o || d > 14) return
        if (o.text && String(o.text).includes('❤')) h = o.text
        if (o.list) for (const c of o.list) walk(c, d + 1)
      }
      for (const s of window.__SAKE_GAME__.scene.getScenes(true)) {
        if (s?.children?.list) for (const c of s.children.list) walk(c)
      }
      return h
    })
    push({ kind: 'ferry-hearts', hearts, ...(await inMini(page, '渡海')) })
  }
  await quitMini(page)
}

// Tilt
{
  if (await launch(page, 'stall-tilt')) {
    const tiltOk = await page.evaluate(
      () => !!window.__SAKE_GAME__.scene.getScene('practice')?.registry?.get('__tilt')?.gotoRound,
    )
    push({ kind: 'tilt-registry', tiltOk })
    if (tiltOk) {
      await page.evaluate(() =>
        window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt').gotoRound(2),
      )
      await page.waitForTimeout(600)
      await shot(page, 'tilt-round2')
      const r2 = await page.evaluate(() => {
        const r = window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt')
        return { round: r.getRound(), blocks: r.blocks?.length, pits: r.pits?.length }
      })
      push({ kind: 'tilt-r2', ...r2 })
      await page.evaluate(() =>
        window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt').gotoRound(3),
      )
      await page.waitForTimeout(600)
      await shot(page, 'tilt-round3')
      const r3 = await page.evaluate(() => {
        const r = window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt')
        return { round: r.getRound(), blocks: r.blocks?.length, pits: r.pits?.length }
      })
      push({ kind: 'tilt-r3', ...r3 })
    }
  }
  await quitMini(page)
}

fs.writeFileSync(path.join(OUT, 'log-ferry-tilt.json'), JSON.stringify(log, null, 2))
push({ kind: 'done' })
await browser.close()
