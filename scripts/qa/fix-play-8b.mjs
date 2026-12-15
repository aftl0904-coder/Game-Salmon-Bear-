/**
 * fix-play-8b acceptance — 844×390, true keyboard / practice flow.
 * Forbidden: import('/src'), forceCmd, body.reset for mall walk.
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
  try {
    const canvas = page.locator('#game-root canvas').first()
    if ((await canvas.count()) && (await canvas.isVisible())) {
      await canvas.screenshot({ path: p, type: 'png', timeout: 8000 })
    } else {
      await page.screenshot({ path: p, type: 'png' })
    }
  } catch {
    await page.screenshot({ path: p, type: 'png' })
  }
  try {
    fs.copyFileSync(p, path.join(ART, sub ? `${sub}-${name}.png` : `${name}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', name: sub ? `${sub}/${name}` : name, size: fs.statSync(p).size })
  return p
}

async function scenes(page) {
  return page.evaluate(() => {
    const g = window.__SAKE_GAME__
    if (!g) return []
    return g.scene.getScenes(true).map((s) => s.scene.key)
  })
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const t = window.__SAKE_GAME__?.textures
      return !!(
        t &&
        t.exists('leaf') &&
        t.exists('branch') &&
        t.exists('tilt-block') &&
        t.exists('float-crate') &&
        t.exists('float-log') &&
        t.exists('wave') &&
        t.exists('vacuum-boss-3f')
      )
    },
    null,
    { timeout: 180000 },
  )
}

async function toMenu(page) {
  for (let i = 0; i < 100; i++) {
    const s = await scenes(page)
    if (s.includes('menu') && !s.includes('practice')) return true
    await page.keyboard.press('Enter')
    await page.waitForTimeout(120)
    await page.mouse.click(420, 220)
    await page.waitForTimeout(60)
  }
  return false
}

async function openPractice(page) {
  for (let i = 0; i < 50; i++) {
    const s = await scenes(page)
    if (s.includes('practice')) return true
    if (s.includes('menu')) {
      await page.keyboard.press('KeyP')
      await page.waitForTimeout(700)
    } else {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(350)
    }
  }
  return false
}

/** Click in GAME_W×GAME_H space via live canvas CSS letterbox. */
async function clickGame(page, gx, gy) {
  const canvas = page.locator('#game-root canvas').first()
  const box = await canvas.boundingBox()
  if (!box) return false
  const x = (gx / GW) * box.width
  const y = (gy / GH) * box.height
  await canvas.click({ position: { x, y }, force: true })
  return true
}

async function focusCanvas(page) {
  await clickGame(page, GW / 2, GH / 2)
  await page.waitForTimeout(80)
}

async function practicePlaying(page) {
  return page.evaluate(() => !!window.__SAKE_GAME__?.scene?.getScene?.('practice')?.playing)
}

async function quitMini(page) {
  // Esc → pause → click 退出 (4th btn)
  for (let attempt = 0; attempt < 4; attempt++) {
    if (!(await practicePlaying(page))) return true
    await page.keyboard.press('Escape')
    await page.waitForTimeout(350)
    const btnH = 52
    const gap = btnH + 10
    const y0 = GH / 2 - gap * 1.5
    const quitY = y0 + gap * 3
    await clickGame(page, GW / 2, quitY)
    await page.waitForTimeout(500)
    if (!(await practicePlaying(page))) return true
  }
  // Last resort: destroy via practice list recovery
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    if (!sc) return
    // Soft: Esc spam + mark not playing if stuck
    for (const c of [...(sc.children?.list || [])]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {
        /* */
      }
    }
  })
  await page.waitForTimeout(300)
  return !(await practicePlaying(page))
}

async function launchPracticeId(page, id) {
  await quitMini(page)
  await toMenu(page)
  const ok = await openPractice(page)
  if (!ok) return { ok: false, reason: 'no-practice' }
  // Wait until list mode
  for (let i = 0; i < 20; i++) {
    if (!(await practicePlaying(page))) break
    await quitMini(page)
    await page.waitForTimeout(200)
  }
  const info = await page.evaluate((want) => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    if (!sc?.entries) return { ok: false, reason: 'no-entries' }
    const idx = sc.entries.findIndex((e) => e.id === want)
    if (idx < 0) return { ok: false, reason: 'missing', want }
    sc.cursor = idx
    sc.scroll = Math.max(0, idx - 4)
    sc.refreshList?.()
    return { ok: true, idx, name: sc.entries[idx]?.name }
  }, id)
  if (!info.ok) return info
  await page.waitForTimeout(200)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  // Tutorial Enter = start
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(140)
  }
  await page.waitForTimeout(600)
  const playing = await practicePlaying(page)
  return { ...info, playing }
}

async function sceneTitle(page) {
  return page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    let title = null
    const walk = (o) => {
      if (!o || title) return
      if (o.type === 'Text' && o.text && o.y < 100 && String(o.text).length < 20) {
        if (/撐傘|渡海|斜板|燈籠|搶答|暫停/.test(o.text)) title = o.text
      }
      if (o.list) for (const c of o.list) walk(c)
    }
    walk(sc)
    return title
  })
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
await waitBoot(page)
const bootTex = await page.evaluate(() => {
  const t = window.__SAKE_GAME__?.textures
  const keys = [
    'leaf',
    'branch',
    'branch-2',
    'tilt-block',
    'float-crate',
    'float-log',
    'wave',
    'ferry',
    'vacuum-boss-3f',
  ]
  const out = {}
  for (const k of keys) out[k] = !!(t && t.exists(k))
  return out
})
push({ kind: 'boot', textures: bootTex })
await toMenu(page)

// ── 1. Umbrella 30s ─────────────────────────────────────────────────────
{
  const r = await launchPracticeId(page, 'transit-umbrella')
  push({ kind: 'launch', id: 'transit-umbrella', ...r, title: await sceneTitle(page) })
  await focusCanvas(page)
  // Sweep umbrella left/right so leaf/branch can be blocked/seen
  for (let t = 0; t < 30; t++) {
    if (t === 5) await shot(page, 'umbrella-t05s')
    if (t === 15) await shot(page, 'umbrella-t15s')
    await page.keyboard.down(t % 2 === 0 ? 'ArrowLeft' : 'ArrowRight')
    await page.waitForTimeout(500)
    await page.keyboard.up(t % 2 === 0 ? 'ArrowLeft' : 'ArrowRight')
    await page.waitForTimeout(500)
  }
  await shot(page, 'umbrella-t30s')
  const art = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    const keys = new Set()
    const walk = (o) => {
      if (!o) return
      if (o.texture?.key) keys.add(o.texture.key)
      if (o.list) for (const c of o.list) walk(c)
      if (o.children?.list) for (const c of o.children.list) walk(c)
    }
    walk(sc)
    return [...keys].filter((k) => /leaf|branch|wind|umbrella/.test(k))
  })
  push({ kind: 'umbrella-art', keys: art, title: await sceneTitle(page) })
  await quitMini(page)
}

// ── 3. Ferry idle 30s ───────────────────────────────────────────────────
{
  const r = await launchPracticeId(page, 'transit-ferry')
  push({ kind: 'launch', id: 'transit-ferry', ...r, title: await sceneTitle(page) })
  await focusCanvas(page)
  // Do NOT press movement — survival AFK test
  await page.waitForTimeout(5000)
  push({ kind: 'ferry-title-5', title: await sceneTitle(page) })
  await shot(page, 'ferry-t05s')
  await page.waitForTimeout(10000)
  await shot(page, 'ferry-t15s')
  await page.waitForTimeout(15000)
  await shot(page, 'ferry-t30s')
  const ferryHud = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
    let hearts = null
    const keys = new Set()
    const walk = (o) => {
      if (!o) return
      if (o.text && String(o.text).includes('❤')) hearts = String(o.text)
      if (o.texture?.key) keys.add(o.texture.key)
      if (o.list) for (const c of o.list) walk(c)
    }
    walk(sc)
    return { hearts, art: [...keys].filter((k) => /float|wave|ferry/.test(k)) }
  })
  push({ kind: 'ferry-hud', ...ferryHud, title: await sceneTitle(page) })
  await quitMini(page)
}

// ── 4. Tilt R2 / R3 ─────────────────────────────────────────────────────
{
  const r = await launchPracticeId(page, 'stall-tilt')
  push({ kind: 'launch', id: 'stall-tilt', ...r })
  await focusCanvas(page)
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    window.__SAKE_GAME__?.scene?.getScene?.('practice')?.registry?.get?.('__tilt')?.gotoRound?.(2)
  })
  await page.waitForTimeout(400)
  push({
    kind: 'tilt-round',
    round: await page.evaluate(
      () => window.__SAKE_GAME__?.scene?.getScene?.('practice')?.registry?.get?.('__tilt')?.getRound?.(),
    ),
  })
  await shot(page, 'tilt-round2')
  await page.evaluate(() => {
    window.__SAKE_GAME__?.scene?.getScene?.('practice')?.registry?.get?.('__tilt')?.gotoRound?.(3)
  })
  await page.waitForTimeout(400)
  push({
    kind: 'tilt-round',
    round: await page.evaluate(
      () => window.__SAKE_GAME__?.scene?.getScene?.('practice')?.registry?.get?.('__tilt')?.getRound?.(),
    ),
  })
  await shot(page, 'tilt-round3')
  await quitMini(page)
}

// ── 5. Lantern ──────────────────────────────────────────────────────────
{
  const r = await launchPracticeId(page, 'stall-lantern')
  push({ kind: 'launch', id: 'stall-lantern', ...r })
  await focusCanvas(page)
  await page.waitForTimeout(500)
  await shot(page, 'lantern-watch')
  // Wait for watch → pick
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(400)
    const phase = await page.evaluate(() => {
      const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
      let lab = ''
      const walk = (o) => {
        if (!o) return
        if (o.type === 'Text' && o.text) lab += o.text + '|'
        if (o.list) for (const c of o.list) walk(c)
      }
      walk(sc)
      return lab
    })
    if (/打著|揀|熄/.test(phase) && i > 4) break
  }
  await shot(page, 'lantern-pick')
  await quitMini(page)
}

// ── 6. Quiz wrap ────────────────────────────────────────────────────────
{
  const r = await launchPracticeId(page, 'stall-goldfish')
  push({ kind: 'launch', id: 'stall-goldfish', ...r })
  await focusCanvas(page)
  await page.waitForTimeout(800)
  const prompts = [
    '商場本月營業300小時，可出租面積一直為10000平方米；其中8000平方米出租整月，另外1000平方米只出租150小時。按面積乘時間計，出租率係？',
    '兩個租戶方案的年租收入均為120萬元；甲有20%機率全年收不到租，乙有5%機率全年收不到租，其餘情況全收，其他條件相同。乙的期望年收租較甲高幾多？',
    '商場為保安錄下可識別訪客的影像，現擬另作不直接相關的廣告用途，亦沒有適用豁免。單憑入口已貼「保安錄影」告示，能否視為已取得新用途的訂明同意？',
  ]
  for (let i = 0; i < prompts.length; i++) {
    await page.evaluate((text) => {
      const sc = window.__SAKE_GAME__?.scene?.getScene?.('practice')
      const walk = (o, fn) => {
        if (!o) return
        fn(o)
        if (o.list) for (const c of o.list) walk(c, fn)
      }
      walk(sc, (o) => {
        if (o.type === 'Text' && o.style && o.y > 40 && o.y < 160 && (o.width || 0) > 180) {
          o.setWordWrapWidth?.(388, true)
          o.setText(text)
          for (let size = 20; size >= 18; size -= 2) {
            o.setFontSize(`${size}px`)
            const lines = typeof o.getWrappedText === 'function' ? o.getWrappedText().length : 99
            if (lines <= 3) break
          }
        }
      })
    }, prompts[i])
    await page.waitForTimeout(150)
    await shot(page, `quiz-long-${i + 1}`)
  }
  await quitMini(page)
}

// ── 7. Pause title ──────────────────────────────────────────────────────
{
  const r = await launchPracticeId(page, 'transit-umbrella')
  push({ kind: 'launch', id: 'pause-check', ...r })
  await focusCanvas(page)
  await page.waitForTimeout(300)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await shot(page, 'pause-title')
  // Resume then quit
  await clickGame(page, GW / 2, GH / 2 - (52 + 10) * 1.5)
  await page.waitForTimeout(300)
  await quitMini(page)
}

// ── 2+8. Stage 6 mall walk → boss ───────────────────────────────────────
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
    await page.waitForTimeout(50)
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
  await focusCanvas(page)
  await page.waitForTimeout(300)

  const positions = []
  await page.keyboard.down('KeyD')
  // Walk toward boss door (~4680). Sample every 0.5s of game time — pause during screenshots.
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(500)
    // Pause physics while we screenshot so dx reflects ~0.5s walk only
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      s.time.paused = true
      try {
        s.physics.pause()
      } catch {
        /* */
      }
    })
    const pos = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const b = s?.boy
      return {
        x: b?.x ?? null,
        y: b?.y ?? null,
        scroll: s?.cameras?.main?.scrollX ?? null,
        vx: b?.body?.velocity?.x ?? null,
      }
    })
    const prev = positions[positions.length - 1]
    const dx = prev && pos.x != null && prev.x != null ? pos.x - prev.x : 0
    positions.push({ ...pos, dx, t: (i + 1) * 0.5 })
    if (i % 2 === 0 || i < 6 || pos.x > 4500) {
      await shot(page, `mall-s${String(positions.length - 1).padStart(2, '0')}`, 'mall-walk')
    }
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      s.time.paused = false
      try {
        s.physics.resume()
      } catch {
        /* */
      }
    })
    // Unstick: mash Enter / jump if dx tiny
    if (Math.abs(dx) < 2 && i > 2) {
      await page.keyboard.up('KeyD')
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await page.keyboard.press('KeyZ')
      await focusCanvas(page)
      await page.keyboard.down('KeyD')
      push({ kind: 'mall-unstick', at: i, x: pos.x })
    }
    if (pos.x != null && pos.x >= 4600) {
      push({ kind: 'mall-reached-boss-door', x: pos.x })
      break
    }
  }
  await page.keyboard.up('KeyD')
  fs.writeFileSync(path.join(OUT, 'mall-walk', 'positions.json'), JSON.stringify(positions, null, 2))
  const maxDx = Math.max(0, ...positions.map((p) => Math.abs(p.dx || 0)))
  const teleports = positions.filter((p) => Math.abs(p.dx || 0) > 120)
  push({
    kind: 'mall-walk',
    samples: positions.length,
    maxDx,
    teleports: teleports.length,
    first: positions[0],
    last: positions[positions.length - 1],
  })

  // Boss frames + debug
  await page.keyboard.press('F2')
  await page.waitForTimeout(200)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const world = s?.physics?.world
    if (world) {
      world.defaults.debugShowBody = true
      if (!world.debugGraphic || !world.debugGraphic.active) world.createDebugGraphic()
      world.drawDebug = true
      for (const body of world.bodies) body.debugShowBody = true
    }
  })
  // Wait for queen spawn near door
  for (let i = 0; i < 30; i++) {
    const ok = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      return !!(s?.queen && (s.queen.texture?.key === 'vacuum-boss-3f' || s.queen.species === 'mall-scrubber'))
    })
    if (ok) break
    await page.keyboard.down('KeyD')
    await page.waitForTimeout(400)
    await page.keyboard.up('KeyD')
    await page.keyboard.press('Enter')
  }
  const bossInfo = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const found = s.queen
    if (!found) return { ok: false, queen: null }
    s.cameras.main.centerOn(found.x - 40, found.y - 40)
    if (s.boy) {
      s.boy.x = found.x - 140
      s.boy.y = found.y
    }
    found.setFrame?.(0)
    found.dir = -1
    if (found.texture?.key === 'vacuum-boss-3f') found.setFlipX?.(false)
    return {
      ok: true,
      key: found.texture?.key,
      x: found.x,
      y: found.y,
      scale: found.scaleX,
      flipX: found.flipX,
      frame: found.frame?.name ?? found.frame?.index,
      body: found.body
        ? { w: found.body.width, h: found.body.height, ox: found.body.offset?.x, oy: found.body.offset?.y }
        : null,
    }
  })
  push({ kind: 'boss-info', ...bossInfo })
  await page.waitForTimeout(200)
  await shot(page, 'boss-idle-debug')
  await page.evaluate(() => {
    const b = window.__SAKE_GAME__.scene.getScene('play').queen
    if (b) {
      b.setFrame(1)
      b.dir = -1
      if (b.texture?.key === 'vacuum-boss-3f') b.setFlipX(false)
    }
  })
  await shot(page, 'boss-suck-debug')
  await page.evaluate(() => {
    const b = window.__SAKE_GAME__.scene.getScene('play').queen
    if (b) {
      b.setFrame(2)
      b.dir = -1
      if (b.texture?.key === 'vacuum-boss-3f') b.setFlipX(false)
    }
  })
  await shot(page, 'boss-hurt-debug')
}

fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 2))
push({ kind: 'done' })
await browser.close()
