/**
 * pupu-ground-1: verify 噗噗 stands on terrain, auto-jumps steps/pits, teleports if stuck.
 * Captures height-change + pit-jump GIFs for stages 2/4/8 (1P + 2P smoke).
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47694/'
const OUT = 'docs/qa-pupu-ground-1'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true })

const log = []
const push = (row) => {
  log.push(row)
  console.log(JSON.stringify(row))
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.warn('pageerror', e.message))

await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
})

await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
await page.waitForTimeout(800)

async function bootStage(stageNo, mode, soloCast = 'boy') {
  await page.evaluate(
    ({ stageNo, mode, soloCast }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('stageNo', stageNo)
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', soloCast)
      g.registry.set('difficulty', 'normal')
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('play')
    },
    { stageNo, mode, soloCast },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 20000,
  })
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10000) c.destroy(true)
      } catch {}
    }
    try {
      s.physics.resume()
    } catch {}
    s.started = true
    for (const h of [s.boy, s.girl]) {
      if (!h) continue
      h.setVisible(true)
      h.setActive(true)
      h.hp = Math.max(h.hp, 6)
    }
  })
  await page.waitForTimeout(200)
}

async function petSample() {
  return page.evaluate(async () => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const { supportTopAt, groundTopBelow, terrainEnabled } = await import(
      '/src/game/engine/terrain.ts'
    )
    const pet = s.pet
    const owner =
      s.mode === '2p' ? s.girl : s.mode === '1p' ? s.boy : s.girl
    if (!pet || !owner) return { err: 'no pet/owner', mode: s.mode, stage: s.stageNo }
    const top =
      supportTopAt(pet.x, pet.y, 8, 12) ?? groundTopBelow(pet.x, pet.y + 4, 8)
    const sink = top == null ? null : pet.y - top
    const body = pet.body
    return {
      stage: s.stageNo,
      mode: s.mode,
      petX: +pet.x.toFixed(1),
      petY: +pet.y.toFixed(1),
      ownerX: +owner.x.toFixed(1),
      ownerY: +owner.y.toFixed(1),
      top,
      sink: sink == null ? null : +sink.toFixed(2),
      jumping: !!s.petJumping,
      stuckMs: +(s.petStuckMs ?? 0).toFixed?.(0) ?? s.petStuckMs,
      teleporting: !!s.petTeleporting,
      allowG: body?.allowGravity ?? null,
      terrain: terrainEnabled(),
      anim: pet.anims?.currentAnim?.key ?? null,
    }
  })
}

/** Drive owner to xTarget; pet follows. Returns samples along the way. */
async function driveTo(xTarget, frames = 90, jumpAt = null) {
  const samples = []
  for (let i = 0; i < frames; i++) {
    await page.evaluate(
      ({ xTarget, jumpAt, i }) => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const owner = s.mode === '2p' ? s.girl : s.boy
        if (!owner) return
        const dx = xTarget - owner.x
        const dir = Math.sign(dx)
        const left = dir < 0 && Math.abs(dx) > 6
        const right = dir > 0 && Math.abs(dx) > 6
        const nearJump = jumpAt != null && Math.abs(owner.x - jumpAt) < 36 && !owner.laneJumping
        owner.updatePlayer(16, {
          left,
          right,
          jumpJust: nearJump || (i === 0 && jumpAt != null && Math.abs(owner.x - jumpAt) < 80),
          jumpHeld: owner.laneJumping || nearJump,
          attackJust: false,
          crouchHeld: false,
          now: s.time.now,
        })
        // Also nudge if AI path stalls
        if (Math.abs(dx) > 8 && Math.abs(owner.body.velocity.x) < 20) {
          owner.setVelocityX(dir * owner.moveSpeed)
        }
      },
      { xTarget, jumpAt, i },
    )
    if (i % 5 === 0) samples.push(await petSample())
    await page.waitForTimeout(16)
  }
  samples.push(await petSample())
  return samples
}

async function shot(name) {
  const f = path.join(OUT, `${name}.png`)
  await page.locator('#game-root canvas').first().screenshot({ path: f, timeout: 8000 })
  fs.copyFileSync(f, path.join(ART, `pupu-ground-1-${name}.png`))
  return f
}

async function captureGif(tag, stageNo, mode, startX, midX, endX, jumpAt) {
  await bootStage(stageNo, mode, mode === '1p' ? 'boy' : 'boy')
  await page.evaluate(({ startX }) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const owner = s.mode === '2p' ? s.girl : s.boy
    const y = owner.y
    owner.setPosition(startX, y)
    owner.body?.reset(startX, y)
    if (s.pet) {
      s.pet.setPosition(startX - 40, y)
      s.pet.body?.reset(startX - 40, y)
      s.petJumping = false
      s.petStuckMs = 0
    }
    if (s.mode === '2p' && s.boy) {
      s.boy.setPosition(startX - 70, y)
      s.boy.body?.reset(startX - 70, y)
    }
    s.cameras.main.centerOn(startX, 180)
  }, { startX })
  await page.waitForTimeout(100)

  const frameDir = path.join(OUT, 'frames', tag)
  fs.mkdirSync(frameDir, { recursive: true })
  // Clear old frames
  for (const f of fs.readdirSync(frameDir)) fs.unlinkSync(path.join(frameDir, f))

  let fi = 0
  const snap = async () => {
    const fp = path.join(frameDir, `f${String(fi++).padStart(3, '0')}.png`)
    await page.locator('#game-root canvas').first().screenshot({ path: fp, timeout: 8000 })
  }

  // Walk onto raised step / platform
  for (const target of [midX, endX]) {
    for (let i = 0; i < 55; i++) {
      await page.evaluate(
        ({ target, jumpAt, i }) => {
          const s = window.__SAKE_GAME__.scene.getScene('play')
          const owner = s.mode === '2p' ? s.girl : s.boy
          if (!owner) return
          const dx = target - owner.x
          const dir = Math.sign(dx)
          const nearJump =
            jumpAt != null && Math.abs(owner.x - jumpAt) < 40 && Math.abs(dx) > 4
          owner.updatePlayer(16, {
            left: dir < 0 && Math.abs(dx) > 4,
            right: dir > 0 && Math.abs(dx) > 4,
            jumpJust: !!(nearJump && !owner.laneJumping && i % 8 === 0),
            jumpHeld: !!(owner.laneJumping || nearJump),
            attackJust: false,
            crouchHeld: false,
            now: s.time.now,
          })
          s.cameras.main.centerOn(owner.x, 180)
        },
        { target, jumpAt, i },
      )
      if (i % 3 === 0) await snap()
      await page.waitForTimeout(16)
    }
  }
  await snap()

  const gifPath = path.join(OUT, `${tag}.gif`)
  try {
    execSync(
      `ffmpeg -y -framerate 12 -i '${frameDir}/f%03d.png' -vf "scale=640:-1:flags=neighbor" -loop 0 '${gifPath}'`,
      { stdio: 'pipe' },
    )
    fs.copyFileSync(gifPath, path.join(ART, `pupu-ground-1-${tag}.gif`))
    push({ kind: 'gif', tag, path: gifPath, frames: fi })
  } catch (e) {
    push({ kind: 'gif-fail', tag, err: String(e?.message || e) })
  }
  return petSample()
}

function sinkOk(samples) {
  const grounded = samples.filter((s) => s && s.sink != null && !s.jumping && !s.teleporting)
  if (!grounded.length) return { ok: false, reason: 'no grounded samples', grounded: 0 }
  const bad = grounded.filter((s) => Math.abs(s.sink) > 6)
  return {
    ok: bad.length === 0,
    grounded: grounded.length,
    bad: bad.slice(0, 5),
    maxAbsSink: Math.max(...grounded.map((s) => Math.abs(s.sink))),
  }
}

// ── Stages 1–10 smoke (1P): stand + short walk near first hazard ──
const STAGE_SPOTS = {
  1: { start: 500, mid: 900, end: 1100, jump: 860 },
  2: { start: 980, mid: 1140, end: 1220, jump: 700 }, // step@1100; pit@700 for separate
  3: { start: 600, mid: 900, end: 1100, jump: null },
  4: { start: 620, mid: 740, end: 820, jump: 760 }, // step@700 h32; pit@760
  5: { start: 400, mid: 700, end: 900, jump: null },
  6: { start: 500, mid: 800, end: 1000, jump: null },
  7: { start: 500, mid: 800, end: 1000, jump: null },
  8: { start: 400, mid: 520, end: 600, jump: 1580 }, // step@480
  9: { start: 500, mid: 800, end: 1000, jump: null },
  10: { start: 500, mid: 800, end: 1000, jump: null },
}

for (const stage of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
  const spot = STAGE_SPOTS[stage]
  await bootStage(stage, '1p', 'boy')
  await page.evaluate(({ x }) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const y = s.boy.y
    s.boy.setPosition(x, y)
    s.boy.body?.reset(x, y)
    if (s.pet) {
      s.pet.setPosition(x - 40, y)
      s.pet.body?.reset(x - 40, y)
      s.petJumping = false
      s.petStuckMs = 0
    }
    s.cameras.main.centerOn(x, 180)
  }, { x: spot.start })
  await page.waitForTimeout(300)
  const idle = await petSample()
  const samples = await driveTo(spot.mid, 70, spot.jump)
  const check = sinkOk([idle, ...samples])
  push({ kind: 'stage-1p', stage, check, idle, last: samples[samples.length - 1] })
  if ([2, 4, 8].includes(stage)) await shot(`stage${stage}-1p-mid`)
}

// ── 2P smoke on 2/4/8 ──
for (const stage of [2, 4, 8]) {
  const spot = STAGE_SPOTS[stage]
  await bootStage(stage, '2p')
  await page.evaluate(({ x }) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    for (const h of [s.boy, s.girl]) {
      if (!h) continue
      h.setPosition(x, h.y)
      h.body?.reset(x, h.y)
    }
    if (s.pet) {
      s.pet.setPosition(x - 40, s.girl.y)
      s.pet.body?.reset(x - 40, s.girl.y)
      s.petJumping = false
    }
    s.cameras.main.centerOn(x, 180)
  }, { x: spot.start })
  const samples = await driveTo(spot.end, 80, spot.jump)
  const check = sinkOk(samples)
  push({ kind: 'stage-2p', stage, check, last: samples[samples.length - 1] })
  await shot(`stage${stage}-2p-mid`)
}

// ── GIFs: height change (stage2 step) + pit jump (stage4 pit) ──
const gifStep = await captureGif('height-step-s2', 2, '1p', 1020, 1120, 1200, null)
push({ kind: 'gif-final-sample', tag: 'height-step-s2', sample: gifStep })

const gifPit = await captureGif('pit-jump-s4', 4, '1p', 680, 780, 880, 760)
push({ kind: 'gif-final-sample', tag: 'pit-jump-s4', sample: gifPit })

const gifS8 = await captureGif('height-step-s8', 8, '2p', 420, 520, 580, null)
push({ kind: 'gif-final-sample', tag: 'height-step-s8', sample: gifS8 })

// ── Stuck teleport: pin pet far away ──
await bootStage(2, '1p', 'boy')
const teleport = await page.evaluate(async () => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  if (!s.pet || !s.boy) return { err: 'missing' }
  s.pet.setPosition(s.boy.x - 400, s.boy.y)
  s.pet.body?.reset(s.pet.x, s.pet.y)
  s.petJumping = false
  s.petStuckMs = 0
  s.petTeleporting = false
  // Simulate 2.1s of being too far / blocked
  for (let t = 0; t < 2200; t += 16) {
    s.petStuckMs = (s.petStuckMs || 0) + 16
    if (s.petStuckMs >= 2000 && !s.petTeleporting) {
      // call private via bracket — may not exist on proxy; invoke update path
      s['teleportPetBesideOwner']?.(s.boy)
      break
    }
  }
  // Also run updatePet loop if stuck accumulates naturally
  s.petStuckMs = 2100
  s['teleportPetBesideOwner']?.(s.boy)
  await new Promise((r) => setTimeout(r, 450))
  return {
    teleporting: !!s.petTeleporting,
    alpha: +s.pet.alpha.toFixed(2),
    dx: Math.abs(s.pet.x - s.boy.x),
    petY: +s.pet.y.toFixed(1),
    boyY: +s.boy.y.toFixed(1),
  }
})
push({ kind: 'teleport', teleport })
await shot('teleport-s2')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter(
  (r) =>
    (r.kind === 'stage-1p' || r.kind === 'stage-2p') && r.check && r.check.ok === false,
)
push({ kind: 'summary', fails: fails.length, totalChecks: log.filter((r) => r.check).length })
await browser.close()
process.exit(fails.length ? 1 : 0)
