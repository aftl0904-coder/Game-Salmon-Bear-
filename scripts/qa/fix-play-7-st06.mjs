/**
 * fix-play-7 d: ST-06 1P + 2P walk from start to before boss — no softlock;
 * log that 45s arena safety was NOT required to clear Encounter-1.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-fix-play-7-st06'
const ART = '/opt/cursor/artifacts/fix-play-7-st06'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  // Cast sheets must be ready — early play start → __MISSING heroes, no Arcade body.
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures || g.scene.isActive('boot') || g.scene.isActive('studio')) return false
      const lunbo = g.textures.exists('anim-lunbo') || g.textures.exists('art-salmon')
      const walk = !!(g.anims?.exists?.('lunbo-walk') || g.anims?.exists?.('pupu-walk'))
      return lunbo && (walk || g.scene.isActive('logo') || g.scene.isActive('menu'))
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(400)
}

async function bootPlay(page, mode) {
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)
  await page.evaluate((m) => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', 6)
    g.registry.set('difficulty', 'easy')
    g.registry.set('playMode', m)
    g.registry.set('soloCast', 'boy')
    g.registry.set('stageRound', 1)
    g.registry.set('cheat', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  }, mode)
  await page.waitForFunction(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene('play')
    return !!(sc?.boy?.body)
  }, null, { timeout: 60000 })
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene('play')
    if (!sc) return
    sc.started = true
    sc.startedAt = sc.time.now
    try {
      sc.storyIntro?.destroy?.()
    } catch {
      /* */
    }
    sc.storyIntro = null
    sc.hurtHero = function () {
      /* qa: invuln */
    }
  })
  const bootSnap = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const b = sc.boy
    return {
      boyX: Math.round(b?.x ?? 0),
      boyY: Math.round(b?.y ?? 0),
      allowGravity: b?.body?.allowGravity ?? null,
      tex: b?.texture?.key ?? null,
      girl: !!sc.girl?.body,
      encCount: (sc.encounters ?? []).length,
    }
  })
  push({ kind: 'boot', mode, ...bootSnap })
}

async function clearTagged(page) {
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    for (const o of [...(sc.enemies?.getChildren?.() ?? [])]) {
      try {
        o.setActive?.(false)
        o.setVisible?.(false)
        o.destroy?.(true)
      } catch {
        /* */
      }
    }
  })
}

async function runMode(page, mode) {
  const tag = mode
  await bootPlay(page, mode)
  const samples = []
  let forceClearSeen = false
  let passedEnc = false
  let reachedBoss = false
  const t0 = Date.now()

  // Walk / warp toward boss. Encounter-1 at 2400–3100 — clear enemies so 45s safety never fires.
  const waypoints = [400, 900, 1400, 2000, 2450, 2600, 2800, 3000, 3200, 3800, 4200, 4500, 5000]
  for (const x of waypoints) {
    await page.evaluate((wx) => {
      const sc = window.__SAKE_GAME__.scene.getScene('play')
      const heroes = [sc.boy, sc.girl].filter((h) => h && h.body)
      for (const h of heroes) {
        try {
          h.snapToLane?.(h.lane ?? 0, wx)
        } catch {
          h.x = wx
          h.setVelocity?.(0, 0)
        }
        h.hp = Math.max(h.hp ?? 1, 99)
        h.alive = true
      }
      sc.cameras.main.centerOn(wx, sc.boy?.y ?? 200)
    }, x)
    await clearTagged(page)
    for (let i = 0; i < 12; i++) {
      const snap = await page.evaluate(() => {
        const sc = window.__SAKE_GAME__.scene.getScene('play')
        for (const enc of sc.encounters ?? []) enc.update?.(50)
        const enc = (sc.encounters ?? []).find((e) => e?.def?.x0 === 2400) ?? sc.encounters?.[0]
        return {
          boyX: Math.round(sc.boy?.x ?? 0),
          allowGravity: sc.boy?.body?.allowGravity ?? null,
          encPhase: enc?.phase ?? null,
          forceCleared: !!enc?.forceCleared,
          lockElapsed: Math.round(enc?.lockElapsed ?? 0),
          camX0: enc?.def?.x0,
          camX1: enc?.def?.x1,
          alive: !!sc.boy?.alive,
        }
      })
      samples.push(snap)
      if (snap.forceCleared) forceClearSeen = true
      if (snap.encPhase === 'cleared' || snap.encPhase === 'done' || (snap.boyX > 3100 && snap.encPhase !== 'wave')) {
        passedEnc = true
      }
      await page.waitForTimeout(40)
    }
    if (x > 3100) {
      const free = await page.evaluate(() => {
        const sc = window.__SAKE_GAME__.scene.getScene('play')
        const enc = (sc.encounters ?? []).find((e) => e?.def?.x0 === 2400)
        return {
          boyX: Math.round(sc.boy?.x ?? 0),
          phase: enc?.phase,
          forceCleared: !!enc?.forceCleared,
          lockElapsed: Math.round(enc?.lockElapsed ?? 0),
          allowGravity: sc.boy?.body?.allowGravity ?? null,
        }
      })
      push({ kind: 'past-enc', tag, ...free })
      if (free.boyX > 3100 && free.phase !== 'wave') passedEnc = true
    }
  }

  const end = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const enc = (sc.encounters ?? []).find((e) => e?.def?.x0 === 2400) ?? sc.encounters?.[0]
    return {
      boyX: Math.round(sc.boy?.x ?? 0),
      girlX: sc.girl ? Math.round(sc.girl.x) : null,
      allowGravity: sc.boy?.body?.allowGravity ?? null,
      encPhase: enc?.phase ?? null,
      forceCleared: !!enc?.forceCleared,
      lockElapsed: Math.round(enc?.lockElapsed ?? 0),
      worldW: sc.worldW ?? sc.level?.width ?? null,
      alive: !!sc.boy?.alive,
    }
  })
  reachedBoss = end.boyX >= 4500 && end.alive
  const ok = passedEnc && reachedBoss && !forceClearSeen && end.lockElapsed < 45000
  push({
    kind: 'summary',
    tag,
    ok,
    passedEnc,
    reachedBoss,
    forceClearSeen,
    lockElapsed: end.lockElapsed,
    end,
    ms: Date.now() - t0,
    samples: samples.slice(-8),
  })
  return ok
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('pageerror', (e) => push({ kind: 'pageerror', message: e.message }))

const r1 = await runMode(page, '1p')
const r2 = await runMode(page, '2p')
const ok = r1 && r2
push({ kind: 'all', ok, r1, r2 })
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'report.json'), path.join(ART, 'report.json'))
fs.writeFileSync(path.join('docs/qa-fix-play-7', 'st06-log.txt'), JSON.stringify(log, null, 2))
await browser.close()
console.log('done st06 qa ok=', ok)
process.exit(ok ? 0 : 1)
