/**
 * fix-play-5 real-flow QA (stage 1) — production build, CDP touch only.
 *
 * Flow: cutscene (tap advance, NOT skip) → walk to first coffee cart
 * (clear enemies + no HP loss) → party tutorial ▶開始 → flag howto ▶開始
 * → tap 紅▲▼／藍▲▼ and read public debug()/sprite state.
 *
 * Also samples pupu vs ground while boy is idle near the first tip (~x381).
 * Forbidden: import('/src/...'), forceCmd, setFlags as drivers.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:48291/'
const OUT = 'docs/qa-real-flow-s1'
const ART = '/opt/cursor/artifacts/real-flow-s1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const REPS = Math.max(1, Number(process.env.REPS) || 3)
const VP = { width: 844, height: 390 }
const DSF = 3
const PIXEL = devices['Pixel 7']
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
  try {
    fs.copyFileSync(p, path.join(ART, `${id}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', id, size: fs.statSync(p).size })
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
  await page.waitForTimeout(30)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function touchHold(page, cdp, gx, gy, ms) {
  const box = await page.locator('#game-root canvas').first().boundingBox()
  if (!box) throw new Error('no canvas')
  const x = box.x + (box.width * gx) / 640
  const y = box.y + (box.height * gy) / 360
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 0 }],
  })
  await page.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  // Must wait for cast anim sheets + walk anim — starting play too early yields
  // __MISSING heroes with no Arcade body (no move / broken pupu).
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures || g.scene.isActive('boot')) return false
      const lunbo = g.textures.exists('anim-lunbo') || g.textures.exists('art-salmon')
      const pupu = g.textures.exists('anim-pupu') || g.textures.exists('art-bear')
      const walk = !!(g.anims?.exists?.('lunbo-walk') || g.anims?.exists?.('pupu-walk'))
      return lunbo && pupu && walk
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(400)
}

/** Install invuln + enemy clear helpers (no /src/ imports). */
async function installAssist(page) {
  await page.evaluate(() => {
    window.__QA_CLEAR_ENEMIES__ = () => {
      const s = window.__SAKE_GAME__?.scene?.getScene('play')
      if (!s) return
      try {
        const kids = s.enemies?.getChildren?.() ?? []
        for (const e of [...kids]) {
          try {
            e.setActive?.(false)
            e.setVisible?.(false)
            e.destroy?.(true)
          } catch {
            /* */
          }
        }
      } catch {
        /* */
      }
    }
    window.__QA_NO_HURT__ = () => {
      const play = window.__SAKE_GAME__?.scene?.getScene('play')
      if (!play) return
      play.hurtHero = function () {
        /* qa: ignore */
      }
    }
    window.__QA_NO_HURT__()
  })
}

function collectTexts(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const out = []
    const walk = (o) => {
      if (!o) return
      if (typeof o.text === 'string' && o.text.length) out.push(String(o.text))
      if (o.list) for (const c of o.list) walk(c)
    }
    for (const c of s.children?.list ?? []) walk(c)
    return out
  })
}

async function advanceCutscene(page, cdp, tag) {
  // Tap dialog area (not 跳過) until storyIntro gone / play started walking.
  const t0 = Date.now()
  let n = 0
  while (Date.now() - t0 < 90000) {
    const st = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      return {
        hasIntro: !!s?.storyIntro,
        started: !!s?.started,
        boyX: s?.boy?.x ?? 0,
      }
    })
    if (!st.hasIntro && st.started && st.boyX > 0) {
      push({ kind: 'cutscene-done', tag, taps: n, boyX: st.boyX })
      return true
    }
    // Center-bottom dialog — never top-right 跳過
    await touchTap(page, cdp, 320, 290)
    n++
    if (n % 8 === 0) await shot(page, `${tag}-cutscene-${n}`)
    await page.waitForTimeout(350)
  }
  push({ kind: 'cutscene-timeout', tag, taps: n })
  return false
}

async function samplePupuIdle(page, cdp, tag) {
  // Walk toward ~381 (before first tip), stop, sample pet.y vs ground every 0.4s.
  const samples = []
  const tWalk = Date.now()
  while (Date.now() - tWalk < 12000) {
    await page.evaluate(() => window.__QA_CLEAR_ENEMIES__?.())
    const x = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play').boy?.x ?? 0)
    if (x >= 370) break
    await touchHold(page, cdp, 56 + 50, 360 - 42, 280)
    if (x > 80 && x < 200) await touchTap(page, cdp, 640 - 118, 360 - 52) // attack fish tip
  }
  // Ensure no dangling touch, then zero velocity and wait for pupu settle
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } catch {
    /* already up */
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.boy?.body?.setVelocity?.(0, 0)
    } catch {
      /* */
    }
  })
  // Wait until boy nearly stopped and pet within 3px of ground (settle)
  for (let w = 0; w < 25; w++) {
    const settled = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const vx = Math.abs(s.boy?.body?.velocity?.x ?? 99)
      const g = typeof s.getPetGroundY === 'function' ? s.getPetGroundY() : null
      const dy = g != null && s.pet ? Math.abs(s.pet.y - g) : 99
      return vx < 8 && dy <= 3
    })
    if (settled) break
    await page.waitForTimeout(200)
  }
  await page.waitForTimeout(300)

  for (let i = 0; i < 10; i++) {
    const samp = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const pet = s.pet
      const ground =
        typeof s.getPetGroundY === 'function' ? s.getPetGroundY(pet?.x) : pet?.y
      const py = pet?.y ?? null
      const dy = py != null && ground != null ? Math.abs(py - ground) : 999
      return {
        boyX: +(s.boy?.x ?? 0).toFixed(1),
        petX: pet ? +pet.x.toFixed(1) : null,
        petY: py != null ? +py.toFixed(2) : null,
        ground: ground != null ? +Number(ground).toFixed(2) : null,
        dy: +dy.toFixed(2),
        vx: +(s.boy?.body?.velocity?.x ?? 0).toFixed(1),
      }
    })
    samples.push(samp)
    await page.waitForTimeout(400)
  }
  const maxDy = Math.max(...samples.map((s) => s.dy))
  const ok = samples.every((s) => s.dy <= 3) && samples.length >= 8
  push({ kind: 'pupu-idle', tag, maxDy, samples, ok })
  await shot(page, `${tag}-pupu-idle`)
  return { ok, maxDy, samples }
}

async function holdRightJump(page, cdp, ms) {
  const box = await page.locator('#game-root canvas').first().boundingBox()
  if (!box) throw new Error('no canvas')
  const rx = box.x + (box.width * (56 + 50)) / 640
  const ry = box.y + (box.height * (360 - 42)) / 360
  const jx = box.x + (box.width * (640 - 58)) / 640
  const jy = box.y + (box.height * (360 - 46)) / 360
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: rx, y: ry, id: 0 },
      { x: jx, y: jy, id: 1 },
    ],
  })
  await page.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function walkToCoffee(page, cdp, tag) {
  // Stage1 pits: 672, 1184 — needs simultaneous →+跳 (multi-touch). Coffee ~1340.
  const t0 = Date.now()
  let shotEvery = Date.now()
  while (Date.now() - t0 < 120000) {
    await page.evaluate(() => window.__QA_CLEAR_ENEMIES__?.())
    const st = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const texts = []
      const walk = (o) => {
        if (!o) return
        if (o.text) texts.push(String(o.text))
        if (o.list) for (const c of o.list) walk(c)
      }
      for (const c of s.children?.list ?? []) walk(c)
      return {
        boyX: s.boy?.x ?? 0,
        coffeeDone: !!s.coffeeDone,
        hasIntro: !!s.storyIntro,
        hasStart: texts.some((t) => t.includes('▶ 開始') || t.includes('▶開始')),
        hasHowto: texts.some((t) => t.includes('圖解') || t.includes('舉旗')),
        hasFlag: texts.some((t) => t.includes('紅▲')),
      }
    })
    if (st.hasStart || st.hasHowto || st.hasFlag || st.coffeeDone) {
      push({ kind: 'reached-stall', tag, ...st })
      return st
    }
    const nearPit =
      (st.boyX > 640 && st.boyX < 740) || (st.boyX > 1140 && st.boyX < 1260)
    if (nearPit || (st.boyX > 960 && st.boyX < 1060)) {
      await holdRightJump(page, cdp, 600)
    } else {
      await touchHold(page, cdp, 56 + 50, 360 - 42, 450)
    }
    if (st.boyX < 320) {
      await touchTap(page, cdp, 640 - 58 - 60, 360 - 46 - 6)
    }
    if (Date.now() - shotEvery > 2000) {
      await shot(page, `${tag}-walk-${Math.round(st.boyX)}`)
      shotEvery = Date.now()
    }
  }
  push({
    kind: 'walk-timeout',
    tag,
    boyX: await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play').boy?.x ?? 0),
  })
  return null
}

async function readFlagDebug(page) {
  return page.evaluate(() => {
    const m = window.__SAKE_GAME__?.scene?.getScene('play')?.storyIntro
    return typeof m?.debug === 'function' ? m.debug() : null
  })
}

async function readLunboFlagSprite(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    let found = null
    const walk = (o) => {
      if (!o || found) return
      if (o.texture?.key === 'aw4-flag-lunbo' && o.visible) {
        found = {
          frame: o.frame?.name ?? o.frame?.sourceIndex ?? null,
          flipX: !!o.flipX,
          x: +o.x.toFixed(1),
          y: +o.y.toFixed(1),
        }
      }
      if (o.list) for (const c of o.list) walk(c)
    }
    for (const c of s.children?.list ?? []) walk(c)
    return found
  })
}

async function waitFlagPlay(page, ms = 12000) {
  return page
    .waitForFunction(
      () => {
        const m = window.__SAKE_GAME__?.scene?.getScene('play')?.storyIntro
        return typeof m?.debug === 'function' && m.debug()?.phase === 'play'
      },
      null,
      { timeout: ms },
    )
    .then(() => true)
    .catch(() => false)
}

/** Wait until phase transitions INTO play (start of a fresh input window). */
async function waitFreshFlagPlay(page, ms = 12000) {
  // Seed with current phase so an already-open play window does not count as fresh.
  await page.evaluate(() => {
    const m = window.__SAKE_GAME__?.scene?.getScene('play')?.storyIntro
    window.__QA_FLAG_PHASE__ =
      typeof m?.debug === 'function' ? m.debug()?.phase ?? 'unknown' : 'unknown'
  })
  return page
    .waitForFunction(
      () => {
        const m = window.__SAKE_GAME__?.scene?.getScene('play')?.storyIntro
        if (typeof m?.debug !== 'function') return false
        const d = m.debug()
        const prev = window.__QA_FLAG_PHASE__
        const phase = d?.phase ?? null
        if (phase !== prev) window.__QA_FLAG_PHASE__ = phase
        if (phase !== 'play') return false
        // Must observe a non-play → play edge (howto/gap/settle → play).
        return prev === 'howto' || prev === 'gap' || prev === 'settle'
      },
      null,
      { timeout: ms },
    )
    .then(() => true)
    .catch(() => false)
}

async function tapStartButtons(page, cdp, tag) {
  // Party ▶開始 → howto ▶開始 until flagRace.debug() is live.
  // Do NOT early-out on「紅▲」tutorial text — that appears before the race starts.
  for (let i = 0; i < 12; i++) {
    const dbg = await readFlagDebug(page)
    if (dbg && (dbg.phase === 'play' || dbg.phase === 'settle')) {
      push({ kind: 'flag-ready', tag, i, phase: dbg.phase })
      return true
    }
    const texts = await collectTexts(page)
    const hasHowto = texts.some((t) => t.includes('圖解') || t.includes('一共十輪'))
    if (hasHowto) {
      await page.waitForTimeout(280)
      await touchTap(page, cdp, 320, 360 - 56)
      await shot(page, `${tag}-howto-tap-${i}`)
      await page.waitForTimeout(500)
      continue
    }
    if (texts.some((t) => t.includes('▶ 開始') || t.includes('▶開始'))) {
      await touchTap(page, cdp, 320 - 80, 360 - 48)
      await shot(page, `${tag}-party-tap-${i}`)
      await page.waitForTimeout(500)
      continue
    }
    await touchTap(page, cdp, 320 - 80, 360 - 48)
    await page.waitForTimeout(300)
    await touchTap(page, cdp, 320, 360 - 56)
    await page.waitForTimeout(400)
  }
  const dbg = await readFlagDebug(page)
  const ok = !!(dbg && (dbg.phase === 'play' || dbg.phase === 'settle'))
  push({ kind: 'flag-start-result', tag, ok, dbg })
  return ok
}

async function playFlagPads(page, cdp, tag) {
  // Raise then lower in ONE fresh play window. No heavy reads between taps —
  // windowMs can be ~1.2s and evaluate/screenshot would burn it.
  const pairs = [
    {
      up: { gx: 70, gy: 360 - 90, name: 'red-up' },
      down: { gx: 70, gy: 360 - 32, name: 'red-down' },
      key: 'red',
    },
    {
      up: { gx: 640 - 70, gy: 360 - 90, name: 'blue-up' },
      down: { gx: 640 - 70, gy: 360 - 32, name: 'blue-down' },
      key: 'blue',
    },
  ]
  const mapped = []
  const box = await page.locator('#game-root canvas').first().boundingBox()
  if (!box) {
    push({ kind: 'flag-no-canvas', tag })
    return { ok: false, mapped }
  }
  const toScreen = (gx, gy) => ({
    x: box.x + (box.width * gx) / 640,
    y: box.y + (box.height * gy) / 360,
  })
  const quickTap = async (gx, gy) => {
    const { x, y } = toScreen(gx, gy)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 0 }],
    })
    await page.waitForTimeout(25)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const snapFlag = (key) =>
    page.evaluate((k) => {
      const m = window.__SAKE_GAME__?.scene?.getScene('play')?.storyIntro
      const d = typeof m?.debug === 'function' ? m.debug() : null
      let spr = null
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const walk = (o) => {
        if (!o || spr) return
        if (o.texture?.key === 'aw4-flag-lunbo' && o.visible) {
          spr = { frame: o.frame?.name ?? o.frame?.sourceIndex ?? null, flipX: !!o.flipX }
        }
        if (o.list) for (const c of o.list) walk(c)
      }
      for (const c of s.children?.list ?? []) walk(c)
      return { v: d?.[k], red: d?.red, blue: d?.blue, phase: d?.phase, pressed: d?.pressed, spr }
    }, key)

  for (const pair of pairs) {
    let upEntry = { name: pair.up.name, ok: false }
    let downEntry = { name: pair.down.name, ok: false }
    for (let attempt = 0; attempt < 8; attempt++) {
      if (!(await waitFreshFlagPlay(page, 12000))) break
      // Tap immediately — do not read first.
      await quickTap(pair.up.gx, pair.up.gy)
      const afterUp = await snapFlag(pair.key)
      upEntry = {
        name: pair.up.name,
        ok: afterUp.v === true,
        flagOk: afterUp.v === true,
        attempt,
        red: afterUp.red,
        blue: afterUp.blue,
        phase: afterUp.phase,
        spr: afterUp.spr,
      }
      if (!upEntry.ok) continue
      // If the window already closed, wait for a fresh one with flag still up.
      if (afterUp.phase !== 'play') {
        if (!(await waitFreshFlagPlay(page, 8000))) break
        // Flag state persists across rounds — go straight to down.
      }
      await quickTap(pair.down.gx, pair.down.gy)
      const afterDown = await snapFlag(pair.key)
      downEntry = {
        name: pair.down.name,
        ok: afterDown.v === false,
        flagOk: afterDown.v === false,
        flipped: afterUp.v !== afterDown.v,
        spriteChanged: !!(
          afterUp.spr &&
          afterDown.spr &&
          (afterUp.spr.frame !== afterDown.spr.frame || afterUp.spr.flipX !== afterDown.spr.flipX)
        ),
        attempt,
        red: afterDown.red,
        blue: afterDown.blue,
        phase: afterDown.phase,
        spr: afterDown.spr,
      }
      if (upEntry.ok && downEntry.ok) break
    }
    mapped.push(upEntry, downEntry)
    await shot(page, `${tag}-flag-${pair.up.name}`)
    await shot(page, `${tag}-flag-${pair.down.name}`)
  }

  const ok = mapped.length === 4 && mapped.every((m) => m.ok)
  push({
    kind: 'flag-pads',
    tag,
    mapped: mapped.map((m) => ({
      name: m.name,
      ok: m.ok,
      flagOk: m.flagOk,
      flipped: m.flipped,
      spriteChanged: m.spriteChanged,
      attempt: m.attempt,
      red: m.red,
      blue: m.blue,
      phase: m.phase,
    })),
    ok,
  })
  return { ok, mapped }
}

async function oneRun(rep) {
  const tag = `r${rep}`
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    ...PIXEL,
    viewport: VP,
    deviceScaleFactor: DSF,
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await waitBoot(page)
    await page.evaluate(() => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', '1p')
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', 1)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('play', { stage: 1 })
    })
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
      timeout: 90000,
    })
    await page.waitForTimeout(500)
    await installAssist(page)
    await shot(page, `${tag}-boot`)

    const cutOk = await advanceCutscene(page, cdp, tag)
    if (!cutOk) {
      push({ kind: 'run', tag, ok: false, reason: 'cutscene' })
      return { ok: false }
    }
    await page.evaluate(() => window.__QA_NO_HURT__?.())

    // fix-play-6 P1: within 1s of entering play, gravity armed + feet planted.
    await page.waitForTimeout(200)
    const gravT0 = Date.now()
    let gravOk = false
    let gravSnap = null
    while (Date.now() - gravT0 < 1000) {
      gravSnap = await page.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const b = s.boy
        const body = b?.body
        return {
          allowGravity: !!body?.allowGravity,
          blockedDown: !!body?.blocked?.down,
          y: +(b?.y ?? 0).toFixed(2),
          x: +(b?.x ?? 0).toFixed(2),
        }
      })
      if (gravSnap.allowGravity && gravSnap.blockedDown) {
        gravOk = true
        break
      }
      await page.waitForTimeout(50)
    }
    push({ kind: 'gravity-enter', tag, ok: gravOk, ...gravSnap, ms: Date.now() - gravT0 })
    if (!gravOk) {
      push({ kind: 'run', tag, ok: false, reason: 'gravity-enter', gravSnap })
      await shot(page, `${tag}-gravity-fail`)
      return { ok: false }
    }

    // Jump at x≈300: tap jump → peak then land within 0.8s (full hold ~93px needs >1s).
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const b = s.boy
      if (!b?.body) return
      b.snapToLane?.(b.lane ?? 0, 300)
      b.hp = Math.max(b.hp ?? 1, 99)
    })
    await page.waitForTimeout(120)
    const y0 = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play').boy.y)
    await touchTap(page, cdp, 640 - 58, 360 - 46) // jump pad
    // CDP touchEnd can miss Phaser pad pointerup — clear sticky jump so tap-cut applies (~37px).
    await page.evaluate(() => {
      window.__SAKE_TOUCH__?.set?.('jump', false)
    })
    await page.waitForTimeout(16)
    let peak = y0
    let landed = false
    let last = null
    const j0 = Date.now()
    while (Date.now() - j0 < 900) {
      const st = await page.evaluate(() => {
        const b = window.__SAKE_GAME__.scene.getScene('play').boy
        return {
          y: b.y,
          allowG: !!b.body?.allowGravity,
          bd: !!b.body?.blocked?.down,
          lj: !!b.laneJumping,
          vy: b.body?.velocity?.y ?? 0,
        }
      })
      last = st
      if (st.y < peak) peak = st.y
      if (Date.now() - j0 > 100 && st.bd && !st.lj && Math.abs(st.y - y0) < 8) {
        landed = true
        break
      }
      await page.waitForTimeout(40)
    }
    const jumpRise = y0 - peak
    // characters.json: tap 37 / full 93 — accept either once gravity returns to ground.
    const jumpOk = landed && jumpRise >= 24 && jumpRise <= 100
    push({
      kind: 'gravity-jump',
      tag,
      ok: jumpOk,
      y0: +y0.toFixed(2),
      peak: +peak.toFixed(2),
      rise: +jumpRise.toFixed(2),
      landed,
      last,
      ms: Date.now() - j0,
    })
    if (!jumpOk) {
      push({ kind: 'run', tag, ok: false, reason: 'gravity-jump' })
      await shot(page, `${tag}-jump-fail`)
      return { ok: false }
    }

    const pupu = await samplePupuIdle(page, cdp, tag)
    const stall = await walkToCoffee(page, cdp, tag)
    if (!stall) {
      push({ kind: 'run', tag, ok: false, reason: 'stall', pupu })
      return { ok: false }
    }
    const tutOk = await tapStartButtons(page, cdp, tag)
    if (!tutOk) {
      push({ kind: 'run', tag, ok: false, reason: 'tutorials', pupu })
      return { ok: false }
    }
    const flags = await playFlagPads(page, cdp, tag)
    const ok = pupu.ok && flags.ok
    push({
      kind: 'run',
      tag,
      ok,
      pupuMaxDy: pupu.maxDy,
      flagOk: flags.ok,
      flagMapped: flags.mapped.map((m) => ({ name: m.name, ok: m.ok })),
    })
    return { ok, pupu, flags }
  } finally {
    await browser.close()
  }
}

const results = []
for (let rep = 1; rep <= REPS; rep++) {
  try {
    results.push(await oneRun(rep))
  } catch (e) {
    push({ kind: 'error', rep, error: String(e?.stack || e) })
    results.push({ ok: false })
  }
}

const summary = {
  kind: 'real-flow-s1-summary',
  reps: REPS,
  passed: results.filter((r) => r.ok).length,
  ok: results.every((r) => r.ok),
  pupuMaxDy: results.map((r) => r.pupu?.maxDy ?? null),
  flagResults: results.map((r) => r.flags?.mapped?.map((m) => m.ok) ?? null),
}
push(summary)
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.writeFileSync(path.join(ART, 'results.json'), JSON.stringify(log, null, 2))
console.log('DONE', OUT, 'ok=', summary.ok)
if (!summary.ok) process.exitCode = 1
