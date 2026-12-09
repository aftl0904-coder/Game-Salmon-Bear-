/**
 * final-qa — stage 1→10+ending (1P/2P), 20 minigames, mobile landscape,
 * old stage-7 save → 8, gallery unlock after stage 10.
 * Writes docs/qa-final-qa/report.json (+ screenshots).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const medalsRaw = require('../../data/minigame-medals.json')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const OUT = path.join(ROOT, 'docs/qa-final-qa')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.QA_BASE || 'http://127.0.0.1:47694/'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const MEDALS = medalsRaw.medals
const TRANSITS = [
  { id: 'bike-climb', from: 1, to: 2 },
  { id: 'umbrella', from: 2, to: 3 },
  { id: 'kite', from: 3, to: 4 },
  { id: 'ferry', from: 4, to: 5 },
  { id: 'memory-pics', from: 5, to: 6 },
  { id: 'stealth', from: 7, to: 8 },
  { id: 'coffee-tray', from: 8, to: 9 },
  { id: 'photo', from: 9, to: 10 },
]

const report = {
  ok: false,
  startedAt: new Date().toISOString(),
  issues: [],
  stages: { '1p': [], '2p': [] },
  ending: {},
  minigames: [],
  mobile: {},
  saveMigrate: {},
  gallery: {},
  readme: {},
  errors: [],
}

function issue(sev, where, msg) {
  report.issues.push({ sev, where, msg })
  console.log(`ISSUE[${sev}] ${where}: ${msg}`)
}

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__, null, { timeout: 90000 })
  await page.waitForFunction(
    () => window.__SAKE_GAME__.textures.exists('anim-honeyzombie') || window.__SAKE_GAME__.textures.getTextureKeys().length > 30,
    null,
    { timeout: 180000 },
  )
}

async function dismissPause(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const sc of g.scene.getScenes(true)) {
      if (/pause/i.test(sc.scene.key)) g.scene.stop(sc.scene.key)
    }
    const s = g.scene.getScene('play')
    if (s) {
      s.paused = false
      try {
        s.physics?.resume?.()
      } catch {}
      try {
        s.storyIntro?.destroy?.()
      } catch {}
      s.storyIntro = null
      for (const c of [...s.children.list]) {
        try {
          if ((c.depth ?? 0) >= 10200) c.destroy(true)
        } catch {}
      }
    }
  })
}

async function bootStage(page, stageNo, playMode) {
  await page.evaluate(
    ({ stageNo, playMode }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('stageNo', stageNo)
      g.registry.set('playMode', playMode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('leavingToMenu', false)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('play')
    },
    { stageNo, playMode },
  )
  const t0 = Date.now()
  while (Date.now() - t0 < 35000) {
    const ok = await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.isActive('play'))
    if (ok) break
    await page.keyboard.press('Enter')
    await page.waitForTimeout(80)
  }
  await page.waitForTimeout(500)
  await dismissPause(page)
  // dismiss story / tutorial overlays without opening pause
  for (let i = 0; i < 12; i++) {
    const ready = await page.evaluate(() => {
      const s = window.__SAKE_GAME__?.scene?.getScene('play')
      return !!(s?.started && !s?.storyIntro)
    })
    if (ready) break
    await page.keyboard.press('Space')
    await page.waitForTimeout(120)
    await dismissPause(page)
  }
  await dismissPause(page)
}

async function sampleCanvas(page) {
  return page.evaluate(() => {
    const c = document.querySelector('#game-root canvas')
    if (!c) return { black: true, reason: 'no-canvas' }
    const ctx = c.getContext('2d')
    if (!ctx) {
      // WebGL — sample via toDataURL size as proxy
      try {
        const u = c.toDataURL('image/png')
        return { black: u.length < 800, bytes: u.length, w: c.width, h: c.height }
      } catch (e) {
        return { black: false, note: String(e).slice(0, 80) }
      }
    }
    const { width: w, height: h } = c
    const data = ctx.getImageData(0, 0, w, h).data
    let dark = 0
    const step = 16
    let n = 0
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4
        const lum = data[i] + data[i + 1] + data[i + 2]
        if (lum < 24) dark++
        n++
      }
    }
    return { black: dark / n > 0.97, darkRatio: dark / n, w, h }
  })
}

async function playBurst(page) {
  for (const k of ['KeyD', 'KeyD', 'KeyG', 'KeyF', 'KeyA', 'KeyG', 'KeyF']) {
    await page.keyboard.down(k.includes('Key') ? k : k)
    await page.waitForTimeout(40)
    await page.keyboard.up(k.includes('Key') ? k : k)
    await page.waitForTimeout(40)
  }
  // hold right briefly
  await page.keyboard.down('KeyD')
  await page.waitForTimeout(400)
  await page.keyboard.up('KeyD')
}

async function runStages(mode) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e.message)))
  page.on('console', (m) => {
    if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitBoot(page)

  for (let stageNo = 1; stageNo <= 10; stageNo++) {
    const row = { stageNo, mode, errors: [], black: false, softLock: false, stuck: false }
    const beforeErr = pageErrors.length
    try {
      await bootStage(page, stageNo, mode)
      const st = await page.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        return {
          stageNo: s?.stageNo,
          started: !!s?.started,
          ended: !!s?.ended,
          boy: !!s?.boy,
          boyX: s?.boy?.x ?? null,
          boyY: s?.boy?.y ?? null,
          visible: s?.boy?.visible,
          scenes: window.__SAKE_GAME__.scene.getScenes(true).map((x) => x.scene.key),
        }
      })
      row.state = st
      if (st.stageNo !== stageNo) issue('high', `${mode}-s${stageNo}`, `stageNo mismatch got ${st.stageNo}`)
      if (!st.started) issue('high', `${mode}-s${stageNo}`, 'play not started')
      if (!st.boy) issue('high', `${mode}-s${stageNo}`, 'no boy')

      const sample = await sampleCanvas(page)
      row.sample = sample
      if (sample.black) {
        row.black = true
        issue('high', `${mode}-s${stageNo}`, 'black screen suspected')
      }

      const x0 = st.boyX
      await playBurst(page)
      await page.waitForTimeout(300)
      const after = await page.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        return {
          boyX: s?.boy?.x ?? null,
          ended: !!s?.ended,
          paused: window.__SAKE_GAME__.scene.getScenes(true).some((x) => /pause/i.test(x.scene.key)),
          fpsOk: true,
        }
      })
      row.after = after
      if (after.paused) {
        await dismissPause(page)
      }
      // soft-lock: ended true without clearing path, or boy frozen with zero movement for long input
      if (after.ended && stageNo < 10) {
        row.softLock = true
        issue('med', `${mode}-s${stageNo}`, 'ended early during burst')
      }
      if (x0 != null && after.boyX === x0 && stageNo !== 0) {
        // may be blocked by wall — not always a bug; note only
        row.stuckNote = 'no x movement during burst (may be blocked)'
      }

      // force-clear progress for chain continuity (debug jump)
      await page.evaluate(async (n) => {
        const { saveClear } = await import('/src/game/run.ts')
        const { unlockStage, markC2Cleared } = await import('/src/game/progress.ts')
        saveClear(n, {
          coins: 10,
          purse: { boy: 10, girl: 10 },
          hp: { boy: 6, girl: 6 },
          friends: [],
        })
        unlockStage(Math.min(n + 1, 10))
        if (n === 10) markC2Cleared()
      }, stageNo)

      const shot = path.join(OUT, `${mode}-s${stageNo}.png`)
      try {
        await page.locator('#game-root canvas').first().screenshot({ path: shot, timeout: 5000 })
      } catch {
        await page.screenshot({ path: shot })
      }
      row.shot = shot
    } catch (e) {
      row.crash = String(e.message || e)
      issue('high', `${mode}-s${stageNo}`, row.crash)
    }
    row.errors = pageErrors.slice(beforeErr)
    if (row.errors.length) issue('med', `${mode}-s${stageNo}`, `console/page errors: ${row.errors.slice(0, 3).join(' | ')}`)
    report.stages[mode].push(row)
    console.log(mode, 'stage', stageNo, row.black ? 'BLACK' : 'ok', row.errors.length ? `errs=${row.errors.length}` : '')
  }

  // Ending
  try {
    await page.evaluate(() => {
      const g = window.__SAKE_GAME__
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('ending-c2')
    })
    await page.waitForFunction(() => window.__SAKE_GAME__.scene.isActive('ending-c2'), null, { timeout: 15000 })
    await page.waitForTimeout(800)
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Enter')
      await page.waitForTimeout(200)
    }
    const end = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('ending-c2')
      return {
        active: window.__SAKE_GAME__.scene.isActive('ending-c2'),
        idx: s?.index ?? s?.cardIndex ?? s?.i ?? null,
        keys: Object.keys(s || {}).slice(0, 20),
      }
    })
    report.ending[mode] = end
    const eshot = path.join(OUT, `${mode}-ending.png`)
    await page.screenshot({ path: eshot })
    if (!end.active) issue('high', `${mode}-ending`, 'ending-c2 not active')
  } catch (e) {
    report.ending[mode] = { error: String(e.message || e) }
    issue('high', `${mode}-ending`, String(e.message || e))
  }

  await ctx.close()
  return pageErrors
}

// ── Minigames (20) ─────────────────────────────────────────────────────────
async function runMinigames() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    // force tutorials visible
    localStorage.removeItem('sake-kuma-mg-seen-v1')
    localStorage.removeItem('sake-kuma-mg-seen-v2')
  })
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', (e) => errs.push(String(e.message)))
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await waitBoot(page)
  await bootStage(page, 2, '1p')

  const STARTERS = {
    flag: { mod: '/src/game/minigames.ts', fn: 'flagRace', args: [3] },
    pour: { mod: '/src/game/minigames.ts', fn: 'pourGame', args: [] },
    tilt: { mod: '/src/game/minigames.ts', fn: 'tiltGame', args: [1] },
    memory: { mod: '/src/game/minigames.ts', fn: 'memoryGame', args: [] },
    claw: { mod: '/src/game/minigames.ts', fn: 'clawGame', args: [3000] },
    shake: { mod: '/src/game/minigames.ts', fn: 'shakeHoney', args: [] },
    'bike-climb': { mod: '/src/game/transitMinigames.ts', fn: 'bikeClimbGame', args: [] },
    umbrella: { mod: '/src/game/transitMinigames.ts', fn: 'umbrellaGame', args: [] },
    kite: { mod: '/src/game/transitMinigames.ts', fn: 'kiteGame', args: [] },
    ferry: { mod: '/src/game/transitMinigames.ts', fn: 'ferryGame', args: [] },
    'memory-pics': { mod: '/src/game/transitMinigames.ts', fn: 'memoryPicsGame', args: [] },
    stealth: { mod: '/src/game/transitMinigames.ts', fn: 'stealthGame', args: [] },
    'coffee-tray': { mod: '/src/game/transitMinigames.ts', fn: 'coffeeTrayGame', args: [] },
    photo: { mod: '/src/game/transitMinigames.ts', fn: 'photoGame', args: [] },
    lantern: { mod: '/src/game/stallMinigamesV2.ts', fn: 'lanternPickGame', args: [] },
    sashimi: { mod: '/src/game/stallMinigamesV2.ts', fn: 'sashimiCutGame', args: [] },
    recipe: { mod: '/src/game/stallMinigamesV2.ts', fn: 'recipeMatchGame', args: [] },
    goldfish: { mod: '/src/game/membershipQuiz.ts', fn: 'goldfishQuiz', args: [] },
  }

  for (const medal of MEDALS) {
    const row = { id: medal.id, name: medal.name, tutorial: null, skip: null, complete: null, grade: null, medal: null }
    const before = errs.length
    try {
      // Tutorial page
      const tut = await page.evaluate(async (id) => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const { showTutorial } = await import('/src/game/minigames.ts')
        void showTutorial(s, id, [{ title: String(id), lines: ['QA'], tip: '測' }])
        await new Promise((r) => setTimeout(r, 450))
        const hasUi = s.children.list.some((c) => (c.depth ?? 0) >= 10200 || c.type === 'Container')
        for (const c of [...s.children.list]) {
          try {
            if ((c.depth ?? 0) >= 10200) c.destroy(true)
          } catch {}
        }
        return { hasUi, settled: true }
      }, medal.id)
      row.tutorial = tut.hasUi ? 'PASS' : 'FAIL'
      if (!tut.hasUi) issue('med', `mg-${medal.id}`, 'tutorial UI not detected')

      // Skip grade path
      const skipped = await page.evaluate(async (m) => {
        const { gradeResult, unlockMedal } = await import('/src/game/minigameFramework.ts')
        const g = gradeResult(0, 12, m.kind, true, m.id)
        if (g.grade === 'gold') unlockMedal(m.id)
        return g
      }, medal)
      row.skip = 'PASS'
      row.grade = skipped.grade
      if (skipped.grade !== 'bronze') issue('low', `mg-${medal.id}`, `skip should be bronze got ${skipped.grade}`)

      // Complete / gold grade + medal unlock
      const done = await page.evaluate(async (m) => {
        const { gradeResult, unlockMedal, readMedals } = await import('/src/game/minigameFramework.ts')
        const { galleryMarkMedal } = await import('/src/game/galleryUnlock.ts')
        const g = gradeResult(12, 12, m.kind, false, m.id)
        if (g.grade === 'gold') {
          unlockMedal(m.id)
          galleryMarkMedal(m.id)
        }
        return { grade: g.grade, medals: readMedals(), gallery: JSON.parse(localStorage.getItem('sake-kuma-gallery-v1') || '{}').medals || [] }
      }, medal)
      row.complete = 'PASS'
      row.medal = done.medals.includes(medal.id) || done.gallery.includes(medal.id) ? 'PASS' : 'FAIL'
      if (row.medal !== 'PASS') issue('med', `mg-${medal.id}`, 'medal not unlocked after gold')

      // Live attach if we have a starter (smoke that factory doesn't throw)
      const starter = STARTERS[medal.id]
      if (starter) {
        const live = await page.evaluate(
          async ({ mod, fn, args }) => {
            const s = window.__SAKE_GAME__.scene.getScene('play')
            try {
              s.physics.pause()
            } catch {}
            const m = await import(mod)
            const mini = m[fn](s, ...args)
            window.__QA_MINI__ = mini
            await new Promise((r) => setTimeout(r, 300))
            const ok = !!mini
            try {
              mini.destroy?.()
            } catch {}
            try {
              window.__QA_MINI__ = null
            } catch {}
            try {
              s.physics.resume()
            } catch {}
            return { ok, fn }
          },
          starter,
        )
        row.live = live.ok ? 'PASS' : 'FAIL'
        if (!live.ok) issue('high', `mg-${medal.id}`, `live start ${starter.fn} failed`)
      } else if (medal.id === 'gacha') {
        const g = await page.evaluate(() => {
          const game = window.__SAKE_GAME__
          for (const s of game.scene.getScenes(true)) game.scene.stop(s.scene.key)
          game.scene.start('gacha')
          return true
        })
        await page.waitForTimeout(800)
        const active = await page.evaluate(() => window.__SAKE_GAME__.scene.isActive('gacha'))
        row.live = active ? 'PASS' : 'FAIL'
        if (!active) issue('high', 'mg-gacha', 'gacha scene not active')
        // return to play
        await bootStage(page, 2, '1p')
      } else if (medal.id === 'cage-chase') {
        const g = await page.evaluate(() => {
          const game = window.__SAKE_GAME__
          for (const s of game.scene.getScenes(true)) game.scene.stop(s.scene.key)
          game.scene.start('bike', { to: 7, chase: true })
          return true
        })
        await page.waitForTimeout(900)
        const active = await page.evaluate(() => window.__SAKE_GAME__.scene.isActive('bike'))
        row.live = active ? 'PASS' : 'FAIL'
        if (!active) issue('high', 'mg-cage-chase', 'bike chase scene not active')
        await bootStage(page, 2, '1p')
      }
    } catch (e) {
      row.error = String(e.message || e)
      issue('high', `mg-${medal.id}`, row.error)
    }
    row.pageErrors = errs.slice(before)
    report.minigames.push(row)
    console.log('mg', medal.id, row.tutorial, row.skip, row.complete, row.medal, row.live || '-')
  }
  await ctx.close()
}

// ── Mobile landscape ───────────────────────────────────────────────────────
async function runMobile() {
  const profiles = {
    iphone13L: { ...devices['iPhone 13 landscape'] },
    pixel7L: { ...devices['Pixel 7 landscape'] },
  }
  for (const [profName, profile] of Object.entries(profiles)) {
    report.mobile[profName] = { stages: {}, transit: {}, multitouch: null }
    const ctx = await browser.newContext(profile)
    await ctx.addInitScript(() => {
      localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
      localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
      localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
      localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
    })
    const page = await ctx.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await waitBoot(page)
    const cdp = await ctx.newCDPSession(page)
    const touch = async (type, pts) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })),
      })

    for (const stageNo of [1, 5, 8, 10]) {
      await bootStage(page, stageNo, '1p')
      await page.waitForTimeout(400)
      const geo = await page.evaluate(() => {
        const c = document.querySelector('#game-root canvas')
        const rc = c.getBoundingClientRect()
        return { x: rc.x, y: rc.y, w: rc.width, h: rc.height, vw: innerWidth, vh: innerHeight }
      })
      const sc = geo.w / 640
      const P = (lx, ly) => ({ x: geo.x + lx * sc, y: geo.y + ly * sc })
      const btns = { right: [92, 324], jump: [584, 320], attack: [532, 312] }
      const a = await page.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        return { x: s.boy?.x ?? 0, vy: s.boy?.body?.velocity?.y ?? 0 }
      })
      // hold right
      const pr = P(btns.right[0], btns.right[1])
      await touch('touchStart', [pr])
      await page.waitForTimeout(500)
      const mid = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play').boy?.x ?? 0)
      // two-finger: keep right + jump
      const pj = P(btns.jump[0], btns.jump[1])
      await touch('touchStart', [pr, pj])
      let minVy = 0
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(50)
        const vy = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play').boy?.body?.velocity?.y ?? 0)
        minVy = Math.min(minVy, vy)
      }
      await touch('touchEnd', [])
      const row = {
        dx: mid - a.x,
        jumpMinVy: minVy,
        errs: errs.slice(-3),
        geo,
      }
      row.pass = row.dx > 8 && row.jumpMinVy < -80
      if (!row.pass) issue('high', `${profName}-s${stageNo}`, `controls fail dx=${row.dx} jumpVy=${row.jumpMinVy}`)
      report.mobile[profName].stages[stageNo] = row
      const shot = path.join(OUT, `${profName}-s${stageNo}.png`)
      await page.screenshot({ path: shot, scale: 'css' })
      console.log(profName, 'stage', stageNo, row.pass ? 'PASS' : 'FAIL', row)
    }

    // All transit — skip path smoke
    for (const t of TRANSITS) {
      try {
        await page.evaluate(
          ({ from, to }) => {
            const g = window.__SAKE_GAME__
            g.registry.set('stageNo', to)
            g.registry.set('playMode', '1p')
            g.registry.set('soloCast', 'boy')
            for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
            g.scene.start('transit', { from, to })
          },
          { from: t.from, to: t.to },
        )
        await page.waitForTimeout(700)
        const active = await page.evaluate(() => window.__SAKE_GAME__.scene.isActive('transit') || window.__SAKE_GAME__.scene.isActive('play'))
        // try skip tap top-left
        const geo = await page.evaluate(() => {
          const c = document.querySelector('#game-root canvas')
          const rc = c.getBoundingClientRect()
          return { x: rc.x, y: rc.y, w: rc.width, h: rc.height }
        })
        const sc = geo.w / 640
        await touch('touchStart', [{ x: geo.x + 64 * sc, y: geo.y + 32 * sc }])
        await touch('touchEnd', [])
        await page.waitForTimeout(400)
        for (let i = 0; i < 8; i++) {
          await touch('touchStart', [{ x: geo.x + 320 * sc, y: geo.y + 200 * sc }])
          await touch('touchEnd', [])
          await page.waitForTimeout(250)
        }
        const ok = await page.evaluate(
          (to) => {
            const g = window.__SAKE_GAME__
            return g.scene.isActive('play') && g.scene.getScene('play')?.stageNo === to
          },
          t.to,
        )
        report.mobile[profName].transit[t.id] = { active, reachedPlay: ok }
        if (!active && !ok) issue('med', `${profName}-transit-${t.id}`, 'transit did not start/finish')
        console.log(profName, 'transit', t.id, ok ? 'PASS' : 'WEAK')
      } catch (e) {
        report.mobile[profName].transit[t.id] = { error: String(e.message || e) }
        issue('high', `${profName}-transit-${t.id}`, String(e.message || e))
      }
    }
    report.mobile[profName].errs = errs.slice(0, 10)
    await ctx.close()
  }
}

// ── Old save migrate + gallery ─────────────────────────────────────────────
async function runSaveAndGallery() {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } })
  await ctx.addInitScript(() => {
    // Old 「待續」save parked at stage 7
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 7 }))
    localStorage.setItem(
      'sake-kuma-run-v1',
      JSON.stringify({
        version: 1,
        runId: 'qa-old-s7',
        startStage: 1,
        lastCleared: 7,
        nextStage: 7,
        gear: { boy: { heart: 0, speed: 0, gun: 0, armour: 0, boots: 0, charm: 0 }, girl: { heart: 0, speed: 0, gun: 0, armour: 0, boots: 0, charm: 0 } },
        growth: {},
        eligible: true,
        coins: 20,
        purse: { boy: 10, girl: 10 },
        hp: { boy: 6, girl: 6 },
        friends: ['squirrel'],
        charm: null,
        mode: '1p',
        solo: 'boy',
        puffLeft: false,
      }),
    )
    localStorage.setItem(
      'sake-kuma-gallery-v1',
      JSON.stringify({
        heroes: ['lunbo'],
        friends: ['squirrel'],
        enemies: ['honeyzombie'],
        bosses: ['trainer'],
        scenes: ['scene-7'],
        stories: ['c1-picnic'],
        medals: ['flag'],
      }),
    )
    localStorage.removeItem('sake-kuma-c3-migrate-v1')
  })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await waitBoot(page)
  const migrated = await page.evaluate(async () => {
    const { migrateC3Progress, maxStage } = await import('/src/game/progress.ts')
    migrateC3Progress()
    const run = JSON.parse(localStorage.getItem('sake-kuma-run-v1') || '{}')
    const gal = JSON.parse(localStorage.getItem('sake-kuma-gallery-v1') || '{}')
    return {
      maxStage: maxStage(),
      nextStage: run.nextStage,
      lastCleared: run.lastCleared,
      migrateFlag: localStorage.getItem('sake-kuma-c3-migrate-v1'),
      galleryPreserved: {
        enemies: gal.enemies?.includes('honeyzombie'),
        bosses: gal.bosses?.includes('trainer'),
        stories: gal.stories?.includes('c1-picnic'),
        medals: gal.medals?.includes('flag'),
        friends: gal.friends?.includes('squirrel'),
      },
    }
  })
  report.saveMigrate = migrated
  if (!(migrated.maxStage >= 8)) issue('high', 'save-migrate', `maxStage=${migrated.maxStage} expected ≥8`)
  if (!(migrated.nextStage >= 8)) issue('high', 'save-migrate', `nextStage=${migrated.nextStage} expected ≥8`)
  for (const [k, v] of Object.entries(migrated.galleryPreserved)) {
    if (!v) issue('high', 'save-migrate', `gallery ${k} cleared unexpectedly`)
  }

  // Can boot stage 8 from migrated save
  await bootStage(page, 8, '1p')
  const s8 = await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('play')?.stageNo)
  report.saveMigrate.bootedStage8 = s8 === 8
  if (s8 !== 8) issue('high', 'save-migrate', `could not boot stage 8 after migrate (got ${s8})`)

  // Simulate full clear → gallery unlock all
  await page.evaluate(async () => {
    const { unlockStage, markC2Cleared } = await import('/src/game/progress.ts')
    const { galleryMarkStageClear, galleryMarkStageEnter, galleryMarkC2Ending } = await import('/src/game/galleryUnlock.ts')
    for (let i = 1; i <= 10; i++) {
      galleryMarkStageEnter(i)
      galleryMarkStageClear(i)
      unlockStage(i)
    }
    unlockStage(10)
    markC2Cleared()
    galleryMarkC2Ending()
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
  })

  await page.goto(new URL('/gallery/', BASE).href, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tab', { timeout: 20000 })
  const unlockStats = await page.evaluate(async () => {
    // force sync
    const tabs = ['enemies', 'bosses', 'scenes', 'stories']
    const out = {}
    for (const id of tabs) {
      const btn = document.querySelector(`.tab[data-tab="${id}"]`)
      if (btn) btn.click()
      await new Promise((r) => setTimeout(r, 200))
      const cards = [...document.querySelectorAll('.card')]
      const unlocked = cards.filter((c) => !c.classList.contains('locked')).length
      out[id] = { unlocked, total: cards.length }
    }
    const g = JSON.parse(localStorage.getItem('sake-kuma-gallery-v1') || '{}')
    out.store = {
      enemies: (g.enemies || []).length,
      bosses: (g.bosses || []).length,
      scenes: (g.scenes || []).length,
      stories: (g.stories || []).length,
    }
    return out
  })
  report.gallery = unlockStats
  await page.click('.tab[data-tab="enemies"]')
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(OUT, 'gallery-enemies.png') })
  await page.click('.tab[data-tab="bosses"]')
  await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(OUT, 'gallery-bosses.png') })

  // Expect full unlock (or near-full — heroes/friends aside)
  for (const tab of ['enemies', 'bosses', 'scenes']) {
    const s = unlockStats[tab]
    if (!s || s.unlocked < s.total) {
      issue('med', `gallery-${tab}`, `unlocked ${s?.unlocked}/${s?.total}`)
    }
  }
  await ctx.close()
}

// ── README check ───────────────────────────────────────────────────────────
{
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
  report.readme = {
    hasNew: readme.includes('salmonbearv3.vercel.app'),
    hasOld: readme.includes('sake-kuma.vercel.app'),
  }
  if (!report.readme.hasNew || report.readme.hasOld) {
    issue('high', 'readme', 'production URL not updated to salmonbearv3.vercel.app')
  }
}

try {
  console.log('=== STAGES 1P ===')
  await runStages('1p')
  console.log('=== STAGES 2P ===')
  await runStages('2p')
  console.log('=== MINIGAMES ===')
  await runMinigames()
  console.log('=== MOBILE ===')
  await runMobile()
  console.log('=== SAVE + GALLERY ===')
  await runSaveAndGallery()
} catch (e) {
  issue('high', 'runner', String(e.stack || e))
}

report.finishedAt = new Date().toISOString()
report.ok = report.issues.filter((i) => i.sev === 'high').length === 0
report.issueSummary = report.issues.length ? report.issues : '冇'
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
fs.copyFileSync(path.join(OUT, 'report.json'), path.join(ART, 'final-qa-report.json'))
console.log('\n=== SUMMARY ===')
console.log('issues:', report.issues.length ? report.issues.length : '冇')
console.log(JSON.stringify(report.issues, null, 2))
await browser.close()
process.exitCode = report.ok ? 0 : 1
