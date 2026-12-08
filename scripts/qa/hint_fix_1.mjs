/**
 * hint-fix-1: block tip (≥2s, 3s debounce, ding+spark), weak-side damage, 8-block expose.
 * GIFs: block tip + correct kill per method enemy.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47694/'
const OUT = 'docs/qa-hint-fix-1'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (row) => {
  log.push(row)
  console.log(JSON.stringify(row))
}

const ENEMIES = [
  { id: 's7shield', tip: '繞去後面打！', stage: 7, spawn: 's7shield' },
  { id: 's8cabinet', tip: '等佢開門先打！', stage: 8, spawn: 's8cabinet' },
  { id: 's10guard', tip: '繞去後面打！', stage: 10, spawn: 's10guard' },
  { id: 'lobster', tip: '繞去後面打！', stage: 3, spawn: 'lobster' },
  { id: 's7hop', tip: '跳起先打！', stage: 7, spawn: 's7hop' },
  { id: 'mirrorshade', tip: '打有倒影！', stage: 3, spawn: 'mirrorshade', fake: true },
]

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('pageerror', (e) => console.warn('pageerror', e.message))
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
})
await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })

async function boot(stageNo, mode = '1p') {
  await page.evaluate(
    ({ stageNo, mode }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('stageNo', stageNo)
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('play')
    },
    { stageNo, mode },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 20000,
  })
  for (let i = 0; i < 35; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(25)
  }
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
    s.physics.resume()
    s.time.paused = false
    s.started = true
    for (const h of [s.boy, s.girl]) {
      if (!h) continue
      h.hp = Math.max(h.hp, 8)
      h.setVisible(true)
    }
  })
}

async function clearEnemies() {
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    for (const e of [...(s.enemies?.getChildren?.() ?? [])]) {
      try {
        e.destroy?.(true)
      } catch {}
    }
  })
}

async function spawnOne(species, fake = false) {
  return page.evaluate(
    ({ species, fake }) => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const x = (s.boy?.x ?? 400) + 90
      for (const e of [...(s.enemies?.getChildren?.() ?? [])]) {
        try {
          e.destroy?.(true)
        } catch {}
      }
      let e = null
      if (fake && species === 'mirrorshade') {
        e = s.spawnS2('mirrorshade', x)
        // force a fake beside
        const { MirrorShade } = require
      }
      e = s.spawnS2(species, x)
      if (!e) return { err: 'spawn failed', species }
      e.setFlipX(true) // face left → front toward player on left
      e.setPosition(x, e.y)
      e.body?.reset(x, e.y)
      e.setVelocity(0, 0)
      e.setFsm?.('CHASE')
      if (species === 'mirrorshade' && fake) {
        // Replace with explicit fake
        try {
          e.destroy(true)
        } catch {}
        // dynamic import path for vite
      }
      s.cameras.main.centerOn(x - 40, 180)
      return {
        species: e.species,
        x: e.x,
        y: e.y,
        hp: e.hp,
        flipX: e.flipX,
        hasBlocks: typeof e.blocks === 'function',
      }
    },
    { species, fake },
  )
}

/** Spawn via scene APIs with optional fake mirror. */
async function spawnEnemy(spec) {
  return page.evaluate(async ({ species, fake }) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const x = Math.round((s.boy?.x ?? 420) + 100)
    for (const e of [...(s.enemies?.getChildren?.() ?? [])]) {
      try {
        e.destroy?.(true)
      } catch {}
    }
    let e
    if (species === 'mirrorshade' && fake) {
      const mod = await import('/src/game/enemies/Stage3Enemies.ts')
      e = new mod.MirrorShade(s, x, s.s2Hooks(), true)
      s.addS2Enemy(e)
    } else {
      e = s.spawnS2(species, x)
    }
    if (!e) return { err: 'no enemy' }
    e.setFlipX(true)
    e.setPosition(x, s.s2Hooks ? s.s2Hooks().floorY() : e.y)
    e.body?.reset(e.x, e.y)
    e.setVelocity(0, 0)
    if (e.setFsm) e.setFsm('CHASE')
    // Freeze AI briefly
    e.think = 99999
    s.boy.setPosition(x - 70, s.boy.y)
    s.boy.body?.reset(s.boy.x, s.boy.y)
    s.boy.facing = 1
    s.boy.setFlipX(false)
    s.cameras.main.centerOn(x - 20, 170)
    return {
      species: e.species,
      x: e.x,
      hp: e.hp,
      maxHp: e.maxHp,
      flipX: e.flipX,
      fake: !!e.fake,
      blocks: typeof e.blocks === 'function',
      airOnly: typeof e.airOnly === 'function',
    }
  }, spec)
}

async function hitFront() {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active && c.hp > 0)
    if (!e) return { err: 'no e' }
    const hp0 = e.hp
    s.boy.facing = 1
    s.boy.setFlipX(false)
    s.boy.setPosition(e.x - 48, e.y)
    s.boy.body?.reset(s.boy.x, s.boy.y)
    // Face-on hit: dir = hero.facing = 1; enemy flipX true → face -1 → blocks
    const blocked = s['damageEnemy'](e, 1, 1, s.boy)
    const tip = e.getData('blockHintText')
    return {
      blocked: blocked === false,
      hp0,
      hp1: e.hp,
      tip: tip?.text ?? null,
      tipAlpha: tip?.alpha ?? null,
      blockCount: e.getData('blockCount') ?? 0,
      exposed: s['methodExposed']?.(e) ?? false,
    }
  })
}

async function hitBack() {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active && c.hp > 0)
    if (!e) return { err: 'no e' }
    const hp0 = e.hp
    // Behind: stand to the right, face left, dir=-1
    s.boy.facing = -1
    s.boy.setFlipX(true)
    s.boy.setPosition(e.x + 48, e.y)
    s.boy.body?.reset(s.boy.x, s.boy.y)
    const ok = s['damageEnemy'](e, 2, -1, s.boy)
    return { ok, hp0, hp1: e.hp, dead: e.fsm === 'DEAD' || e.hp <= 0 }
  })
}

async function hitAirOnlyBypass() {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
    if (!e) return { err: 'no e' }
    // Force airborne so airOnly is false
    e.airborne = true
    const hp0 = e.hp
    const ok = s['damageEnemy'](e, 3, 1, s.boy)
    return { ok, hp0, hp1: e.hp }
  })
}

async function capturePair(id, tipExpect) {
  const dir = path.join(OUT, 'frames', id)
  fs.mkdirSync(dir, { recursive: true })
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f))

  // Block frames
  for (let i = 0; i < 18; i++) {
    if (i === 0 || i === 3 || i === 6) await hitFront()
    await page.locator('#game-root canvas').first().screenshot({
      path: path.join(dir, `b${String(i).padStart(2, '0')}.png`),
      timeout: 8000,
    })
    await page.waitForTimeout(90)
  }
  const tipCheck = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
    const tip = e?.getData?.('blockHintText')
    return tip?.text ?? null
  })

  // Kill frames (correct method)
  if (id === 's7hop') {
    await hitAirOnlyBypass()
  } else if (id === 'mirrorshade') {
    // Spawn real one and kill
    await page.evaluate(async () => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      for (const e of [...(s.enemies?.getChildren?.() ?? [])]) {
        try {
          e.destroy?.(true)
        } catch {}
      }
      const mod = await import('/src/game/enemies/Stage3Enemies.ts')
      const real = new mod.MirrorShade(s, s.boy.x + 80, s.s2Hooks(), false)
      s.addS2Enemy(real)
      real.setFlipX(true)
      real.setVelocity(0, 0)
      for (let i = 0; i < 8; i++) s['damageEnemy'](real, 2, -1, s.boy)
    })
  } else if (id === 's8cabinet') {
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
      if (!e) return
      e.phase = 'open'
      e.t = 0
      for (let i = 0; i < 10; i++) s['damageEnemy'](e, 2, 1, s.boy)
    })
  } else {
    // Back hits until dead
    for (let i = 0; i < 12; i++) {
      await hitBack()
      await page.waitForTimeout(40)
    }
  }

  for (let i = 0; i < 16; i++) {
    await page.locator('#game-root canvas').first().screenshot({
      path: path.join(dir, `k${String(i).padStart(2, '0')}.png`),
      timeout: 8000,
    })
    await page.waitForTimeout(70)
  }

  // Stitch block+kill into one gif via concat list
  const list = path.join(dir, 'list.txt')
  const lines = []
  for (const prefix of ['b', 'k']) {
    for (let i = 0; i < (prefix === 'b' ? 18 : 16); i++) {
      const name = `${prefix}${String(i).padStart(2, '0')}.png`
      if (fs.existsSync(path.join(dir, name))) lines.push(`file '${name}'`)
    }
  }
  fs.writeFileSync(list, lines.join('\n'))
  const gif = path.join(OUT, `${id}.gif`)
  execSync(
    `ffmpeg -y -f concat -safe 0 -i list.txt -vf "fps=10,scale=480:-1:flags=neighbor,split[s0][s1];[s0]palettegen=max_colors=48[p];[s1][p]paletteuse=dither=bayer" -loop 0 '${path.resolve(gif)}'`,
    { stdio: 'pipe', cwd: dir },
  )
  fs.copyFileSync(gif, path.join(ART, `hint-fix-1-${id}.gif`))
  push({ kind: 'gif', id, tipCheck, tipExpect, size: fs.statSync(gif).size, tipOk: tipCheck === tipExpect })
}

// ── Per-enemy functional checks ──
for (const spec of ENEMIES) {
  await boot(spec.stage, '1p')
  const spawned = await spawnEnemy({ species: spec.spawn, fake: !!spec.fake })
  push({ kind: 'spawn', id: spec.id, spawned })

  const front = await hitFront()
  push({ kind: 'front-block', id: spec.id, front, tipExpect: spec.tip })

  // Debounce: immediate second tip should not replace within 3s if same
  await page.waitForTimeout(200)
  const front2 = await hitFront()
  push({ kind: 'debounce', id: spec.id, tipStill: front2.tip, count: front2.blockCount })

  // Hold tip ≥2s
  await page.waitForTimeout(2100)
  const tipAfter2s = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
    const tip = e?.getData?.('blockHintText')
    // may be fading
    return { text: tip?.text ?? null, alpha: tip?.alpha ?? 0, alive: !!tip?.active }
  })
  push({ kind: 'tip-2s', id: spec.id, tipAfter2s })

  if (spec.id === 's7hop') {
    const air = await hitAirOnlyBypass()
    push({ kind: 'air-kill', id: spec.id, air })
  } else if (spec.id === 'mirrorshade') {
    push({ kind: 'fake-mirror', id: spec.id, note: 'tip on fake; kill covered in gif' })
  } else if (spec.id === 's8cabinet') {
    const open = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
      e.phase = 'open'
      const hp0 = e.hp
      const ok = s['damageEnemy'](e, 2, 1, s.boy)
      return { ok, hp0, hp1: e.hp }
    })
    push({ kind: 'cabinet-open', id: spec.id, open })
  } else {
    const back = await hitBack()
    push({ kind: 'back-hit', id: spec.id, back })
  }

  // 8-block expose (skip hop/mirror for this path)
  if (['s7shield', 's8cabinet', 's10guard', 'lobster'].includes(spec.id)) {
    await boot(spec.stage, '1p')
    await spawnEnemy({ species: spec.spawn, fake: false })
    let exposed = false
    for (let i = 0; i < 9; i++) {
      const r = await hitFront()
      if (r.exposed || (await page.evaluate(() => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
        return s['methodExposed']?.(e)
      }))) {
        exposed = true
        break
      }
      await page.waitForTimeout(20)
    }
    const afterExpose = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
      const hp0 = e.hp
      // Front hit should now land during expose
      const ok = s['damageEnemy'](e, 2, 1, s.boy)
      return { ok, hp0, hp1: e.hp, tip: e.getData('blockHintText')?.text ?? null }
    })
    push({ kind: 'expose-8', id: spec.id, exposed, afterExpose })
  }

  // 2P girl sword back-hit smoke
  if (spec.id === 's7shield') {
    await boot(7, '2p')
    await spawnEnemy({ species: 's7shield', fake: false })
    const girlHit = await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
      const g = s.girl
      if (!g || !e) return { err: 'no girl/e' }
      g.facing = -1
      g.setFlipX(true)
      g.setPosition(e.x + 48, e.y)
      g.body?.reset(g.x, g.y)
      const hp0 = e.hp
      const ok = s['damageEnemy'](e, 2, -1, g)
      return { ok, hp0, hp1: e.hp }
    })
    push({ kind: '2p-girl-back', girlHit })
  }
}

// ── GIFs ──
for (const spec of ENEMIES) {
  await boot(spec.stage, '1p')
  await spawnEnemy({ species: spec.spawn, fake: !!spec.fake })
  await capturePair(spec.id, spec.tip)
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter(
  (r) =>
    (r.kind === 'front-block' && r.front && r.id !== 'mirrorshade' && r.id !== 's7hop' && !r.front.blocked) ||
    (r.kind === 'front-block' && r.front?.tip && r.front.tip !== r.tipExpect) ||
    (r.kind === 'back-hit' && r.back && r.back.hp1 >= r.back.hp0) ||
    (r.kind === 'expose-8' && !r.exposed) ||
    (r.kind === 'gif' && r.tipOk === false),
)
push({ kind: 'summary', fails: fails.length, total: log.length })
await browser.close()
process.exit(fails.length ? 1 : 0)
