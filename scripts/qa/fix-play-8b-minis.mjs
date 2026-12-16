/**
 * fix-play-8b — recapture ferry / tilt / lantern with title verification.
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
  const canvas = page.locator('#game-root canvas').first()
  try {
    await canvas.screenshot({ path: p, type: 'png', timeout: 8000 })
  } catch {
    await page.screenshot({ path: p, type: 'png' })
  }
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

function collectTexts(sc) {
  const texts = []
  const walk = (o, d = 0) => {
    if (!o || d > 14) return
    if (typeof o.text === 'string' && o.text.trim()) texts.push(o.text)
    if (o.list) for (const c of o.list) walk(c, d + 1)
  }
  if (sc?.children?.list) for (const c of sc.children.list) walk(c)
  else walk(sc)
  return texts
}

async function titleOf(page) {
  return page.evaluate(() => {
    const texts = []
    const walk = (o, d = 0) => {
      if (!o || d > 14) return
      if (typeof o.text === 'string' && o.text.trim()) texts.push(o.text)
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__?.scene?.getScenes?.(true) || []) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return texts.slice(0, 40)
  })
}

async function waitAssets(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => window.__SAKE_GAME__?.scene?.getScene?.('boot')?.finishing === true,
    null,
    { timeout: 180000 },
  )
  for (let i = 0; i < 100; i++) {
    const keys = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (keys?.includes('menu')) break
    await page.keyboard.press('Enter')
    await page.waitForTimeout(100)
  }
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return (
        t &&
        t.exists('leaf') &&
        t.exists('float-crate') &&
        t.exists('float-log') &&
        t.exists('wave') &&
        t.exists('tilt-block') &&
        t.exists('lantern-red')
      )
    },
    null,
    { timeout: 180000 },
  )
}

async function toMenu(page) {
  for (let i = 0; i < 100; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (s?.includes('menu') && !s?.includes('practice')) return
    await page.keyboard.press('Enter')
    await page.waitForTimeout(100)
  }
}

async function openPractice(page) {
  for (let i = 0; i < 40; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (s?.includes('practice')) return true
    if (s?.includes('menu')) {
      await clickGame(page, GW / 2, GH / 2)
      await page.keyboard.press('KeyP')
    } else await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
  }
  return false
}

async function quitMini(page) {
  for (let a = 0; a < 6; a++) {
    const playing = await page.evaluate(
      () => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing,
    )
    if (!playing) return
    await page.keyboard.press('Escape')
    await page.waitForTimeout(280)
    const btnH = 52
    const gap = btnH + 10
    const y0 = GH / 2 - gap * 1.5
    await clickGame(page, GW / 2, y0 + gap * 3)
    await page.waitForTimeout(400)
  }
}

/** Click tutorial 「開始」 via locating the Text object, else keyboard. */
async function clickTutorialStart(page) {
  const pos = await page.evaluate(() => {
    let hit = null
    const walk = (o, d = 0) => {
      if (!o || d > 14 || hit) return
      if (typeof o.text === 'string' && o.text.includes('開始') && o.visible !== false) {
        hit = { x: o.x, y: o.y }
      }
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const s of window.__SAKE_GAME__?.scene?.getScenes?.(true) || []) {
      if (s?.children?.list) for (const c of s.children.list) walk(c)
    }
    return hit
  })
  if (pos) await clickGame(page, pos.x, pos.y)
  else await clickGame(page, GW / 2 - 80, GH - 56)
  await page.waitForTimeout(80)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(60)
  await page.keyboard.press('Space')
}

async function launch(page, id) {
  await quitMini(page)
  await toMenu(page)
  await openPractice(page)
  await page.waitForFunction(
    () => (window.__SAKE_GAME__?.scene?.getScene?.('practice')?.entries?.length ?? 0) > 0,
    null,
    { timeout: 15000 },
  )
  await page.waitForTimeout(250)
  const info = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    if (!sc?.entries?.length) return { ok: false, reason: 'no-entries' }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0)
      return { ok: false, reason: 'missing', want, sample: sc.entries.slice(0, 8).map((e) => e.id) }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    try {
      sc.refreshList?.()
    } catch {
      /* */
    }
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  push({ kind: 'launch', id, ...info })
  if (!info.ok) return false
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  // Dismiss tutorial card
  for (let i = 0; i < 8; i++) {
    await clickTutorialStart(page)
    await page.waitForTimeout(200)
    const titles = await titleOf(page)
    // Left tutorial once title of the mini is visible and 「開始」 gone
    if (
      titles.some((t) => t.includes(info.name?.slice(0, 2) || '渡')) &&
      !titles.some((t) => t.includes('▶ 開始'))
    ) {
      break
    }
  }
  await page.waitForTimeout(400)
  return page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
}

async function assertPlaying(page, needle) {
  let hit = false
  let titles = []
  let ok = false
  for (let i = 0; i < 20; i++) {
    ok = await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
    titles = await titleOf(page)
    hit = (titles || []).some((t) => String(t).includes(needle))
    const onTutorial = (titles || []).some((t) => String(t).includes('▶ 開始'))
    if (ok && hit && !onTutorial) break
    await clickTutorialStart(page)
    await page.waitForTimeout(250)
  }
  push({ kind: 'assert', needle, ok, hit, titles: titles.slice(0, 12) })
  return ok && hit
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  // Do NOT set mg-seen all — we need the real tutorial→start flow.
})
await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
await waitAssets(page)
push({
  kind: 'boot',
  textures: await page.evaluate(() => {
    const t = window.__SAKE_GAME__.textures
    return Object.fromEntries(
      ['leaf', 'branch', 'branch-2', 'float-crate', 'float-log', 'wave', 'tilt-block', 'lantern-red'].map(
        (k) => [k, t.exists(k)],
      ),
    )
  }),
})

// —— Ferry AFK 30s ——
{
  const ok = await launch(page, 'transit-ferry')
  if (!(await assertPlaying(page, '渡海'))) {
    push({ kind: 'ferry-fail', ok })
  } else {
    const t0 = Date.now()
    const waitUntil = async (ms) => {
      while (Date.now() - t0 < ms) await page.waitForTimeout(200)
    }
    await waitUntil(5000)
    await shot(page, 'ferry-t05s')
    await waitUntil(15000)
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
    push({ kind: 'ferry-art-15s', art })
    await waitUntil(30000)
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
    push({ kind: 'ferry-hearts', hearts, titles: await titleOf(page) })
  }
  await quitMini(page)
}

// —— Lantern ——
{
  const ok = await launch(page, 'stall-lantern')
  if (!(await assertPlaying(page, '燈籠'))) {
    push({ kind: 'lantern-fail', ok })
  } else {
    await page.waitForTimeout(600)
    await shot(page, 'lantern-watch')
    for (let i = 0; i < 40; i++) {
      const titles = await titleOf(page)
      if ((titles || []).some((t) => String(t).includes('打著'))) break
      await page.waitForTimeout(250)
    }
    await shot(page, 'lantern-pick')
    push({ kind: 'lantern-titles', titles: await titleOf(page) })
  }
  await quitMini(page)
}

// —— Tilt R2 / R3 ——
{
  const ok = await launch(page, 'stall-tilt')
  if (!(await assertPlaying(page, '斜'))) {
    push({ kind: 'tilt-titles-fallback', titles: await titleOf(page), ok })
  }
  const tiltOk = await page.evaluate(() => {
    const r = window.__SAKE_GAME__.scene.getScene('practice')?.registry?.get('__tilt')
    return !!r?.gotoRound
  })
  push({ kind: 'tilt-registry', tiltOk })
  if (tiltOk) {
    await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt').gotoRound(2),
    )
    await page.waitForTimeout(500)
    await shot(page, 'tilt-round2')
    const info2 = await page.evaluate(() => {
      const r = window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt')
      return { round: r?.getRound?.(), blocks: r?.blocks?.length, pits: r?.pits?.length }
    })
    push({ kind: 'tilt-r2', ...info2, titles: await titleOf(page) })
    await page.evaluate(() =>
      window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt').gotoRound(3),
    )
    await page.waitForTimeout(500)
    await shot(page, 'tilt-round3')
    const info3 = await page.evaluate(() => {
      const r = window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt')
      return { round: r?.getRound?.(), blocks: r?.blocks?.length, pits: r?.pits?.length }
    })
    push({ kind: 'tilt-r3', ...info3, titles: await titleOf(page) })
  }
  await quitMini(page)
}

fs.writeFileSync(path.join(OUT, 'log-minis.json'), JSON.stringify(log, null, 2))
push({ kind: 'done' })
await browser.close()
