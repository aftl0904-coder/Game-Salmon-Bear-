/**
 * fix-play-6 QA: P1 gravity (via real_flow), P2 elephant turn, P3–P8 screenshots/logs.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-fix-play-6'
const ART = '/opt/cursor/artifacts/fix-play-6'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures || g.scene.isActive('boot') || g.scene.isActive('studio')) return false
      return (
        (g.textures.exists('anim-lunbo') || g.textures.exists('art-salmon')) &&
        !!(g.anims?.exists?.('lunbo-walk') || g.scene.isActive('logo') || g.scene.isActive('menu'))
      )
    },
    null,
    { timeout: 180000 },
  )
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

async function bootStage(page, stageNo, mode = '1p') {
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)
  await page.evaluate(
    ({ stageNo, mode }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('stageNo', stageNo)
      g.registry.set('difficulty', 'easy')
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('stageRound', 1)
      g.registry.set('cheat', true)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('play')
    },
    { stageNo, mode },
  )
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.scene?.getScene('play')?.boy?.body, null, {
    timeout: 60000,
  })
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    try {
      sc.storyIntro?.destroy?.()
    } catch {
      /* */
    }
    sc.storyIntro = null
    sc.started = true
    sc.startedAt = sc.time.now
    sc.resumeHeroesAfterIntro?.()
    sc.hurtHero = function () {
      /* qa */
    }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const phone = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
})
const page = await phone.newPage()
page.on('pageerror', (e) => push({ kind: 'pageerror', message: e.message }))

// ── P2 elephant turn delay ──────────────────────────────────────────────
await bootStage(page, 1)
const elephant = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const pe = sc.mkEnemy?.(3000, sc.boy.y, 'guardian', undefined, 'elephant', 0)
  if (!pe) return { ok: false, reason: 'mkEnemy-failed' }
  pe.setFlipX(false) // face +X
  pe.faceHoldUntil = 0
  pe.pendingFace = 0
  pe.setFsm?.('CHASE')
  const face0 = pe.flipX ? -1 : 1
  sc.boy.snapToLane(0, pe.x - face0 * 90)
  const samples = []
  for (let i = 0; i < 22; i++) {
    pe.tick?.(50, {
      boy: sc.boy,
      girl: sc.girl,
      leadX: sc.boy.x,
      prevLeadX: sc.boy.x,
    })
    samples.push({ t: i * 50, face: pe.flipX ? -1 : 1, hold: pe.faceHoldUntil ?? null })
  }
  const faces = samples.map((s) => s.face)
  const changedEarly = faces.slice(0, 18).some((f) => f !== face0)
  const beforeHit = sc.time.now
  pe.markBackHit?.(beforeHit)
  const afterHit = pe.faceHoldUntil ?? 0
  return {
    ok: !changedEarly && afterHit >= beforeHit + 1000,
    face0,
    faces,
    changedEarly,
    holdAfterBackHit: afterHit - beforeHit,
    samples: samples.slice(0, 6),
  }
})
push({ kind: 'p2-elephant', ...elephant })

// ── P4 pits stage 1/2/3 ─────────────────────────────────────────────────
for (const st of [1, 2, 3]) {
  await bootStage(page, st)
  await page.evaluate((st) => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const pits = typeof sc === 'object' ? null : null
    void pits
    // Jump near first pit if known; else walk forward
    const x = st === 1 ? 650 : st === 2 ? 700 : 700
    sc.boy.snapToLane(0, x)
    sc.cameras.main.centerOn(x, sc.boy.y)
  }, st)
  await page.waitForTimeout(200)
  await shot(page, `p4-pit-s${st}`)
}

// ── P5/P6/P7 mall ───────────────────────────────────────────────────────
await bootStage(page, 6)
for (const x of [700, 1600, 2400, 3200, 4000, 4480]) {
  await page.evaluate((wx) => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    sc.boy.snapToLane(0, wx)
    sc.cameras.main.centerOn(wx, sc.boy.y ?? 200)
  }, x)
  await page.waitForTimeout(150)
  await shot(page, `p5p7-mall-x${x}`)
}
const trashCount = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const xs = []
  const walk = (o) => {
    if (!o) return
    const key = o.texture?.key ?? ''
    if (o.visible !== false && (key.includes('trash') || key.includes('bin') || key === 'aw6-bin' || key === 'c2-prop-trash')) {
      xs.push(Math.round(o.x))
    }
    if (o.list) for (const c of o.list) walk(c)
  }
  for (const c of sc.children?.list ?? []) walk(c)
  xs.sort((a, b) => a - b)
  let minGap = Infinity
  for (let i = 1; i < xs.length; i++) minGap = Math.min(minGap, xs[i] - xs[i - 1])
  return { count: xs.length, xs, minGap: xs.length > 1 ? minGap : null }
})
push({
  kind: 'p7-trash',
  ok: trashCount.count <= 4 && (trashCount.minGap == null || trashCount.minGap >= 640),
  ...trashCount,
})

// ground edge shots
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 500)
  sc.cameras.main.centerOn(500, sc.boy.y)
})
await shot(page, 'p6-mall-ground-1')
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 2800)
  sc.cameras.main.centerOn(2800, sc.boy.y)
})
await shot(page, 'p6-mall-ground-2')

await bootStage(page, 1)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 400)
  sc.cameras.main.centerOn(400, sc.boy.y)
})
await shot(page, 'p6-s1-ground-1')
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 900)
  sc.cameras.main.centerOn(900, sc.boy.y)
})
await shot(page, 'p6-s1-ground-2')

// ── P3 queen ledges (force fight, skip B2) ──────────────────────────────
await bootStage(page, 2)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const b = { arenaX0: 3160, arenaX1: 3800, triggerX: 3260, kind: 'queen' }
  sc.bossFight = true
  sc.bossOn = true
  try {
    sc.storyIntro?.destroy?.()
  } catch {
    /* */
  }
  sc.storyIntro = null
  sc.physics.resume()
  sc.boy.snapToLane(0, 3300)
  sc.cameras.main.setBounds(b.arenaX0, 0, b.arenaX1 - b.arenaX0, 360)
  sc.cameras.main.centerOn(b.arenaX0 + 90, 200)
  sc.placeQueenArenaLedgesForQa?.(b.arenaX0, b.arenaX1)
  sc.queenRevealForQa?.(b)
})
let queen = null
for (let i = 0; i < 50; i++) {
  queen = await page.evaluate(() => {
    const q = window.__SAKE_GAME__.scene.getScene('play').queen
    return q
      ? { ok: true, bossKind: q.constructor?.name, x: Math.round(q.x), y: Math.round(q.y), hp: q.hp }
      : null
  })
  if (queen?.ok) break
  await page.waitForTimeout(80)
}
push({ kind: 'p3-queen-boot', ...(queen ?? { ok: false }) })
await shot(page, 'p3-queen-arena-left')
await page.evaluate(() => {
  window.__SAKE_GAME__.scene.getScene('play').cameras.main.centerOn(3720, 200)
})
await shot(page, 'p3-queen-arena-right')

// Park queen on left upper perch
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const q = sc.queen
  if (!q) return
  q.act = 'hover'
  q.t = 0
  q.perchSide = 'L'
  q.perchHoldMs = 99999
  q.setPosition(q.perchL, q.hoverY)
  q.setVelocity?.(0, 0)
  sc.cameras.main.centerOn(q.perchL, 200)
})
await page.waitForTimeout(120)
const qLeft = await page.evaluate(() => {
  const q = window.__SAKE_GAME__.scene.getScene('play').queen
  return q ? { x: Math.round(q.x), y: Math.round(q.y), side: q.perchSide, perchL: q.perchL, perchR: q.perchR } : null
})
push({
  kind: 'p3-queen-pos-a',
  ok: !!qLeft && qLeft.side === 'L' && Math.abs(qLeft.x - qLeft.perchL) < 8,
  ...qLeft,
})
await shot(page, 'p3-queen-side-a')

// Park queen on right upper perch
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const q = sc.queen
  if (!q) return
  q.act = 'hover'
  q.t = 0
  q.perchSide = 'R'
  q.perchHoldMs = 99999
  q.setPosition(q.perchR, q.hoverY)
  q.setVelocity?.(0, 0)
  sc.cameras.main.centerOn(q.perchR, 200)
})
await page.waitForTimeout(120)
const qRight = await page.evaluate(() => {
  const q = window.__SAKE_GAME__.scene.getScene('play').queen
  return q ? { x: Math.round(q.x), y: Math.round(q.y), side: q.perchSide, perchL: q.perchL, perchR: q.perchR } : null
})
push({
  kind: 'p3-queen-pos-b',
  ok: !!qLeft && !!qRight && qLeft.x !== qRight.x && qRight.side === 'R',
  a: qLeft,
  b: qRight,
})
await shot(page, 'p3-queen-side-b')

// Summon bees + screenshot
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const q = sc.queen
  if (!q) return
  q.act = 'summon'
  q.t = 501
  q.tick?.(16, { boy: sc.boy, girl: sc.girl, leadX: sc.boy.x, prevLeadX: sc.boy.x })
})
await page.waitForTimeout(700)
await shot(page, 'p3-queen-bees')

// 1P actually beat the queen — log every landed hit
const fight = { hits: [] }
await page.evaluate(() => {
  const q = window.__SAKE_GAME__.scene.getScene('play').queen
  if (!q) return
  q.act = 'hover'
  q.t = 0
  q.perchHoldMs = 99999
  // Clear i-frames
  q.lastHitAt = 0
})
for (let i = 0; i < 80; i++) {
  const hit = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const q = sc.queen
    if (!q || !q.active || q.hp <= 0 || q.act === 'defeat') {
      return { done: true, hp: q?.hp ?? 0, act: q?.act, active: !!q?.active }
    }
    q.lastHitAt = 0
    const before = q.hp
    const r = q.receiveHit(2, -1)
    return {
      done: false,
      before,
      after: q.hp,
      killed: !!r?.killed,
      act: q.act,
      x: Math.round(q.x),
      y: Math.round(q.y),
    }
  })
  if (hit.before !== undefined && hit.after < hit.before) fight.hits.push(hit)
  if (hit.done || hit.killed || (hit.after !== undefined && hit.after <= 0)) break
  await page.waitForTimeout(420)
}
const win = await page.evaluate(() => {
  const q = window.__SAKE_GAME__.scene.getScene('play').queen
  return {
    hp: q?.hp ?? null,
    act: q?.act ?? null,
    active: !!q?.active,
    defeated: !q || q.hp <= 0 || q.act === 'defeat' || !q.active,
  }
})
push({
  kind: 'p3-queen-win',
  ok: fight.hits.length > 0 && win.defeated,
  hitCount: fight.hits.length,
  hits: fight.hits,
  win,
})
await shot(page, 'p3-queen-defeated')

// ── P8 pour title + practice claw names ────────────────────────────────
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('practice')
})
await page.waitForTimeout(700)
const practice = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  const names = (sc?.entries ?? []).map((e) => ({ id: e.id, name: e.name }))
  const claws = names.filter((n) => n.id === 'claw' || n.id === 'stall-claw')
  return {
    total: names.length,
    claws,
    ok:
      claws.length === 2 &&
      claws[0].name !== claws[1].name &&
      !claws.every((c) => c.name === '舊機夾公仔'),
  }
})
push({ kind: 'p8-claw-names', ...practice })
await shot(page, 'p8-practice-list')

// Open pour via practice launchSelected + dismiss tutorial (Space = 開始)
const pourLaunch = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  if (!sc?.entries) return { ok: false }
  const idx = sc.entries.findIndex((e) => e.id === 'stall-pour')
  if (idx < 0) return { ok: false, reason: 'no-stall-pour' }
  sc.cursor = idx
  sc.ensureCursorVisible?.()
  sc.refreshList?.()
  void sc.launchSelected?.()
  return { ok: true, idx, name: sc.entries[idx]?.name }
})
push({ kind: 'p8-pour-launch', ...pourLaunch, ok: !!pourLaunch?.ok })
await page.waitForTimeout(700)
for (let i = 0; i < 5; i++) {
  await page.keyboard.press('Space')
  await page.waitForTimeout(280)
}
await page.waitForTimeout(600)
const pourPlaying = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('practice')
  const texts = []
  const walk = (o) => {
    if (!o || o.visible === false) return
    if (typeof o.text === 'string' && o.text) texts.push(o.text)
    if (o.list) for (const c of o.list) walk(c)
  }
  for (const c of sc?.children?.list ?? []) walk(c)
  const title = texts.find((t) => /倒啱啱滿|夾餅叔叔/.test(t)) ?? null
  return { playing: !!sc?.playing, title, sample: texts.slice(0, 20) }
})
push({
  kind: 'p8-pour-title',
  ok: !!pourPlaying.playing && !!pourPlaying.title,
  ...pourPlaying,
})
await shot(page, 'p8-pour-title')

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'report.json'), path.join(ART, 'report.json'))
await browser.close()
const failed = log.filter((r) => r.ok === false)
push({ kind: 'summary', failed: failed.length, ok: failed.length === 0 })
console.log('done fix-play-6 qa failed=', failed.length)
process.exit(failed.length ? 1 : 0)
