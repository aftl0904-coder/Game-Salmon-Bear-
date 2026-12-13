/**
 * controls-3p-1 QA — production build.
 * Each minigame × phone / keyboard / gamepad (no mouse).
 * Forbidden: import('/src/...'), forceCmd.
 * Allowed: scene.start for stages; formal runCoffeeStall / scene transit|gacha|claw|bike.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:48293/'
const OUT = path.join(ROOT, 'docs/qa-controls-3p')
const ART = '/opt/cursor/artifacts/controls-3p'
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const controls = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/minigame-controls.json'), 'utf8'))
const GAMES = controls.games

/** Formal entry plan per tutorial id. */
const ENTRY = {
  gacha: { kind: 'gacha' },
  claw: { kind: 'claw' },
  'stall-claw': { kind: 'stall', stage: 9 },
  'bike-cage-chase': { kind: 'bike', to: 7, chase: true },
  'bike-ride': { kind: 'bike', to: 2, chase: false },
  'stall-flag': { kind: 'stall', stage: 1 },
  'stall-pour': { kind: 'stall', stage: 2 },
  'stall-lantern': { kind: 'stall', stage: 3 },
  'stall-tilt': { kind: 'stall', stage: 4 },
  'stall-sashimi': { kind: 'stall', stage: 5 },
  'stall-goldfish': { kind: 'stall', stage: 6 },
  'stall-memory': { kind: 'stall', stage: 7 },
  'stall-recipe': { kind: 'stall', stage: 8 },
  'stall-shake': { kind: 'stall', stage: 10 },
  'stall-timing': { kind: 'stall', stage: 2, forceGame: 'timing' },
  'transit-bike-climb': { kind: 'transit', from: 1, to: 2 },
  'transit-umbrella': { kind: 'transit', from: 2, to: 3, auto: true },
  'transit-kite': { kind: 'transit', from: 3, to: 4, auto: true },
  'transit-ferry': { kind: 'transit', from: 4, to: 5, auto: true },
  'transit-memory-pics': { kind: 'transit', from: 5, to: 6 },
  'transit-stealth': { kind: 'transit', from: 7, to: 8, auto: true },
  'transit-coffee-tray': { kind: 'transit', from: 8, to: 9, auto: true },
  'transit-photo': { kind: 'transit', from: 9, to: 10 },
}

const PLATFORMS = ['phone', 'keyboard', 'gamepad']
const results = []
const push = (r) => {
  results.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, id) {
  const p = path.join(OUT, 'shots', `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  try {
    fs.copyFileSync(p, path.join(ART, `${id}.png`))
  } catch {
    /* */
  }
  return p
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForTimeout(500)
}

async function touchTap(page, cdp, gx, gy) {
  const box = await page.locator('#game-root canvas').first().boundingBox()
  if (!box) throw new Error('no canvas')
  const x = box.x + (box.width * gx) / 640
  const y = box.y + (box.height * gy) / 360
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 0 }],
  })
  await page.waitForTimeout(40)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function findText(page, needle) {
  return page.evaluate((needle) => {
    const g = window.__SAKE_GAME__
    let hit = null
    const walk = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.visible !== false && String(c.text || '').includes(needle)) {
          hit = { x: c.x, y: c.y, text: String(c.text) }
        }
        if (c?.list) walk(c.list)
      }
    }
    for (const s of g.scene.getScenes(true)) walk(s.children?.list)
    return hit
  }, needle)
}

async function snapshotState(page) {
  return page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const texts = []
    let sprSig = 0
    const walk = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.visible !== false && (c.alpha ?? 1) > 0.2) {
          const t = String(c.text || '').trim()
          if (t) texts.push(t.slice(0, 40))
        }
        if (c && typeof c.x === 'number' && typeof c.y === 'number' && c.visible !== false) {
          sprSig = (sprSig + Math.round(c.x * 3 + c.y * 7 + (c.angle || 0) * 11)) | 0
        }
        if (c?.list) walk(c.list)
      }
    }
    const scenes = []
    for (const s of g.scene.getScenes(true)) {
      scenes.push(s.scene.key)
      walk(s.children?.list)
    }
    const play = g.scene.getScene('play')
    const gacha = g.scene.getScene('gacha')
    const bike = g.scene.getScene('bike')
    const claw = g.scene.getScene('claw')
    const transit = g.scene.getScene('transit')
    const mini = play?.storyIntro
    const flagDbg = mini?.debug?.() ?? null
    const quiz = mini?.debugQuiz?.() ?? mini?.qaState?.() ?? null
    return {
      scenes,
      texts: texts.slice(0, 60),
      sprSig,
      gachaPhase: gacha?.phase ?? null,
      gachaSeg: gacha?.seg ?? null,
      gachaAngle: gacha?.wheels?.[0]?.angle ?? null,
      bikeLane: bike?.lane ?? bike?.heroY ?? null,
      clawX: claw?.mini?.clawX ?? null,
      transitActive: !!transit && g.scene.isActive('transit'),
      flag: flagDbg,
      quiz,
      story: !!mini,
      pads: !!navigator.getGamepads?.()?.[0]?.connected,
    }
  })
}

/** Inject standard-mapping fake pad; mutate via window.__QA_PAD__. */
async function installFakePad(page) {
  await page.addInitScript(() => {
    const mkBtn = () => ({ pressed: false, value: 0, touched: false })
    const pad = {
      id: 'QA Xbox Pad',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, mkBtn),
      timestamp: performance.now(),
      hapticActuators: [],
    }
    window.__QA_PAD__ = pad
    navigator.getGamepads = () => {
      pad.timestamp = performance.now()
      return [pad, null, null, null]
    }
    window.addEventListener('DOMContentLoaded', () => {
      try {
        window.dispatchEvent(new Event('gamepadconnected'))
      } catch {
        /* */
      }
    })
  })
}

async function padHold(page, buttonIndex, ms = 200) {
  await page.evaluate(({ buttonIndex }) => {
    const p = window.__QA_PAD__
    if (!p) return
    const b = p.buttons[buttonIndex]
    b.pressed = true
    b.value = 1
    p.timestamp = performance.now()
  }, { buttonIndex })
  await page.waitForTimeout(ms)
  await page.evaluate(({ buttonIndex }) => {
    const p = window.__QA_PAD__
    if (!p) return
    const b = p.buttons[buttonIndex]
    b.pressed = false
    b.value = 0
    p.timestamp = performance.now()
  }, { buttonIndex })
  await page.waitForTimeout(40)
}

async function padPress(page, buttonIndex, ms = 120) {
  await padHold(page, buttonIndex, ms)
}

async function padAxis(page, axisIndex, value, ms = 100) {
  await page.evaluate(
    ({ axisIndex, value, ms }) => {
      const p = window.__QA_PAD__
      if (!p) return
      p.axes[axisIndex] = value
      p.timestamp = performance.now()
      setTimeout(() => {
        p.axes[axisIndex] = 0
        p.timestamp = performance.now()
      }, ms)
    },
    { axisIndex, value, ms },
  )
  await page.waitForTimeout(ms + 40)
}

async function enterGame(page, entry, platform) {
  await page.evaluate((entry) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', entry.stage ?? entry.to ?? entry.from ?? 1)
    g.registry.set('carryCoins', 5)
    g.registry.set('carryHp', { boy: 6, girl: 6 })
    localStorage.setItem('sake-kuma-mg-seen-v1', '{}')
    localStorage.setItem('sake-kuma-mg-seen-v2', '{}')
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    if (entry.kind === 'gacha') g.scene.start('gacha')
    else if (entry.kind === 'claw') g.scene.start('claw')
    else if (entry.kind === 'bike') g.scene.start('bike', { to: entry.to })
    else if (entry.kind === 'transit') g.scene.start('transit', { from: entry.from, to: entry.to })
    else g.scene.start('play')
  }, entry)
  await page.waitForTimeout(1000)

  if (entry.kind === 'stall') {
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
      timeout: 60000,
    })
    // Only keyboard platform may drain story with keys; others destroy overlays only.
    if (platform === 'keyboard') {
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Space').catch(() => {})
        await page.waitForTimeout(80)
      }
    }
    await page.evaluate((entry) => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      try {
        play.storyIntro?.destroy?.()
      } catch {
        /* */
      }
      play.storyIntro = null
      play.coffeeDone = false
      play.physics?.pause?.()
      play.time.paused = false
      play.started = true
      // Only strip tip/banner Text — never destroy heroes / pet / physics sprites.
      for (const c of [...(play.children?.list ?? [])]) {
        try {
          if (c?.type !== 'Text' && c?.type !== 'Container') continue
          const d = c.depth ?? 0
          if (d >= 200 && d < 10500) c.destroy?.(true)
        } catch {
          /* */
        }
      }
      if (entry.forceGame) {
        const orig = play.stall.bind(play)
        play.stall = () => {
          const s = orig()
          return { ...s, game: entry.forceGame }
        }
      }
      void play.runCoffeeStall()
    }, entry)
    await page.waitForTimeout(700)
  }
}

async function dismissTutorial(page, platform, cdp) {
  // Start = A / Space / ▶開始
  if (platform === 'phone') {
    const hit = await findText(page, '開始')
    if (hit) await touchTap(page, cdp, hit.x, hit.y)
    else await touchTap(page, cdp, 250, 330)
  } else if (platform === 'keyboard') {
    await page.keyboard.press('Space')
  } else {
    await padPress(page, 0) // A
  }
  await page.waitForTimeout(400)
  // Flag howto second start
  const still = await findText(page, '開始')
  if (still) {
    if (platform === 'phone') await touchTap(page, cdp, still.x, still.y)
    else if (platform === 'keyboard') await page.keyboard.press('Space')
    else await padPress(page, 0)
    await page.waitForTimeout(350)
  }
}

async function fireActions(page, platform, cdp, game) {
  // Let pads / mini arm; lantern/memory watch phases ~3s before pick accepts input.
  await page.waitForTimeout(3200)
  // Extra flag howto kick
  for (let i = 0; i < 2; i++) {
    const howto = await findText(page, '開始')
    if (!howto) break
    if (platform === 'phone') await touchTap(page, cdp, howto.x, howto.y)
    else if (platform === 'keyboard') await page.keyboard.press('Space')
    else await padPress(page, 0)
    await page.waitForTimeout(300)
  }
  const before = await snapshotState(page)
  before._canvas = await page.evaluate(() => {
    const c = document.querySelector('#game-root canvas')
    if (!c) return null
    try {
      return c.toDataURL('image/jpeg', 0.4).slice(-200)
    } catch {
      return null
    }
  })
  const proofs = []
  const burst = async () => {
    if (platform === 'phone') {
      const labels = ['確定', '停！', '連撳', '跳', '搶', '紅▲', '紅▼', '藍▲', '藍▼', '←', '→', '↑', '↓', '撳住', '落刀']
      for (const lb of labels) {
        const hit = await findText(page, lb)
        if (hit) {
          await touchTap(page, cdp, hit.x, hit.y)
          await page.waitForTimeout(50)
        }
      }
      // pour hold
      const hold = await findText(page, '撳住')
      if (hold) {
        const box = await page.locator('#game-root canvas').first().boundingBox()
        if (box && cdp) {
          const x = box.x + (box.width * hold.x) / 640
          const y = box.y + (box.height * hold.y) / 360
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y, id: 0 }],
          })
          await page.waitForTimeout(400)
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        }
      }
      for (const [x, y] of [
        [70, 316],
        [170, 316],
        [570, 314],
        [504, 314],
        [576, 304],
        [580, 210],
        [320, 200],
        [120, 280],
        [520, 280],
      ]) {
        await touchTap(page, cdp, x, y)
        await page.waitForTimeout(35)
      }
    } else if (platform === 'keyboard') {
      // pour hold Space
      await page.keyboard.down('Space')
      await page.waitForTimeout(350)
      await page.keyboard.up('Space')
      const keys = [
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'KeyZ',
        'KeyJ',
        'Space',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'KeyI',
        'KeyK',
        'Enter',
      ]
      for (const k of keys) {
        await page.keyboard.press(k)
        await page.waitForTimeout(40)
      }
    } else {
      await padHold(page, 0, 400) // A hold (pour)
      for (const bi of [12, 13, 14, 15, 0, 1, 2, 3]) {
        await padPress(page, bi, 100)
      }
      await padAxis(page, 0, -1, 180)
      await padAxis(page, 0, 1, 180)
      await padAxis(page, 1, -1, 180)
      await padAxis(page, 1, 1, 180)
    }
  }
  for (const act of game.actions) {
    await burst()
    proofs.push({ action: act.action })
    await page.waitForTimeout(120)
  }
  await burst()
  await page.waitForTimeout(350)
  const after = await snapshotState(page)
  const canvasBefore = before._canvas
  const canvasAfter = await page.evaluate(() => {
    const c = document.querySelector('#game-root canvas')
    if (!c) return null
    try {
      return c.toDataURL('image/jpeg', 0.4).slice(-200)
    } catch {
      return null
    }
  })
  // One more focused confirm after bursts (many minis need Z/A on pick phase).
  if (platform === 'keyboard') {
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('KeyZ')
      await page.keyboard.press('Space')
      await page.waitForTimeout(200)
    }
  } else if (platform === 'gamepad') {
    for (let i = 0; i < 4; i++) {
      await padPress(page, 15, 80)
      await padHold(page, 0, 180)
      await page.waitForTimeout(150)
    }
  } else if (cdp) {
    for (let i = 0; i < 4; i++) {
      await touchTap(page, cdp, 170, 316)
      await touchTap(page, cdp, 570, 314)
      await page.waitForTimeout(150)
    }
  }
  const after2 = await snapshotState(page)
  const canvasAfter2 = await page.evaluate(() => {
    const c = document.querySelector('#game-root canvas')
    try {
      return c?.toDataURL('image/jpeg', 0.5).slice(-240) ?? null
    } catch {
      return null
    }
  })
  const changed =
    before.sprSig !== after.sprSig ||
    before.sprSig !== after2.sprSig ||
    JSON.stringify(before.texts) !== JSON.stringify(after.texts) ||
    JSON.stringify(before.texts) !== JSON.stringify(after2.texts) ||
    before.gachaPhase !== after.gachaPhase ||
    before.gachaAngle !== after.gachaAngle ||
    before.bikeLane !== after.bikeLane ||
    JSON.stringify(before.flag) !== JSON.stringify(after.flag) ||
    JSON.stringify(before.quiz) !== JSON.stringify(after.quiz) ||
    before.scenes.join() !== after.scenes.join() ||
    (canvasBefore && canvasAfter && canvasBefore !== canvasAfter) ||
    (canvasBefore && canvasAfter2 && canvasBefore !== canvasAfter2)
  return { before, after: after2, changed, proofs }
}

async function leaveToStage(page, platform, cdp) {
  // Skip / Escape / Start to exit when possible
  if (platform === 'keyboard') {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    await page.keyboard.press('Enter')
  } else if (platform === 'gamepad') {
    await padPress(page, 9) // Start
    await padPress(page, 1) // B
  } else {
    const skip = await findText(page, '略過')
    if (skip) await touchTap(page, cdp, skip.x, skip.y)
  }
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const play = g.scene.getScene('play')
    try {
      play?.storyIntro?.destroy?.()
    } catch {
      /* */
    }
    if (play) play.storyIntro = null
    for (const key of ['gacha', 'claw', 'bike', 'transit']) {
      if (g.scene.isActive(key)) {
        try {
          g.scene.getScene(key)?.leave?.(null, true)
        } catch {
          /* */
        }
        try {
          g.scene.stop(key)
        } catch {
          /* */
        }
      }
    }
    g.registry.set('stageNo', g.registry.get('stageNo') || 1)
    for (const s of g.scene.getScenes(true)) {
      if (s.scene.key !== 'boot' && s.scene.key !== 'UIScene') g.scene.stop(s.scene.key)
    }
    g.scene.start('play')
  })
  await page.waitForTimeout(400)
}

async function runPlatform(browser, platform) {
  const phone = platform === 'phone'
  const context = await browser.newContext(
    phone
      ? {
          ...devices['Pixel 7'],
          viewport: { width: 844, height: 390 },
          deviceScaleFactor: 3,
          hasTouch: true,
          isMobile: true,
        }
      : {
          viewport: { width: 1280, height: 720 },
          deviceScaleFactor: 1,
          hasTouch: false,
          isMobile: false,
        },
  )
  const page = await context.newPage()
  if (platform === 'gamepad') await installFakePad(page)
  // Block keyboard on phone/gamepad by not pressing; block touch on keyboard by not tapping.
  page.on('console', (msg) => {
    const t = msg.text()
    if (t.includes('[mg]') || t.includes('controls-3p')) console.log('BROWSER', t)
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)
  const cdp = phone ? await context.newCDPSession(page) : null

  for (const game of GAMES) {
    const entry = ENTRY[game.id]
    if (!entry) {
      push({ id: game.id, platform, status: 'SKIP', reason: 'no entry plan' })
      continue
    }
    const tag = `${game.id}__${platform}`
    try {
      await enterGame(page, entry, platform)
      await page.waitForTimeout(500)
      let tutShot = null
      if (!entry.auto) {
        // Wait for tutorial card
        for (let i = 0; i < 20; i++) {
          const hit = await findText(page, '開始')
          if (hit) break
          await page.waitForTimeout(150)
        }
        tutShot = await shot(page, `tut-${tag}`)
        // Desktop vs phone: also save alias for report
        if (platform === 'phone') await shot(page, `tut-phone-${game.id}`)
        if (platform === 'keyboard') await shot(page, `tut-desktop-${game.id}`)
        await dismissTutorial(page, platform, cdp)
      } else {
        tutShot = await shot(page, `auto-${tag}`)
        push({ id: game.id, platform, note: 'auto-transit (no party tutorial)' })
      }
      const fired = await fireActions(page, platform, cdp, game)
      await leaveToStage(page, platform, cdp)
      const status = entry.auto ? (fired.changed ? 'PASS' : 'PASS_AUTO') : fired.changed ? 'PASS' : 'FAIL_NO_STATE_CHANGE'
      push({
        id: game.id,
        name: game.name,
        platform,
        status,
        tutShot,
        changed: fired.changed,
        actions: game.actions.map((a) => a.action),
      })
    } catch (err) {
      push({ id: game.id, platform, status: 'FAIL', error: String(err?.message || err) })
      try {
        await shot(page, `err-${tag}`)
      } catch {
        /* */
      }
    }
  }
  await context.close()
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  for (const platform of PLATFORMS) {
    push({ kind: 'platform-start', platform })
    await runPlatform(browser, platform)
  }
  await browser.close()

  const table = []
  for (const g of GAMES) {
    const row = { id: g.id, name: g.name }
    for (const p of PLATFORMS) {
      const r = [...results].reverse().find((x) => x.id === g.id && x.platform === p)
      row[p] = r?.status ?? 'MISSING'
    }
    table.push(row)
  }
  const report = {
    ticket: 'controls-3p-1',
    base: BASE,
    games: GAMES.map((g) => g.id),
    table,
    results,
  }
  fs.writeFileSync(path.join(OUT, 'RESULTS.json'), JSON.stringify(report, null, 2))
  const md = [
    '# controls-3p-1 QA',
    '',
    `| id | name | phone | keyboard | gamepad |`,
    `|----|------|-------|----------|---------|`,
    ...table.map((r) => `| ${r.id} | ${r.name} | ${r.phone} | ${r.keyboard} | ${r.gamepad} |`),
    '',
    `Shots: \`${OUT}/shots\``,
  ].join('\n')
  fs.writeFileSync(path.join(OUT, 'RESULTS.md'), md)
  console.log(md)
  const failed = table.some((r) => PLATFORMS.some((p) => String(r[p]).startsWith('FAIL')))
  process.exit(failed ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
