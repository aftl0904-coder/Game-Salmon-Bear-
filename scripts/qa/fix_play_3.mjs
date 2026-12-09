/**
 * fix-play-3: ShieldKeeper retune + gallery modal landscape + guide stage7.
 * Evidence → docs/qa-fix-play-3/ and /opt/cursor/artifacts/
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-fix-play-3'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (row) => {
  log.push(row)
  console.log(JSON.stringify(row))
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('pageerror', (e) => console.warn('pageerror', e.message))
await page.addInitScript(() => {
  localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
  localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
  localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  localStorage.setItem(
    'sake-kuma-gallery-v1',
    JSON.stringify({ unlocks: { all: true }, enemies: true, bosses: true, heroes: true }),
  )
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
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(20)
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
      h.alive = true
    }
  })
}

async function spawnShield() {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const x = Math.round((s.boy?.x ?? 420) + 100)
    for (const e of [...(s.enemies?.getChildren?.() ?? [])]) {
      try {
        e.destroy?.(true)
      } catch {}
    }
    const e = s.spawnS2('s7shield', x)
    if (!e) return { err: 'spawn failed' }
    e.setFlipX(true)
    e.setPosition(x, s.s2Hooks().floorY())
    e.body?.reset(e.x, e.y)
    e.setVelocity(0, 0)
    e.setFsm?.('CHASE')
    e.think = 99999
    e.turnDelayLeft = 0
    e.turnAnimLeft = 0
    e.wantFlipX = null
    s.boy.setPosition(x - 70, s.boy.y)
    s.boy.body?.reset(s.boy.x, s.boy.y)
    s.boy.facing = 1
    s.boy.setFlipX(false)
    s.cameras.main.centerOn(x - 20, 170)
    return {
      species: e.species,
      hp: e.hp,
      flipX: e.flipX,
      turnDelayConst: e.constructor?.name,
    }
  })
}

async function constants() {
  return page.evaluate(async () => {
    const mod = await import('/src/game/enemies/Stage7Enemies.ts')
    return {
      SHIELD_TURN_DELAY_MS: mod.SHIELD_TURN_DELAY_MS,
    }
  })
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
    const blocked = s.damageEnemy(e, 1, 1, { y: s.boy.y })
    const tip = e.getData('blockHintText')
    return {
      blocked: blocked === false,
      hp0,
      hp1: e.hp,
      tip: tip?.text ?? null,
    }
  })
}

async function hitBack(dmg = 2) {
  return page.evaluate(({ dmg }) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active && c.hp > 0)
    if (!e) return { err: 'no e' }
    const hp0 = e.hp
    s.boy.facing = -1
    s.boy.setFlipX(true)
    s.boy.setPosition(e.x + 48, e.y)
    s.boy.body?.reset(s.boy.x, s.boy.y)
    // Reset turn so AI doesn't flip mid-combo
    e.wantFlipX = null
    e.turnDelayLeft = 0
    e.turnAnimLeft = 0
    const ok = s.damageEnemy(e, dmg, -1, { y: s.boy.y })
    return {
      ok,
      hp0,
      hp1: e.hp,
      dead: e.fsm === 'DEAD' || e.hp <= 0,
      think: e.think,
      turnDelayLeft: e.turnDelayLeft,
      wantFlipX: e.wantFlipX,
    }
  }, { dmg })
}

// ── 1) Constants + functional shield kill (1P / 2P) ──
await boot(7, '1p')
const consts = await constants()
push({ kind: 'constants', consts, ok: consts.SHIELD_TURN_DELAY_MS === 2000 })

const spawned = await spawnShield()
push({ kind: 'spawn', spawned })

const front = await hitFront()
push({
  kind: 'front-block',
  front,
  tipOk: front.tip === '繞去後面打！',
  blockedOk: front.blocked === true && front.hp1 === front.hp0,
})

const back1 = await hitBack(1)
push({
  kind: 'back-stagger',
  back1,
  staggerOk: back1.ok && back1.hp1 === back1.hp0 - 1 && (back1.think ?? 0) >= 500,
  turnResetOk: back1.wantFlipX == null && (back1.turnDelayLeft ?? 0) === 0,
})

// Finish kill from behind (HP 6; already −1)
let killLog = []
for (let i = 0; i < 8; i++) {
  const r = await hitBack(2)
  killLog.push(r)
  if (r.dead) break
  await page.waitForTimeout(50)
}
push({
  kind: '1p-behind-kill',
  killLog,
  killed: killLog.some((r) => r.dead),
})

// 2P girl sword
await boot(7, '2p')
await spawnShield()
const girlKill = await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  const e = (s.enemies?.getChildren?.() ?? []).find((c) => c.active)
  const g = s.girl
  if (!g || !e) return { err: 'no girl/e' }
  let hits = 0
  for (let i = 0; i < 10; i++) {
    g.facing = -1
    g.setFlipX(true)
    g.setPosition(e.x + 48, e.y)
    g.body?.reset(g.x, g.y)
    e.wantFlipX = null
    e.turnDelayLeft = 0
    e.turnAnimLeft = 0
    const ok = s.damageEnemy(e, 2, -1, { y: g.y })
    if (ok) hits++
    if (e.fsm === 'DEAD' || e.hp <= 0) return { hits, dead: true, hp: e.hp }
  }
  return { hits, dead: false, hp: e.hp }
})
push({ kind: '2p-girl-kill', girlKill, ok: !!girlKill.dead })

// ── 2) Shield kill GIF (block tip → behind kill) ──
await boot(7, '1p')
await spawnShield()
const framesDir = path.join(OUT, 'frames', 's7shield')
fs.mkdirSync(framesDir, { recursive: true })
for (const f of fs.readdirSync(framesDir)) fs.unlinkSync(path.join(framesDir, f))

for (let i = 0; i < 14; i++) {
  if (i === 0 || i === 4 || i === 8) await hitFront()
  await page.locator('#game-root canvas').first().screenshot({
    path: path.join(framesDir, `b${String(i).padStart(2, '0')}.png`),
    timeout: 8000,
  })
  await page.waitForTimeout(80)
}

for (let i = 0; i < 18; i++) {
  if (i % 2 === 0) await hitBack(2)
  await page.locator('#game-root canvas').first().screenshot({
    path: path.join(framesDir, `k${String(i).padStart(2, '0')}.png`),
    timeout: 8000,
  })
  await page.waitForTimeout(70)
}

const list = path.join(framesDir, 'list.txt')
const lines = []
for (const prefix of ['b', 'k']) {
  const n = prefix === 'b' ? 14 : 18
  for (let i = 0; i < n; i++) {
    const name = `${prefix}${String(i).padStart(2, '0')}.png`
    if (fs.existsSync(path.join(framesDir, name))) lines.push(`file '${name}'`)
  }
}
fs.writeFileSync(list, lines.join('\n'))
const gif = path.join(OUT, 's7shield-behind-kill.gif')
execSync(
  `ffmpeg -y -f concat -safe 0 -i list.txt -vf "fps=10,scale=480:-1:flags=neighbor,split[s0][s1];[s0]palettegen=max_colors=48[p];[s1][p]paletteuse=dither=bayer" -loop 0 '${path.resolve(gif)}'`,
  { stdio: 'pipe', cwd: framesDir },
)
fs.copyFileSync(gif, path.join(ART, 'fix-play-3-s7shield-behind-kill.gif'))
push({ kind: 'gif', path: gif, size: fs.statSync(gif).size })

await browser.close()

// ── 3) Gallery modal mobile landscape ──
{
  const browser2 = await chromium.launch({
    args: ['--no-sandbox'],
  })
  const ctx = await browser2.newContext({
    ...devices['iPhone 13 landscape'],
  })
  const gp = await ctx.newPage()
  await gp.addInitScript(() => {
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
  })
  await gp.goto(new URL('/gallery/', BASE).href, { waitUntil: 'networkidle', timeout: 60000 })
  await gp.waitForTimeout(800)

  const cardCount = await gp.locator('button.card:not(.locked)').count()
  push({ kind: 'gallery-cards', cardCount })
  // Prefer a card with many anim chips (heroes often have several actions)
  const unlocked = gp.locator('button.card:not(.locked)')
  if ((await unlocked.count()) > 0) {
    await unlocked.first().click()
    await gp.waitForTimeout(600)
  }

  const modalOpen = await gp.evaluate(() => document.getElementById('modal')?.classList.contains('open'))
  if (!modalOpen && (await unlocked.count()) > 1) {
    await unlocked.nth(1).click()
    await gp.waitForTimeout(500)
  }

  const metrics = await gp.evaluate(() => {
    const modal = document.getElementById('modal')
    const panel = document.querySelector('.modal-panel')
    const nav = document.querySelector('.nav-row')
    const back = document.getElementById('close-modal')
    if (!panel || !nav) return { err: 'no panel', modalClass: modal?.className }
    const pr = panel.getBoundingClientRect()
    const nr = nav.getBoundingClientRect()
    const br = back?.getBoundingClientRect()
    return {
      vh: window.innerHeight,
      vw: window.innerWidth,
      panelTop: pr.top,
      panelBottom: pr.bottom,
      panelH: pr.height,
      navBottom: nr.bottom,
      navVisible: nr.bottom <= window.innerHeight + 1 && nr.top >= -1,
      backVisible: br ? br.bottom <= window.innerHeight + 1 && br.top >= 0 : false,
      modalOpen: modal?.classList.contains('open'),
    }
  })
  const shot = path.join(OUT, 'gallery-modal-landscape.png')
  await gp.screenshot({ path: shot, fullPage: false })
  fs.copyFileSync(shot, path.join(ART, 'fix-play-3-gallery-modal-landscape.png'))
  push({
    kind: 'gallery-modal',
    metrics,
    ok: metrics.modalOpen && metrics.navVisible && metrics.backVisible && metrics.panelBottom <= metrics.vh + 2,
  })
  await browser2.close()
}

// ── 4) Guide stage 7 screenshot ──
{
  const browser3 = await chromium.launch({
    args: ['--no-sandbox'],
  })
  const gp = await browser3.newPage({ viewport: { width: 960, height: 900 } })
  await gp.goto(new URL('/guide/#c2-stage2', BASE).href, { waitUntil: 'networkidle', timeout: 60000 })
  await gp.waitForTimeout(400)
  await gp.evaluate(() => {
    document.getElementById('c2-stage2')?.scrollIntoView({ block: 'start' })
  })
  await gp.waitForTimeout(200)
  const text = await gp.evaluate(() => document.getElementById('c2-stage2')?.parentElement?.innerText ?? '')
  const hasShield = text.includes('跳過佢頭頂') && text.includes('後面打')
  const hasBoss = text.includes('馴獸師') && text.includes('鏈網')
  const hasHazards = text.includes('輸送帶') && text.includes('射燈') && text.includes('救籠')
  const has2s = text.includes('2') && text.includes('秒')
  const shot = path.join(OUT, 'guide-c2-stage2.png')
  const el = gp.locator('section[aria-labelledby="c2-stage2"]')
  await el.screenshot({ path: shot })
  fs.copyFileSync(shot, path.join(ART, 'fix-play-3-guide-c2-stage2.png'))
  push({
    kind: 'guide',
    hasShield,
    hasBoss,
    hasHazards,
    has2s,
    ok: hasShield && hasBoss && hasHazards && has2s,
    len: text.length,
  })
  await browser3.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind === 'constants' && !r.ok) return true
  if (r.kind === 'front-block' && (!r.tipOk || !r.blockedOk)) return true
  if (r.kind === 'back-stagger' && (!r.staggerOk || !r.turnResetOk)) return true
  if (r.kind === '1p-behind-kill' && !r.killed) return true
  if (r.kind === '2p-girl-kill' && !r.ok) return true
  if (r.kind === 'gallery-modal' && !r.ok) return true
  if (r.kind === 'guide' && !r.ok) return true
  return false
})
push({ kind: 'summary', fails: fails.length, failKinds: fails.map((f) => f.kind) })
process.exit(fails.length ? 1 : 0)
