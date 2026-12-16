/**
 * fix-play-9 A1/A2 — mall encounter cam pan + invisible platform purge (844×390).
 * True keyboard walk into encounter and clear; debug solids dump; jump under hanging tips.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47931/'
const OUT = 'docs/qa-fix-play-9'
const ART = '/opt/cursor/artifacts/fix-play-9'
const GW = 640
const GH = 360
const MIN_SX = 160
const MAX_SX = GW - 260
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
  return p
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

async function sample(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
    if (!s?.boy) return null
    const scrollX = s.cameras.main.worldView?.x ?? s.cameras.main.scrollX
    const enc = (s.encounters ?? []).find((e) => e.active)
    const lock = s.encCamLock
    return {
      t: performance.now(),
      scrollX,
      boyX: s.boy.x,
      boyY: s.boy.y,
      screenX: s.boy.x - scrollX,
      bossFight: !!s.bossFight,
      encActive: !!enc,
      encPhase: enc?.phase ?? null,
      encLock: lock ? { ...lock } : null,
      encPanning: !!s.encCamPanning,
      floorY: s.registry?.get?.('laneFloorY') ?? null,
    }
  })
}

async function dismissOverlays(page) {
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
    if (!s) return
    try {
      s.storyIntro?.destroy?.()
    } catch {
      /* */
    }
    s.storyIntro = null
    s.coffeeDone = true
    // Only tear down true fullscreen modals (quiz / stall cards), not HUD pads.
    for (const c of [...(s.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {
        /* */
      }
    }
    try {
      s.physics?.resume?.()
    } catch {
      /* */
    }
    s.time.paused = false
    s.started = true
  })
}

async function armAssist(page) {
  await dismissOverlays(page)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
    if (!s?.boy) return
    s.boy.hp = Math.max(s.boy.hp, 14)
    s.boy.alive = true
    s.boy.grace = s.time.now + 600000
    s.boy.hurtCd = 0
    // Soft-clear stray non-encounter blockers while walking to arena.
    if (!s.encCamLock && !s.encCamPanning) {
      for (const o of [...(s.enemies?.getChildren?.() ?? [])]) {
        const e = o
        if (!e?.active) continue
        if (e.getData?.('encounter')) continue
        if (Math.abs(e.x - s.boy.x) < 260 && e.x > s.boy.x - 60) {
          try {
            e.disableBody?.(true, true)
            e.destroy?.()
          } catch {
            /* */
          }
        }
      }
    }
  })
}

async function dumpSolids(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
    if (!s) return null
    // Terrain solids (custom engine — not arcade). Mark platforms/slopes.
    const solids =
      typeof s.terrainSolidsForQa === 'function'
        ? s.terrainSolidsForQa().filter((x) => x.kind === 'platform' || x.kind === 'slope' || x.kind === 'step')
        : []
    const floor = s.boy ? Math.round(s.boy.y / 1) : 0
    // Arcade static bodies without a visible texture key / alpha
    const staticBodies = []
    const orphanArcade = []
    try {
      const bodies = []
      s.physics?.world?.staticTree?.iterate?.((b) => bodies.push(b))
      if (!bodies.length && s.ground?.getChildren) {
        for (const go of s.ground.getChildren()) {
          const b = go.body
          if (!b) continue
          bodies.push(b)
        }
      }
      for (const b of bodies) {
        const go = b.gameObject ?? b
        const tex = go.texture?.key
        const visible = go.visible !== false && (go.alpha ?? 1) > 0.05
        const row = {
          x: Math.round(b.x ?? go.x ?? 0),
          y: Math.round(b.y ?? go.y ?? 0),
          w: Math.round(b.width ?? go.displayWidth ?? 0),
          h: Math.round(b.height ?? go.displayHeight ?? 0),
          tex: tex ?? null,
          visible,
          type: go.type,
          decoOnly: !!go.getData?.('decoOnly'),
        }
        staticBodies.push(row)
        if ((!row.tex || row.tex === '__MISSING') && !row.decoOnly && row.w > 4 && row.h > 4) {
          orphanArcade.push(row)
        }
      }
    } catch (err) {
      orphanArcade.push({ error: String(err?.message ?? err) })
    }
    // Hanging boards must not have bodies
    const hanging = []
    const walk = (o, d = 0) => {
      if (!o || d > 16) return
      if (o.texture?.key === 'sign-hanging') {
        hanging.push({
          x: o.x,
          y: o.y,
          hasBody: !!o.body,
          decoOnly: !!o.getData?.('decoOnly'),
        })
      }
      if (o.list) for (const c of o.list) walk(c, d + 1)
    }
    for (const c of s.children?.list ?? []) walk(c)
    return { solids, staticBodies: staticBodies.length, orphanArcade, hanging, floor }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
page.on('pageerror', (e) => push({ kind: 'pageerror', message: String(e.message) }))
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
})
// hitbox=1 enables arcade debug draw
await page.goto(BASE + '?hitbox=1&t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 })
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
  s.coffeeDone = true
})
await armAssist(page)
await clickGame(page, GW / 2, GH / 2)

// —— A2 debug shots at entry / 搶答 / 光柱 ——
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  s.debugOverlay?.enabled === false && s.debugOverlay?.toggle?.()
  s.resetPhysicsDebug?.(true)
})
await page.waitForTimeout(200)
await shot(page, 'a2-debug-entry')

// Soft-warp camera along mall for debug (boy still walks — only scroll for shots)
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  // Membership stall ~1480
  s.boy.x = 1480
  s.boy.y = s.boy.y
  s.cameras.main.scrollX = 1480 - 320
})
await page.waitForTimeout(300)
await shot(page, 'a2-debug-quiz')

await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  s.boy.x = 2010
  s.cameras.main.scrollX = 2010 - 320
})
await page.waitForTimeout(300)
await shot(page, 'a2-debug-pillar')

let solidsDump = null
try {
  solidsDump = await dumpSolids(page)
  fs.writeFileSync(path.join(OUT, 'a2-solids-dump.json'), JSON.stringify(solidsDump, null, 2))
  push({
    kind: 'solids-dump',
    hanging: solidsDump?.hanging?.length,
    orphanArcade: solidsDump?.orphanArcade?.length,
    terrainN: solidsDump?.solids?.length,
  })
} catch (e) {
  push({ kind: 'solids-dump-error', message: String(e?.message ?? e) })
}

// Reset to start for true-flow walk
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  s.boy.x = 120
  s.cameras.main.setBounds(0, 0, s.cameras.main._bounds?.width ?? 5700, 360)
  s.encCamLock = null
  s.encCamPanning = false
  s.camHardScroll = true
})
await armAssist(page)

// Jump under hanging tips (true keyboard near signs)
async function jumpUnderSign(page, x, shotName) {
  await dismissOverlays(page)
  await page.evaluate((x) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    s.boy.x = x
    s.boy.y = (typeof s.laneFloorY === 'number' ? s.laneFloorY : 286)
    const body = s.boy.body
    if (body) {
      body.velocity.x = 0
      body.velocity.y = 0
    }
    s.cameras.main.scrollX = Math.max(0, x - 320)
  }, x)
  await page.waitForTimeout(200)
  const yBefore = (await sample(page))?.boyY
  // Jump = KeyG (SNES B); hold to apex, capture mid-air then land.
  await page.keyboard.down('KeyG')
  await page.waitForTimeout(280)
  const mid = await sample(page)
  await page.keyboard.up('KeyG')
  await page.waitForTimeout(200)
  await shot(page, shotName)
  await page.waitForTimeout(900)
  const after = await sample(page)
  // Hanging tip bottoms sit near floor-120; floating on the tip ≈ y < floor-90 with no deck.
  const tipBand = after && after.boyY < 200
  return {
    yBefore,
    apexY: mid?.boyY,
    yAfter: after?.boyY,
    boyX: after?.boyX,
    stuckOnTip: !!tipBand,
  }
}

const jumpQuiz = await jumpUnderSign(page, 1480, 'a2-jump-quiz-sign')
const jumpPillar = await jumpUnderSign(page, 2010, 'a2-jump-pillar-sign')
push({ kind: 'jump-under-sign', jumpQuiz, jumpPillar })

// —— A1 true walk from mall start into encounter ——
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  s.boy.x = 120
  s.cameras.main.setBounds(0, 0, 5700, 360)
  s.encCamLock = null
  s.encCamPanning = false
  for (const enc of s.encounters ?? []) {
    try {
      enc.resetFromCheckpoint?.()
    } catch {
      /* */
    }
  }
})
await armAssist(page)

const samples = []
let prevScroll = null
let shotLockEnter = false
let shotLocked = false
let shotUnlock = false
let wasLocked = false
let i = 0
let jumpPhase = 0

await page.keyboard.down('KeyD')
const deadline = Date.now() + 300000
while (Date.now() < deadline) {
  if (jumpPhase <= 0) {
    await page.keyboard.down('KeyG')
    await page.waitForTimeout(450)
    await page.keyboard.up('KeyG')
    jumpPhase = 3
  } else {
    await page.waitForTimeout(250)
    jumpPhase--
  }
  if (i % 4 === 0) await page.keyboard.press('KeyF')

  const texts = await allTexts(page)
  // Only real modal prompts — NOT float greetings like「會員中心姐姐：…」
  if (
    texts.some(
      (t) =>
        t.includes('▶ 開始') ||
        t === '略過' ||
        t.includes('撳一下繼續') ||
        t.includes('金魚眼搶答') ||
        /[金銀銅]級/.test(t),
    )
  ) {
    await page.keyboard.up('KeyD')
    const skip = await findTextPos(page, '略過')
    if (skip) await clickGame(page, skip.x, skip.y)
    const start = await findTextPos(page, '開始')
    if (start) await clickGame(page, start.x, start.y)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    await dismissOverlays(page)
    await armAssist(page)
    await page.keyboard.down('KeyD')
  }

  const s = await sample(page)
  if (s) {
    const dScroll = prevScroll == null ? 0 : Math.abs(s.scrollX - prevScroll)
    prevScroll = s.scrollX
    const row = {
      i,
      t: s.t,
      boyX: s.boyX,
      boyY: s.boyY,
      scrollX: s.scrollX,
      screenX: s.screenX,
      dScroll,
      inBand: s.screenX >= MIN_SX - 0.5 && s.screenX <= MAX_SX + 0.5,
      encActive: s.encActive,
      encPanning: s.encPanning,
      encLock: s.encLock,
    }
    samples.push(row)

    if (s.encPanning && !shotLockEnter && s.boyX >= 2300) {
      await shot(page, 'a1-cam-lock-enter')
      shotLockEnter = true
    }
    if (s.encLock && !s.encPanning && !shotLocked) {
      await shot(page, 'a1-cam-locked')
      shotLocked = true
      wasLocked = true
    }
    if (wasLocked && !s.encLock && !s.encPanning && !shotUnlock && s.boyX >= 2400) {
      await shot(page, 'a1-cam-unlock')
      shotUnlock = true
    }
    // During lock: mash attack to clear waves (D still held against right wall).
    if (s.encLock && !s.encPanning && i % 2 === 0) {
      await page.keyboard.press('KeyF')
    }
    // Done once unlocked after a lock, or passed arena
    if (shotUnlock && s.boyX >= 3200) break
    if (s.boyX >= 3400) break
  }
  i++
  // Heal only — avoid tearing down UI every few ticks.
  if (i % 24 === 0) {
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__?.scene?.getScene?.('play')
      if (!s?.boy) return
      s.boy.hp = Math.max(s.boy.hp, 14)
      s.boy.alive = true
      s.boy.grace = s.time.now + 600000
      s.coffeeDone = true
      if (!s.encCamLock && !s.encCamPanning) {
        for (const o of [...(s.enemies?.getChildren?.() ?? [])]) {
          const e = o
          if (!e?.active || e.getData?.('encounter')) continue
          if (Math.abs(e.x - s.boy.x) < 260 && e.x > s.boy.x - 60) {
            try {
              e.disableBody?.(true, true)
              e.destroy?.()
            } catch {
              /* */
            }
          }
        }
      }
    })
  }
}
await page.keyboard.up('KeyD')
await page.keyboard.up('KeyG')

if (!shotLockEnter) await shot(page, 'a1-cam-lock-enter')
if (!shotLocked) await shot(page, 'a1-cam-locked')
if (!shotUnlock) await shot(page, 'a1-cam-unlock')

const explore = samples.filter((r) => !r.bossFight)
// Band rule applies outside pan tweens (pan may briefly leave the band).
const bandSamples = explore.filter((r) => !r.encPanning)
const outOfBand = bandSamples.filter((r) => !r.inBand)
const bigJump = []
for (let k = 1; k < explore.length; k++) {
  const a = explore[k - 1]
  const b = explore[k]
  const dt = Math.max(1, (b.t ?? 0) - (a.t ?? 0))
  if (dt > 400) continue
  // Pan windows are allowed to exceed 120 — exclude
  if (a.encPanning || b.encPanning) continue
  const rate = (b.dScroll * 250) / dt
  if (rate > 120) bigJump.push({ ...b, rate, dt })
}

const summary = {
  samples: explore.length,
  outOfBand: outOfBand.length,
  maxScreenX: Math.max(...explore.map((r) => r.screenX), 0),
  minScreenX: Math.min(...explore.map((r) => r.screenX), 999),
  bigJump: bigJump.length,
  hadLock: explore.some((r) => r.encLock),
  hadPan: explore.some((r) => r.encPanning),
  lastBoyX: explore.at(-1)?.boyX ?? null,
  shots: { shotLockEnter, shotLocked, shotUnlock },
  jumpQuiz,
  jumpPillar,
  hangingNoBody: (solidsDump?.hanging ?? []).every((h) => !h.hasBody),
  pass:
    outOfBand.length === 0 &&
    bigJump.length === 0 &&
    explore.some((r) => r.encLock) &&
    (explore.at(-1)?.boyX ?? 0) >= 3000,
}
push({ kind: 'summary', ...summary })

const cameraLog = { summary, samples: explore }
fs.writeFileSync(path.join(OUT, 'camera-log.json'), JSON.stringify(cameraLog, null, 2))
fs.writeFileSync(path.join(OUT, 'a1-a2-results.json'), JSON.stringify(log, null, 2))
try {
  fs.copyFileSync(path.join(OUT, 'camera-log.json'), path.join(ART, 'camera-log.json'))
} catch {
  /* */
}

await browser.close()
console.log(summary.pass ? 'PASS a1-a2' : 'FAIL a1-a2', summary)
process.exit(summary.pass ? 0 : 1)
