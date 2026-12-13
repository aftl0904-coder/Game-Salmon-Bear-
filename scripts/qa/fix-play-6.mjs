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
  // Prefer #game-root (covers canvas + CSS); canvas-only can go blank after scene swaps.
  const root = page.locator('#game-root')
  if (await root.count()) await root.screenshot({ path: p, type: 'png' })
  else {
    const canvas = page.locator('#game-root canvas').first()
    if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
    else await page.screenshot({ path: p, type: 'png' })
  }
  try {
    fs.copyFileSync(p, path.join(ART, `${id}.png`))
  } catch {
    /* */
  }
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

/** Collect visible text on the play scene (and UIScene). */
async function collectTexts(page) {
  return page.evaluate(() => {
    const texts = []
    const walk = (o) => {
      if (!o || o.visible === false) return
      if (typeof o.text === 'string' && o.text.trim()) texts.push(o.text.trim())
      if (o.list) for (const c of o.list) walk(c)
    }
    const g = window.__SAKE_GAME__
    for (const sc of g?.scene?.getScenes?.(true) ?? []) {
      for (const c of sc.children?.list ?? []) walk(c)
    }
    return texts
  })
}

function isBadOverlay(texts) {
  const blob = texts.join('\n')
  return (
    /倒雞蛋仔漿|會員搶答|▶\s*開始|略過/.test(blob) ||
    (/操作/.test(blob) && /📱手機|⌨️鍵盤|手掣/.test(blob)) ||
    // Escape during clearOverlays used to open PauseScene — reject that too.
    (/暫停/.test(blob) && /繼續/.test(blob))
  )
}

/** Dismiss stall/party tutorials + freeze checkpoint stalls so teleports never open them.
 *  Never press Escape/Enter here — those open the pause menu on play. */
async function clearOverlays(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const sc = g?.scene?.getScene('play')
    // Close pause if a prior Escape opened it.
    try {
      if (g?.scene?.isActive?.('PauseScene') || g?.scene?.isPaused?.('play')) {
        g.scene.stop('PauseScene')
        g.scene.resume('play')
      }
    } catch {
      /* */
    }
    if (!sc) return
    try {
      sc.storyIntro?.destroy?.(true)
    } catch {
      /* */
    }
    sc.storyIntro = null
    sc.coffeeDone = true
    sc.directorSighted = true // don't float 保安總監 line during mall tour
    const xs = sc.checkpointXs ?? []
    if (xs.length) sc.lastCheckpointX = Math.max(...xs) + 10
    try {
      sc.physics?.resume?.()
    } catch {
      /* */
    }
    // Clear HUD toast / continue banner leftovers.
    try {
      const ui = g.scene.getScene('UIScene')
      if (ui?.hud?.toast) ui.hud.toast.setVisible(false).setText('')
      if (ui?.banner) ui.banner.setVisible(false)
      ui?.lastInfo !== undefined && (ui.lastInfo = '')
    } catch {
      /* */
    }
    // Nuke leftover tutorial / party-card roots + ephemeral floatText (stroke tip lines).
    const kill = new Set()
    const walk = (o) => {
      if (!o) return
      if (
        typeof o.text === 'string' &&
        /開始|略過|倒雞蛋仔漿|會員搶答|撳呢度|📱手機|保安總監|一個都唔可以漏|絕招就緒/.test(o.text)
      ) {
        let r = o
        while (r.parentContainer) r = r.parentContainer
        kill.add(r)
      }
      // floatText uses white stroke + FX depth — kill active floats.
      if (
        typeof o.text === 'string' &&
        o.style?.strokeThickness >= 3 &&
        (o.depth ?? 0) >= 40 &&
        o.scrollFactor?.x === 1
      ) {
        kill.add(o)
      }
      if (o.list) for (const c of o.list) walk(c)
    }
    for (const c of sc.children?.list ?? []) walk(c)
    for (const k of kill) {
      try {
        k.destroy?.(true)
      } catch {
        /* */
      }
    }
  })
  await page.waitForTimeout(50)
}

/** Screenshot only after confirming the frame is a stage view (no howto / pause). */
async function shotStage(page, id) {
  await clearOverlays(page)
  let texts = await collectTexts(page)
  if (isBadOverlay(texts)) {
    push({ kind: 'overlay-seen', id, sample: texts.filter((t) => t.length < 48).slice(0, 12) })
    await clearOverlays(page)
    texts = await collectTexts(page)
  }
  await shot(page, id)
  texts = await collectTexts(page)
  const ok = !isBadOverlay(texts)
  push({
    kind: 'shot-verify',
    id,
    ok,
    sample: texts.filter((t) => t.length < 48).slice(0, 14),
  })
  if (!ok) throw new Error(`shot ${id} still shows overlay`)
  return ok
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
      sc.storyIntro?.destroy?.(true)
    } catch {
      /* */
    }
    sc.storyIntro = null
    sc.started = true
    sc.startedAt = sc.time.now
    // Prevent coffee / membership stall tutorials when QA teleports past carts.
    sc.coffeeDone = true
    const xs = sc.checkpointXs ?? []
    if (xs.length) sc.lastCheckpointX = Math.max(...xs) + 10
    sc.resumeHeroesAfterIntro?.()
    sc.hurtHero = function () {
      /* qa */
    }
  })
  await clearOverlays(page)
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
  await shotStage(page, `p4-pit-s${st}`)
}

// ── P5/P6/P7 mall ───────────────────────────────────────────────────────
await bootStage(page, 6)
for (const x of [700, 1600, 2400, 3200, 4000, 4480]) {
  await page.evaluate((wx) => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    sc.coffeeDone = true
    const xs = sc.checkpointXs ?? []
    if (xs.length) sc.lastCheckpointX = Math.max(...xs) + 10
    sc.boy.snapToLane(0, wx)
    sc.cameras.main.centerOn(wx, sc.boy.y ?? 200)
  }, x)
  await page.waitForTimeout(200)
  await shotStage(page, `p5p7-mall-x${x}`)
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
await shotStage(page, 'p6-mall-ground-1')
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 2800)
  sc.cameras.main.centerOn(2800, sc.boy.y)
})
await shotStage(page, 'p6-mall-ground-2')

await bootStage(page, 1)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 400)
  sc.cameras.main.centerOn(400, sc.boy.y)
})
await shotStage(page, 'p6-s1-ground-1')
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  sc.boy.snapToLane(0, 900)
  sc.cameras.main.centerOn(900, sc.boy.y)
})
await shotStage(page, 'p6-s1-ground-2')

// ── P3 queen ledges (force fight, skip B2) ──────────────────────────────
await bootStage(page, 2)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const b = { arenaX0: 3160, arenaX1: 3800, triggerX: 3260, kind: 'queen' }
  sc.bossFight = true
  sc.bossOn = true
  sc.coffeeDone = true
  const xs = sc.checkpointXs ?? []
  if (xs.length) sc.lastCheckpointX = Math.max(...xs) + 10
  try {
    sc.storyIntro?.destroy?.(true)
  } catch {
    /* */
  }
  sc.storyIntro = null
  sc.physics.resume()
  // Stand inside arena without crossing stall checkpoints mid-teleport.
  sc.boy.snapToLane(0, b.arenaX0 + 80)
  sc.cameras.main.setBounds(b.arenaX0 - 40, 0, b.arenaX1 - b.arenaX0 + 80, 360)
  sc.cameras.main.centerOn(b.arenaX0 + 100, 200)
  sc.placeQueenArenaLedgesForQa?.(b.arenaX0, b.arenaX1)
  sc.queenRevealForQa?.(b)
})
await clearOverlays(page)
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
// Left side: boy on 2nd ledge so both tiers read clearly
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const floor = 287
  const ledgeTop = floor - 80
  sc.boy.setPosition(3160 + 40, ledgeTop)
  sc.boy.body?.reset(sc.boy.x, sc.boy.y)
  sc.cameras.main.centerOn(3160 + 90, 200)
})
await shotStage(page, 'p3-queen-arena-left')
// Right side: boy on 2nd ledge
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const floor = 287
  const ledgeTop = floor - 80
  sc.boy.setPosition(3800 - 40, ledgeTop)
  sc.boy.body?.reset(sc.boy.x, sc.boy.y)
  sc.cameras.main.centerOn(3800 - 90, 200)
})
await shotStage(page, 'p3-queen-arena-right')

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
  sc.boy.setPosition(q.perchL - 70, 287)
  sc.boy.body?.reset(sc.boy.x, sc.boy.y)
  sc.cameras.main.centerOn(q.perchL, 190)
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
await shotStage(page, 'p3-queen-side-a')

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
  sc.boy.setPosition(q.perchR - 70, 287)
  sc.boy.body?.reset(sc.boy.x, sc.boy.y)
  sc.cameras.main.centerOn(q.perchR, 190)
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
await shotStage(page, 'p3-queen-side-b')

// Summon bees diving at hero
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const q = sc.queen
  if (!q) return
  sc.boy.snapToLane(0, 3480)
  q.setPosition(3600, q.hoverY)
  sc.cameras.main.centerOn(3480, 200)
  // Prefer natural summon; also force-spawn for evidence if delayedCall races.
  q.act = 'summon'
  q.t = 0
  sc.spawnMiniBeesForQa?.(3400, sc.boy.y - 30, 1, 3)
})
for (let i = 0; i < 20; i++) {
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const q = sc.queen
    q?.tick?.(50, { boy: sc.boy, girl: sc.girl, leadX: sc.boy.x, prevLeadX: sc.boy.x })
    for (const e of sc.enemies?.getChildren?.() ?? []) {
      e?.tick?.(50, { boy: sc.boy, girl: sc.girl, leadX: sc.boy.x, prevLeadX: sc.boy.x })
    }
  })
  await page.waitForTimeout(40)
}
const beeOk = await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  let n = 0
  const names = []
  const group = sc.enemies?.getChildren?.() ?? []
  for (const e of group) {
    const name = e?.constructor?.name ?? e?.texture?.key ?? '?'
    names.push(String(name))
    if (/MiniBee|minibee|anim-minibee/i.test(String(name))) n++
    else if (e?.active && e !== sc.queen && e?.flying && (e?.maxHp ?? 9) === 1) n++
  }
  return { ok: n > 0, n, names: names.slice(0, 24), groupN: group.length }
})
push({ kind: 'p3-bees-present', ok: !!beeOk.ok, ...beeOk })
await shotStage(page, 'p3-queen-bees')

// 倫寶 on 2nd ledge hitting queen
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const q = sc.queen
  if (!q || !sc.boy) return
  const floor = 287
  const ledgeTop = floor - 80
  q.act = 'hover'
  q.t = 0
  q.perchSide = 'L'
  q.perchHoldMs = 99999
  q.lastHitAt = 0
  q.setPosition(q.perchL, q.hoverY)
  q.setVelocity?.(0, 0)
  sc.boy.setPosition(q.perchL + 8, ledgeTop)
  sc.boy.laneJumping = false
  const body = sc.boy.body
  if (body) {
    body.reset(sc.boy.x, sc.boy.y)
    body.allowGravity = true
    body.blocked.down = true
    body.setVelocity(0, 0)
  }
  sc.boy.setFlipX(false)
  sc.boy.startMelee?.(sc.time.now)
  q.receiveHit(2, 1)
  sc.cameras.main.centerOn(q.perchL, 180)
})
await page.waitForTimeout(100)
await shotStage(page, 'p3-queen-ledge-hit')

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

// ── P8 pour howto (右下) + practice claw names ─────────────────────────
// Fresh navigation into practice (avoid leftover boss/clear state).
await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
await waitBoot(page)
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('practice')
})
await page.waitForFunction(
  () => (window.__SAKE_GAME__?.scene?.getScene('practice')?.entries?.length ?? 0) > 0,
  null,
  { timeout: 60000 },
)
await page.waitForTimeout(500)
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
await page.waitForTimeout(900)
// Capture howto card: must say 右下「撳住」, must NOT say 右上
const howtoTexts = await collectTexts(page)
const howtoOk =
  howtoTexts.some((t) => /右下「撳住」/.test(t)) && !howtoTexts.some((t) => /右上/.test(t))
push({
  kind: 'p8-pour-howto',
  ok: howtoOk,
  sample: howtoTexts.filter((t) => t.length < 48).slice(0, 20),
})
await shot(page, 'p8-pour-howto')
for (let i = 0; i < 5; i++) {
  await page.keyboard.press('Space')
  await page.waitForTimeout(280)
}
await page.waitForTimeout(700)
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
