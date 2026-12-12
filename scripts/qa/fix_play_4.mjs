/**
 * fix-play-4 evidence: tutorial taps, friend follow, pupu feet (mobile + desktop).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47651/'
const OUT = 'docs/qa-fix-play-4'
const ART = '/opt/cursor/artifacts/fix-play-4'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function bootPlay(page, stage = 1) {
  await page.evaluate((st) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('startStage', st)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play', { stage: st })
  }, stage)
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 90000,
  })
  await page.waitForTimeout(800)
  // Skip cutscenes / start
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.started = true
    play.storyIntro?.destroy?.()
    play.storyIntro = null
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── 1) Mobile: party tutorial Start works ─────────────────────────────────
{
  const ctx = await browser.newContext({
    ...devices['iPhone 13 landscape'],
    viewport: { width: 844, height: 390 },
  })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.removeItem('sake-kuma-mg-seen-v2')
  })
  const page = await ctx.newPage()
  page.on('console', (m) => {
    const t = m.text()
    if (/fix-play-4|tutorial|party/i.test(t)) push({ kind: 'console', text: t })
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await bootPlay(page, 1)

  // Force coffee stall
  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.coffeeDone = false
    play.physics.pause()
    void play.runCoffeeStall()
  })
  await page.waitForTimeout(900)
  await shot(page, '01-mobile-party-tutorial')

  const box = await page.locator('canvas').boundingBox()
  const tap = async (gx, gy) => {
    await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
  }
  // ▶ 開始 ~ (240, 312)
  await tap(240, 312)
  await page.waitForTimeout(700)
  const afterParty = await page.evaluate(() => {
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
      hasHowto: texts.some((t) => /圖解|舉旗/.test(t)),
      hasPartyStart: texts.some((t) => t.includes('▶ 開始') || t.includes('開始')),
      sample: texts.filter((t) => /開始|略過|圖解|舉旗|操作/.test(t)).slice(0, 10),
      uiVisible: play.scene.isVisible('UIScene'),
    }
  })
  push({ kind: 'after-party-tap', ...afterParty })
  await shot(page, '02-mobile-after-party-start')

  // Flag howto ▶開始
  if (afterParty.hasHowto || afterParty.hasPartyStart) {
    await tap(320, 304)
    await page.waitForTimeout(600)
  }
  await shot(page, '03-mobile-flag-play-or-howto')

  // Desktop keyboard path smoke via evaluate keys already tested below
  await ctx.close()
}

// ── 2) Desktop keyboard Enter/Space on tutorial ───────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.removeItem('sake-kuma-mg-seen-v2')
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await bootPlay(page, 1)
  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.coffeeDone = false
    play.physics.pause()
    void play.runCoffeeStall()
  })
  await page.waitForTimeout(700)
  await page.keyboard.press('Space') // start party
  await page.waitForTimeout(500)
  await page.keyboard.press('Space') // start flag howto if present
  await page.waitForTimeout(500)
  const desk = await page.evaluate(() => {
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
      partyGone: !texts.some((t) => /操作（/.test(t)),
      sample: texts.filter((t) => /舉旗|圖解|開始|段/.test(t)).slice(0, 8),
    }
  })
  push({ kind: 'desktop-keys', ...desk })
  await shot(page, '04-desktop-after-space')
  await page.close()
}

// ── 3) Friend follow + facing ─────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await bootPlay(page, 1)
  const follow = await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.coffeeDone = true
    play.storyIntro = null
    play.physics.resume()
    // Spawn two fake follow pals near boy
    const mk = (id, x) => {
      const key = `friend-${id}`
      if (!play.textures.exists(key)) return null
      const spr = play.add.sprite(x, play.boy.y, key, 1).setOrigin(0.5, 1)
      play.followPals.push({ spr, id, stuckMs: 0, teleporting: false })
      return spr
    }
    mk('huihui', play.boy.x - 80)
    mk('shiba', play.boy.x - 120)
    play.boy.x += 160
    play.boy.setFlipX(false)
    play.boy.facing = 1
    return { n: play.followPals.length, boyX: play.boy.x }
  })
  push({ kind: 'follow-spawn', ...follow })
  await page.waitForTimeout(800)
  await shot(page, '05-friends-follow-right')
  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.boy.x -= 200
    play.boy.facing = -1
  })
  await page.waitForTimeout(800)
  await shot(page, '06-friends-follow-left')
  await page.close()
}

// ── 4) Pupu feet on stages 1 / 3 / 5 ──────────────────────────────────────
for (const st of [1, 3, 5]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await bootPlay(page, st)
  await page.waitForTimeout(600)
  const feet = await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    const pet = play.pet
    const g = play.boy
    return {
      petY: pet?.y ?? null,
      boyY: g?.y ?? null,
      lift: play.petFeetLift,
      dy: pet && g ? pet.y - g.y : null,
    }
  })
  push({ kind: 'pupu-feet', stage: st, ...feet })
  await shot(page, `07-pupu-feet-s${st}`)
  await page.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
await browser.close()
console.log('DONE', OUT)
