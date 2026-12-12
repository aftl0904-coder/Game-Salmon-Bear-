/**
 * fix-play-4 evidence: tutorial taps (no Space fallback), friend trail+facing, pupu feet.
 * Matrix: deviceScaleFactor ∈ {1,2,3} × viewport ∈ {844×390, 932×430, 1280×720}.
 * Tap miss → FAIL (no forceSpacePlay cover).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47683/'
const OUT = 'docs/qa-fix-play-4'
const ART = '/opt/cursor/artifacts/fix-play-4'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

const VIEWPORTS = [
  { w: 844, h: 390 },
  { w: 932, h: 430 },
  { w: 1280, h: 720 },
]
const DSFS = [1, 2, 3]

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function waitBootReady(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures) return false
      return (
        (g.textures.exists('art-salmon') || g.textures.exists('anim-lunbo')) &&
        !g.scene.isActive('boot')
      )
    },
    null,
    { timeout: 180000 },
  )
}

async function clearOverlays(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const sc of g.scene.getScenes(true)) {
      const k = sc.scene.key
      if (k !== 'play' && k !== 'boot' && k !== 'UIScene' && k !== 'ui') {
        try {
          g.scene.stop(k)
        } catch {}
      }
    }
    const s = g.scene.getScene('play')
    if (!s) return
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    s.paused = false
    try {
      s.physics?.resume?.()
    } catch {}
    s.time.paused = false
    s.started = true
    s.ended = false
    for (const c of [...(s.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {}
    }
    for (const h of [s.boy, s.girl, s.pet]) {
      if (!h) continue
      h.setVisible(true)
      h.setActive(true)
      h.setAlpha(h === s.pet ? 0.85 : 1)
    }
    s.boyShadow?.setVisible?.(true)
    s.petShadow?.setVisible?.(true)
    if (s.boy) {
      try {
        s.cameras.main.stopFollow()
      } catch {}
      s.cameras.main.centerOn(s.boy.x, 180)
    }
  })
  await page.waitForTimeout(250)
}

async function bootPlay(page, stage = 1) {
  await page.evaluate((st) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', st)
    g.registry.set('leavingToMenu', false)
    g.registry.set('winScreenShown', false)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play', { stage: st })
  }, stage)
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 90000,
  })
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene('play')
    if (s) s.coffeeDone = true
  })
  await page.waitForTimeout(400)
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(30)
  }
  await clearOverlays(page)
  const meta = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    return {
      boyTex: s.boy?.texture?.key,
      petTex: s.pet?.texture?.key,
      boyVis: !!s.boy?.visible,
      petVis: !!s.pet?.visible,
      story: !!s.storyIntro,
    }
  })
  push({ kind: 'boot-meta', stage, ...meta })
}

function collectUiFn() {
  return () => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    const texts = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) texts.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    walk(play?.children?.list)
    return {
      party: texts.some((t) => /操作（/.test(t)),
      howto: texts.some((t) => /圖解/.test(t)),
      seg: texts.some((t) => /第\s*1\s*段|第 1 段/.test(t)),
      sample: texts.filter((t) => /開始|略過|操作|圖解|段|舉旗/.test(t)).slice(0, 12),
    }
  }
}

/** Dispatch touchstart + pointerdown at GAME coords (exercises bindGamePointer both paths). */
async function tapGame(page, gx, gy) {
  await page.evaluate(
    ({ gx, gy }) => {
      const c = document.querySelector('#game-root canvas')
      if (!c) return
      const rect = c.getBoundingClientRect()
      const x = rect.left + (gx / 640) * rect.width
      const y = rect.top + (gy / 360) * rect.height
      const touch = new Touch({
        identifier: (Date.now() + Math.floor(Math.random() * 999)) % 100000,
        target: c,
        clientX: x,
        clientY: y,
        pageX: x,
        pageY: y,
        screenX: x,
        screenY: y,
        radiusX: 2,
        radiusY: 2,
        rotationAngle: 0,
        force: 1,
      })
      c.dispatchEvent(
        new TouchEvent('touchstart', {
          bubbles: true,
          cancelable: true,
          touches: [touch],
          targetTouches: [touch],
          changedTouches: [touch],
          view: window,
        }),
      )
      c.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          pointerType: 'touch',
          buttons: 1,
          view: window,
        }),
      )
      c.dispatchEvent(
        new TouchEvent('touchend', {
          bubbles: true,
          cancelable: true,
          touches: [],
          targetTouches: [],
          changedTouches: [touch],
          view: window,
        }),
      )
    },
    { gx, gy },
  )
}

async function padsVisible(page, expectPhonePads) {
  return page.evaluate((expectPhonePads) => {
    const g = window.__SAKE_GAME__
    const ui = g.scene.getScene('UIScene')
    if (!ui) return { ok: false, reason: 'no-ui', expectPhonePads }
    const uiVisible = g.scene.isVisible('UIScene')
    const uiInput = ui.input?.enabled !== false
    let root =
      ui.children.getByName?.('touch-controls') ||
      ui.children.list?.find((c) => c.name === 'touch-controls') ||
      null
    const labels = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.visible && o.text) labels.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    if (root?.list) walk(root.list)
    else walk(ui.children?.list)
    const phonePadsOn = !!(root && root.visible && (root.alpha ?? 1) > 0.1)
    // Desktop viewports (＞1100) never mount touch-controls — only require UIScene restored.
    const ok = expectPhonePads
      ? uiVisible && uiInput && phonePadsOn
      : uiVisible && uiInput
    return {
      expectPhonePads,
      uiVisible,
      uiInput,
      phonePadsOn,
      labels: labels.filter((t) => t.length <= 6).slice(0, 16),
      ok,
    }
  }, expectPhonePads)
}

/**
 * One matrix cell: open party → tap ▶開始 → howto → tap ▶開始 → finish flag → pads back.
 * NO Space fallback — tap failure = FAIL. Captures console `[mg] start|skip`.
 */
async function runTutorialMatrixCell(browser, { dsf, vw, vh, rep }) {
  const tag = `dsf${dsf}-${vw}x${vh}-r${rep}`
  const ctx = await browser.newContext({
    viewport: { width: vw, height: vh },
    deviceScaleFactor: dsf,
    hasTouch: true,
    isMobile: vw < 1000,
  })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.removeItem('sake-kuma-mg-seen-v2')
  })
  const page = await ctx.newPage()
  const mgLogs = []
  page.on('console', (msg) => {
    const t = msg.text()
    if (/\[mg\]\s+(start|skip)/.test(t)) mgLogs.push(t)
  })
  const cell = { tag, dsf, viewport: { w: vw, h: vh }, rep, ok: false, mgLogs }
  const fail = async (reason, extra = {}) => {
    cell.fail = reason
    cell.ok = false
    cell.mgLogs = [...mgLogs]
    push({ kind: 'FAIL', tag, reason, mgLogs: [...mgLogs], ...extra })
    push({ kind: 'matrix-cell', ...cell, ok: false })
    await ctx.close()
    return cell
  }
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await waitBootReady(page)
    await bootPlay(page, 1)

    await page.evaluate(() => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      play.coffeeDone = false
      play.physics.pause()
      void play.runCoffeeStall()
    })
    await page.waitForFunction(
      () => {
        const play = window.__SAKE_GAME__.scene.getScene('play')
        const texts = []
        const walk = (objs) => {
          for (const o of objs ?? []) {
            if (o?.type === 'Text' && o.text) texts.push(String(o.text))
            if (o?.list) walk(o.list)
          }
        }
        walk(play?.children?.list)
        return texts.some((t) => /操作（/.test(t)) && texts.some((t) => /▶\s*開始/.test(t))
      },
      null,
      { timeout: 20000 },
    )
    await page.waitForTimeout(350)

    const collectUi = () => page.evaluate(collectUiFn())

    // Party ▶開始 @ (240, 312) — single intentional tap (one-shot page).
    let ui = await collectUi()
    await tapGame(page, 240, 312)
    await page.waitForTimeout(300) // respect 250ms party→howto cooldown
    ui = await collectUi()
    push({ kind: 'tap-party', tag, gx: 240, gy: 312, ...ui, mgLogs: [...mgLogs] })
    if (ui.party) {
      // one retry only if first truly missed (still on party)
      await tapGame(page, 240, 310)
      await page.waitForTimeout(300)
      ui = await collectUi()
      push({ kind: 'tap-party', tag, gx: 240, gy: 310, ...ui, mgLogs: [...mgLogs] })
    }
    if (ui.party) return await fail('party-tap-miss', { sample: ui.sample })

    // Wait up to 12s for 圖解 (must NOT skip).
    for (let i = 0; i < 120 && !(ui.howto && !ui.party); i++) {
      await page.waitForTimeout(100)
      ui = await collectUi()
    }
    const afterParty = {
      partyGone: !ui.party,
      hasHowto: !!ui.howto,
      sample: ui.sample,
      mgLogs: [...mgLogs],
    }
    const partyOk = afterParty.partyGone && afterParty.hasHowto
    push({ kind: 'after-party', tag, ...afterParty, ok: partyOk })
    if (!partyOk) {
      return await fail('after-party', afterParty)
    }

    // 圖解 gate: wait past 250ms accept window, then tap ▶開始 once.
    await page.waitForTimeout(300)
    await tapGame(page, 320, 304)
    await page.waitForTimeout(400)
    ui = await collectUi()
    push({ kind: 'tap-howto', tag, gx: 320, gy: 304, ...ui, mgLogs: [...mgLogs] })
    if (ui.howto) {
      await tapGame(page, 320, 302)
      await page.waitForTimeout(400)
      ui = await collectUi()
      push({ kind: 'tap-howto', tag, gx: 320, gy: 302, ...ui, mgLogs: [...mgLogs] })
    }
    if (ui.howto) return await fail('howto-tap-miss', { sample: ui.sample })

    for (let i = 0; i < 40 && ui.howto; i++) {
      await page.waitForTimeout(100)
      ui = await collectUi()
    }
    const afterHowto = {
      howtoGone: !ui.howto,
      hasSeg: !!ui.seg,
      sample: ui.sample,
      mgLogs: [...mgLogs],
    }
    const howtoOk = afterHowto.howtoGone && afterHowto.hasSeg
    push({ kind: 'after-howto', tag, ...afterHowto, ok: howtoOk })
    if (!howtoOk) return await fail('after-howto', afterHowto)

    // Finish flag race → return to stage (combat pads back).
    await page.evaluate(() => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      const gate = play.storyIntro
      if (gate && typeof gate.destroy === 'function') gate.destroy()
    })
    await page.waitForTimeout(800)
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Enter')
      await page.waitForTimeout(80)
    }
    await page.waitForTimeout(400)
    const expectPhonePads = vw <= 1100
    const pads = await padsVisible(page, expectPhonePads)
    push({ kind: 'pads-after-return', tag, ...pads })
    if (!pads.ok) return await fail('pads-missing', pads)

    // Shot once per combo (rep 1) to keep artifacts bounded.
    if (rep === 1) {
      await shot(page, `dsf${dsf}-${vw}x${vh}-pads-return`)
    }

    cell.ok = true
    cell.mgLogs = [...mgLogs]
    push({ kind: 'matrix-cell', ...cell, ok: true })
    await ctx.close()
  } catch (e) {
    return await fail('exception', { message: String(e?.message || e) })
  }
  return cell
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Matrix: dsf × viewport × 5 reps = 45 ─────────────────────────────────
const REPS = 5
const matrixResults = []
for (const dsf of DSFS) {
  for (const { w, h } of VIEWPORTS) {
    for (let rep = 1; rep <= REPS; rep++) {
      const cell = await runTutorialMatrixCell(browser, { dsf, vw: w, vh: h, rep })
      matrixResults.push(cell)
    }
  }
}
const matrixOk = matrixResults.length === DSFS.length * VIEWPORTS.length * REPS && matrixResults.every((c) => c.ok)
push({
  kind: 'matrix-summary',
  total: matrixResults.length,
  expected: DSFS.length * VIEWPORTS.length * REPS,
  passed: matrixResults.filter((c) => c.ok).length,
  failed: matrixResults.filter((c) => !c.ok).map((c) => ({ tag: c.tag, fail: c.fail, mgLogs: c.mgLogs })),
  ok: matrixOk,
})

// ── Friend follow + facing (idle pose) ───────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitBootReady(page)
  await bootPlay(page, 1)

  await page.evaluate(async () => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.coffeeDone = true
    play.storyIntro = null
    play.ended = false
    play.bossFight = false
    play.physics.resume()
    play.followPals = []
    const mk = (id, x) => {
      const key = `friend-${id}`
      if (!play.textures.exists(key)) return null
      const spr = play.add.sprite(x, play.boy.y, key, 2).setOrigin(0.5, 1) // frame 2 = idle/wave
      spr.setScale(0.13)
      play.followPals.push({ spr, id, stuckMs: 0, teleporting: false })
      return spr
    }
    const bx = Math.max(260, play.boy.x)
    play.boy.setVisible(true)
    play.pet?.setVisible(true)
    play.boy.x = bx
    play.boy.facing = 1
    play.boy.setFlipX(false)
    if (play.pet) play.pet.x = bx - 36
    mk('huihui', bx - 60)
    mk('shiba', bx - 100)
    play.cameras.main.centerOn(bx, 180)
  })

  for (let i = 0; i < 90; i++) {
    await page.evaluate(() => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      play.storyIntro = null
      play.boy.facing = 1
      play.boy.x += 3.5
      play.boy.setFlipX(false)
      if (play.pet) play.pet.x = play.boy.x - 36
      play.cameras.main.centerOn(play.boy.x, 180)
      play['updateFollowFriends']?.()
    })
    await page.waitForTimeout(16)
  }
  const followR = await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    const flips = play.followPals.map((f) => ({
      id: f.id,
      flipX: !!f.spr.flipX,
      frame: f.spr.frame?.name ?? f.spr.frame?.sourceIndex ?? f.spr.frame?.index,
      x: +f.spr.x.toFixed(1),
    }))
    return {
      n: play.followPals.length,
      flips,
      // Right walk: flipX false; idle frame = 2 (not sit=3)
      ok:
        flips.length > 0 &&
        flips.every((f) => f.flipX === false) &&
        flips.every((f) => f.frame === 2 || f.frame === '2'),
    }
  })
  push({ kind: 'follow-right', ...followR })
  if (!followR.ok) push({ kind: 'FAIL', reason: 'follow-right', flips: followR.flips })
  await shot(page, '27-friends-follow-right')

  for (let i = 0; i < 90; i++) {
    await page.evaluate(() => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      play.storyIntro = null
      play.boy.facing = -1
      play.boy.x -= 3.5
      play.boy.setFlipX(true)
      if (play.pet) play.pet.x = play.boy.x + 36
      play.cameras.main.centerOn(play.boy.x, 180)
      play['updateFollowFriends']?.()
    })
    await page.waitForTimeout(16)
  }
  const followL = await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    const flips = play.followPals.map((f) => ({
      id: f.id,
      flipX: !!f.spr.flipX,
      frame: f.spr.frame?.name ?? f.spr.frame?.sourceIndex ?? f.spr.frame?.index,
      x: +f.spr.x.toFixed(1),
    }))
    return {
      flips,
      ok:
        flips.length > 0 &&
        flips.every((f) => f.flipX === true) &&
        flips.every((f) => f.frame === 2 || f.frame === '2'),
    }
  })
  push({ kind: 'follow-left', ...followL })
  if (!followL.ok) push({ kind: 'FAIL', reason: 'follow-left', flips: followL.flips })
  await shot(page, '28-friends-follow-left')
  await page.close()
}

// ── Pupu feet stages 1 / 3 / 5 ────────────────────────────────────────────
for (const st of [1, 3, 5]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitBootReady(page)
  await bootPlay(page, st)
  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    if (play.boy) {
      play.boy.setVisible(true)
      play.boy.x = Math.max(280, play.boy.x)
      play.pet?.setVisible(true)
      if (play.pet) {
        play.pet.x = play.boy.x - 36
        play['updatePet']?.()
      }
      play.cameras.main.centerOn(play.boy.x, 180)
    }
  })
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      play.storyIntro = null
      play['updatePet']?.()
    })
    await page.waitForTimeout(16)
  }
  const feet = await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    const pet = play.pet
    const g = play.boy
    const petFeetY = typeof play.petFeetY === 'function' ? play.petFeetY() : pet?.y
    const boyFeetY = g ? g.y - Math.abs(g.scaleY || 1) * 1 : null
    const dy =
      petFeetY != null && boyFeetY != null ? +(petFeetY - boyFeetY).toFixed(2) : null
    return {
      petY: pet?.y ?? null,
      boyY: g?.y ?? null,
      petFeetY: petFeetY != null ? +Number(petFeetY).toFixed(2) : null,
      boyFeetY: boyFeetY != null ? +boyFeetY.toFixed(2) : null,
      lift: Object.prototype.hasOwnProperty.call(play, 'petFeetLift') ? play.petFeetLift : null,
      toePad: typeof play.petToePad === 'function' ? +play.petToePad().toFixed(2) : null,
      dy,
      ok: dy != null && Math.abs(dy) <= 2,
    }
  })
  push({ kind: 'pupu-feet', stage: st, ...feet })
  if (!feet.ok) push({ kind: 'FAIL', reason: `pupu-feet s${st}`, ...feet })
  await shot(page, `29-pupu-feet-s${st}`)
  await page.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
await browser.close()
console.log('DONE', OUT, 'matrixOk=', matrixOk)
if (!matrixOk) process.exitCode = 1
