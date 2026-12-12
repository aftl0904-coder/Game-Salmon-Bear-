/**
 * fix-play-4 evidence: tutorial taps, friend trail+facing, pupu feet.
 * Waits for BootScene bake (art-salmon) before hard-starting play.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47821/'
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
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function waitBootReady(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  // BootScene must finish baking art-salmon / hero anims before play spawn.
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

/** Clear story overlays and restore cast visibility for screenshots. */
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
  await page.waitForTimeout(500)
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(35)
  }
  await clearOverlays(page)
  // Confirm cast texture is real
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
  await page.waitForTimeout(200)
}

function collectTexts() {
  return (() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    const texts = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) texts.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    walk(play?.children?.list)
    return texts
  }).toString()
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Mobile tutorial path ──────────────────────────────────────────────────
{
  const ctx = await browser.newContext({
    ...devices['iPhone 13 landscape'],
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.removeItem('sake-kuma-mg-seen-v2')
  })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitBootReady(page)
  await bootPlay(page, 1)
  await shot(page, '20-mobile-playfield')

  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.coffeeDone = false
    play.physics.pause()
    void play.runCoffeeStall()
  })
  await page.waitForTimeout(1000)
  const partyProbe = await page.evaluate(() => {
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
      uiVisible: play.scene.isVisible('UIScene'),
      uiInput: play.scene.get('UIScene')?.input?.enabled,
      hasParty: texts.some((t) => /操作（/.test(t)),
      sample: texts.filter((t) => /開始|略過|操作|舉旗|圖解/.test(t)).slice(0, 10),
    }
  })
  push({ kind: 'party-probe', ...partyProbe })
  await shot(page, '21-mobile-party-tutorial')

  const box = await page.locator('#game-root canvas').boundingBox()
  const tap = async (gx, gy) => {
    await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
  }
  await tap(240, 312) // ▶開始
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
      partyGone: !texts.some((t) => /操作（/.test(t)),
      hasHowto: texts.some((t) => /圖解/.test(t)),
      sample: texts.filter((t) => /開始|圖解|舉旗|段/.test(t)).slice(0, 10),
    }
  })
  push({ kind: 'after-party', ...afterParty, ok: afterParty.partyGone && afterParty.hasHowto })
  await shot(page, '22-mobile-flag-howto')

  await tap(320, 304) // 圖解 ▶開始
  await page.waitForTimeout(800)
  const afterHowto = await page.evaluate(() => {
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
      howtoGone: !texts.some((t) => /圖解/.test(t)),
      hasSeg: texts.some((t) => /第\s*1\s*段|第 1 段/.test(t)),
      sample: texts.filter((t) => /段|舉旗|開始|圖解/.test(t)).slice(0, 10),
    }
  })
  push({ kind: 'after-howto', ...afterHowto, ok: afterHowto.howtoGone })
  await shot(page, '23-mobile-flag-play')
  await ctx.close()
}

// ── Desktop keyboard ──────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.removeItem('sake-kuma-mg-seen-v2')
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitBootReady(page)
  await bootPlay(page, 1)
  await page.evaluate(() => {
    const play = window.__SAKE_GAME__.scene.getScene('play')
    play.coffeeDone = false
    play.physics.pause()
    void play.runCoffeeStall()
  })
  await page.waitForTimeout(800)
  await shot(page, '24-desktop-party')
  await page.keyboard.press('Space')
  await page.waitForTimeout(600)
  await shot(page, '25-desktop-howto')
  await page.keyboard.press('Space')
  await page.waitForTimeout(600)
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
      howtoGone: !texts.some((t) => /圖解/.test(t)),
    }
  })
  push({ kind: 'desktop-keys', ...desk, ok: desk.partyGone && desk.howtoGone })
  await shot(page, '26-desktop-flag-play')
  await page.close()
}

// ── Friend follow + facing ────────────────────────────────────────────────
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

  // Place two trail pals; march owner right then left, calling updateFollowFriends.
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
      const spr = play.add.sprite(x, play.boy.y, key, 3).setOrigin(0.5, 1)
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

  // March right ~2s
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
    return {
      n: play.followPals.length,
      flips: play.followPals.map((f) => ({
        id: f.id,
        flipX: !!f.spr.flipX,
        x: +f.spr.x.toFixed(1),
      })),
      boyX: +play.boy.x.toFixed(1),
      petX: play.pet ? +play.pet.x.toFixed(1) : null,
    }
  })
  push({ kind: 'follow-right', ...followR })
  await shot(page, '27-friends-follow-right')

  // March left ~2s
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
    return {
      flips: play.followPals.map((f) => ({
        id: f.id,
        flipX: !!f.spr.flipX,
        x: +f.spr.x.toFixed(1),
      })),
      boyX: +play.boy.x.toFixed(1),
    }
  })
  push({ kind: 'follow-left', ...followL })
  await shot(page, '28-friends-follow-left')

  // Continuous frames for follow GIF
  const gifDir = path.join(OUT, 'frames-follow')
  fs.mkdirSync(gifDir, { recursive: true })
  for (const f of fs.readdirSync(gifDir)) fs.unlinkSync(path.join(gifDir, f))
  let fi = 0
  for (let i = 0; i < 60; i++) {
    await page.evaluate(() => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      play.storyIntro = null
      play.boy.facing = 1
      play.boy.x += 4
      play.boy.setFlipX(false)
      if (play.pet) play.pet.x = play.boy.x - 36
      play.cameras.main.centerOn(play.boy.x, 180)
      play['updateFollowFriends']?.()
    })
    if (i % 2 === 0) {
      await page
        .locator('#game-root canvas')
        .first()
        .screenshot({ path: path.join(gifDir, `f${String(fi++).padStart(3, '0')}.png`) })
    }
    await page.waitForTimeout(16)
  }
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
    return {
      petY: pet?.y ?? null,
      boyY: g?.y ?? null,
      lift: play.petFeetLift,
      dy: pet && g ? +(pet.y - g.y).toFixed(2) : null,
      petTex: pet?.texture?.key,
      boyTex: g?.texture?.key,
      ok: pet && g ? pet.y <= g.y : false,
    }
  })
  push({ kind: 'pupu-feet', stage: st, ...feet })
  await shot(page, `29-pupu-feet-s${st}`)
  await page.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
await browser.close()
console.log('DONE', OUT)
