/**
 * fix-play-8b focused recapture — lantern / umbrella leaf / ferry / pause / mall+boss.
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
  const canvas = page.locator('#game-root canvas').first()
  try {
    await canvas.screenshot({ path: p, type: 'png', timeout: 8000 })
  } catch {
    await page.screenshot({ path: p, type: 'png' })
  }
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
  await canvas.click({ position: { x: (gx / GW) * box.width, y: (gy / GH) * box.height }, force: true })
}

async function waitAssets(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return (
        t &&
        t.exists('leaf') &&
        t.exists('branch') &&
        t.exists('float-crate') &&
        t.exists('float-log') &&
        t.exists('wave') &&
        t.exists('lantern-red') &&
        t.exists('lantern-blue') &&
        t.exists('tilt-block') &&
        t.exists('vacuum-boss-3f')
      )
    },
    null,
    { timeout: 180000 },
  )
}

async function toMenu(page) {
  for (let i = 0; i < 80; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (s?.includes('menu') && !s?.includes('practice')) return
    await page.keyboard.press('Enter')
    await page.waitForTimeout(120)
  }
}

async function openPractice(page) {
  for (let i = 0; i < 40; i++) {
    const s = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((x) => x.scene.key),
    )
    if (s?.includes('practice')) return true
    if (s?.includes('menu')) await page.keyboard.press('KeyP')
    else await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
  }
  return false
}

async function playing(page) {
  return page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
}

async function quitMini(page) {
  for (let a = 0; a < 5; a++) {
    if (!(await playing(page))) return
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    const btnH = 52
    const gap = btnH + 10
    const y0 = GH / 2 - gap * 1.5
    await clickGame(page, GW / 2, y0 + gap * 3)
    await page.waitForTimeout(450)
  }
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
  await page.waitForTimeout(300)
  const info = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    if (!sc?.entries?.length) return { ok: false, reason: 'no-entries' }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, reason: 'missing', want }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    try {
      sc.refreshList?.()
    } catch {
      /* list text may not be ready */
    }
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  push({ kind: 'launch', id, ...info })
  if (!info.ok) return false
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(140)
  }
  await clickGame(page, GW / 2, GH / 2)
  await page.waitForTimeout(500)
  return playing(page)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
})
await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
await waitAssets(page)
push({
  kind: 'boot',
  textures: await page.evaluate(() => {
    const t = window.__SAKE_GAME__.textures
    return Object.fromEntries(
      ['leaf', 'branch', 'branch-2', 'float-crate', 'float-log', 'wave', 'lantern-red', 'lantern-blue', 'vacuum-boss-3f'].map(
        (k) => [k, t.exists(k)],
      ),
    )
  }),
})

// Umbrella — wait until a leaf/branch image is live, then shot
{
  await launch(page, 'transit-umbrella')
  let saw = false
  for (let t = 0; t < 40; t++) {
    await page.keyboard.down(t % 2 ? 'ArrowLeft' : 'ArrowRight')
    await page.waitForTimeout(400)
    await page.keyboard.up(t % 2 ? 'ArrowLeft' : 'ArrowRight')
    const hit = await page.evaluate(() => {
      const sc = window.__SAKE_GAME__.scene.getScene('practice')
      const keys = []
      const walk = (o) => {
        if (!o) return
        if (o.visible && o.texture?.key && /^(leaf|branch)/.test(o.texture.key)) keys.push(o.texture.key)
        if (o.list) for (const c of o.list) walk(c)
      }
      walk(sc)
      return keys
    })
    if (t === 5) await shot(page, 'umbrella-t05s')
    if (hit.length && !saw) {
      saw = true
      await shot(page, 'umbrella-leaf-branch')
      push({ kind: 'umbrella-visible', keys: hit })
    }
    if (t === 29) await shot(page, 'umbrella-t30s')
  }
  if (!saw) push({ kind: 'umbrella-visible', keys: [] })
  await quitMini(page)
}

// Ferry AFK
{
  await launch(page, 'transit-ferry')
  await page.waitForTimeout(5000)
  await shot(page, 'ferry-t05s')
  // Wait until float art visible
  for (let i = 0; i < 20; i++) {
    const art = await page.evaluate(() => {
      const sc = window.__SAKE_GAME__.scene.getScene('practice')
      const keys = []
      const walk = (o) => {
        if (!o) return
        if (o.visible && o.texture?.key && /float|wave|ferry/.test(o.texture.key)) keys.push(o.texture.key)
        if (o.list) for (const c of o.list) walk(c)
      }
      walk(sc)
      return [...new Set(keys)]
    })
    if (art.includes('float-crate') || art.includes('float-log') || art.includes('wave')) {
      push({ kind: 'ferry-art', art })
      break
    }
    await page.waitForTimeout(500)
  }
  await page.waitForTimeout(5000)
  await shot(page, 'ferry-t15s')
  await page.waitForTimeout(15000)
  await shot(page, 'ferry-t30s')
  const hearts = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('practice')
    let h = null
    const walk = (o) => {
      if (!o) return
      if (o.text && String(o.text).includes('❤')) h = o.text
      if (o.list) for (const c of o.list) walk(c)
    }
    walk(sc)
    return h
  })
  push({ kind: 'ferry-hearts', hearts })
  await quitMini(page)
}

// Lantern
{
  await launch(page, 'stall-lantern')
  await page.waitForTimeout(700)
  await shot(page, 'lantern-watch')
  await page.waitForTimeout(4500)
  await shot(page, 'lantern-pick')
  await quitMini(page)
}

// Tilt R2/R3
{
  await launch(page, 'stall-tilt')
  await page.waitForTimeout(400)
  await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt')?.gotoRound?.(2),
  )
  await page.waitForTimeout(400)
  await shot(page, 'tilt-round2')
  await page.evaluate(() =>
    window.__SAKE_GAME__.scene.getScene('practice').registry.get('__tilt')?.gotoRound?.(3),
  )
  await page.waitForTimeout(400)
  await shot(page, 'tilt-round3')
  await quitMini(page)
}

// Pause title
{
  await launch(page, 'transit-umbrella')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(350)
  await shot(page, 'pause-title')
  await quitMini(page)
}

// Mall walk — no physics pause; coords every 0.5s; sparse shots
{
  await toMenu(page)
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
  const positions = []
  await page.keyboard.down('KeyD')
  for (let i = 0; i < 100; i++) {
    const t0 = Date.now()
    await page.waitForTimeout(500)
    const pos = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      return { x: s.boy?.x ?? null, y: s.boy?.y ?? null, scroll: s.cameras.main.scrollX, vx: s.boy?.body?.velocity?.x ?? null }
    })
    const prev = positions[positions.length - 1]
    const dx = prev && pos.x != null && prev.x != null ? pos.x - prev.x : 0
    positions.push({ ...pos, dx, wallMs: Date.now() - t0, t: (i + 1) * 0.5 })
    if (i % 5 === 0) await shot(page, `mall-s${String(i).padStart(2, '0')}`, 'mall-walk')
    if (Math.abs(dx) < 3 && i > 3) {
      await page.keyboard.up('KeyD')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowUp')
      await page.keyboard.down('KeyD')
      push({ kind: 'unstick', i, x: pos.x })
    }
    if (pos.x != null && pos.x >= 4600) {
      push({ kind: 'reached-door', x: pos.x })
      break
    }
  }
  await page.keyboard.up('KeyD')
  fs.writeFileSync(path.join(OUT, 'mall-walk', 'positions.json'), JSON.stringify(positions, null, 2))
  const maxDx = Math.max(0, ...positions.map((p) => Math.abs(p.dx || 0)))
  push({
    kind: 'mall-walk',
    samples: positions.length,
    maxDx,
    teleports: positions.filter((p) => Math.abs(p.dx || 0) > 120).length,
    first: positions[0],
    last: positions[positions.length - 1],
  })

  // Force boss reveal for frame shots (walk evidence is separate)
  await page.keyboard.press('F2')
  await page.waitForTimeout(100)
  const bossInfo = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const world = s.physics?.world
    if (world) {
      world.defaults.debugShowBody = true
      if (!world.debugGraphic || !world.debugGraphic.active) world.createDebugGraphic()
      world.drawDebug = true
      for (const body of world.bodies) body.debugShowBody = true
    }
    const b = s.boss
    if (b && typeof s.queenReveal === 'function') {
      s.bossOn = true
      s.queenReveal(b, { skipCutscene: true })
    }
    const q = s.queen
    if (!q) return { ok: false }
    s.cameras.main.centerOn(q.x - 40, q.y - 40)
    if (s.boy) {
      s.boy.x = q.x - 140
      s.boy.y = q.y
    }
    q.setFrame?.(0)
    q.dir = -1
    if (q.texture?.key === 'vacuum-boss-3f') q.setFlipX(false)
    return {
      ok: true,
      key: q.texture?.key,
      scale: q.scaleX,
      flipX: q.flipX,
      body: q.body ? { w: q.body.width, h: q.body.height, ox: q.body.offset.x, oy: q.body.offset.y } : null,
    }
  })
  push({ kind: 'boss-info', ...bossInfo })
  await page.waitForTimeout(300)
  await shot(page, 'boss-idle-debug')
  await page.evaluate(() => {
    const q = window.__SAKE_GAME__.scene.getScene('play').queen
    if (q) {
      q.setFrame(1)
      q.dir = -1
      if (q.texture?.key === 'vacuum-boss-3f') q.setFlipX(false)
    }
  })
  await shot(page, 'boss-suck-debug')
  await page.evaluate(() => {
    const q = window.__SAKE_GAME__.scene.getScene('play').queen
    if (q) {
      q.setFrame(2)
      q.dir = -1
      if (q.texture?.key === 'vacuum-boss-3f') q.setFlipX(false)
    }
  })
  await shot(page, 'boss-hurt-debug')
}

fs.writeFileSync(path.join(OUT, 'log-recapture.json'), JSON.stringify(log, null, 2))
push({ kind: 'done' })
await browser.close()
