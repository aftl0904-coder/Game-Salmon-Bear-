/**
 * art-wire-2 evidence: stages 7–10 hero+enemy framed shots (1P / 2P / mobile) + gallery enemies.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE || 'http://127.0.0.1:47693/'
const OUT = path.resolve('docs/qa-art-wire-2')
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

async function waitBootReady(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__, null, { timeout: 60000 })
  // BootScene finished creating hero/stage sheets.
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      return (
        g.textures.exists('anim-honeyzombie') &&
        g.textures.exists('anim-s7hop') &&
        g.textures.exists('anim-s8drone') &&
        g.textures.exists('anim-s9jailguard') &&
        g.textures.exists('anim-s10buildingguard') &&
        g.anims.exists('s7hop-walk') &&
        g.anims.exists('s7trainer-idle')
      )
    },
    null,
    { timeout: 180000 },
  )
}

async function dismissOverlays(page) {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__?.scene?.getScene('play')
    if (!s) return
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    s.coffeeDone = true
    try {
      s.physics?.resume?.()
    } catch {}
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10200) c.destroy(true)
      } catch {}
    }
  })
}

async function bootPlay(page, { stageNo, playMode, soloCast = 'boy' }) {
  await page.evaluate(
    ({ stageNo, playMode, soloCast }) => {
      const game = window.__SAKE_GAME__
      game.registry.set('stageNo', stageNo)
      game.registry.set('playMode', playMode)
      game.registry.set('soloCast', soloCast)
      game.registry.set('difficulty', 'normal')
      for (const s of game.scene.getScenes(true)) game.scene.stop(s.scene.key)
      game.scene.start('play')
    },
    { stageNo, playMode, soloCast },
  )
  const t0 = Date.now()
  while (Date.now() - t0 < 30000) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(80)
    const ok = await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.isActive('play'))
    if (ok) break
  }
  await page.waitForTimeout(600)
  await dismissOverlays(page)
}

async function frameStage(page, stageNo) {
  return page.evaluate(async (stageNo) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    if (!s) return { err: 'no play' }
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10200) c.destroy(true)
      } catch {}
    }
    try {
      s.physics.resume()
    } catch {}
    for (const e of [...(s.enemies?.getChildren?.() || [])]) {
      try {
        e.destroy(true)
      } catch {}
    }

    const floor = typeof s.floorY === 'function' ? s.floorY() : (s.s2Hooks?.()?.floorY?.() ?? 280)
    const cx = 420
    if (s.boy) {
      s.boy.x = cx
      s.boy.y = floor
      s.boy.setVisible(true)
      s.boy.setAlpha(1)
    }
    if (s.girl) {
      s.girl.x = cx - 48
      s.girl.y = floor
      s.girl.setVisible(true)
      s.girl.setAlpha(1)
    }
    s.cameras.main.setScroll(Math.max(0, cx - 220), 0)

    const report = { stageNo, spawned: [], textures: [], scales: [], sets: [] }

    if (stageNo === 7) {
      const { ChargeHoneyZombie, HopCage, ShieldKeeper, CanThrower } = await import(
        '/src/game/enemies/Stage7Enemies.ts'
      )
      const { SecurityDirector } = await import('/src/game/enemies/Stage6Enemies.ts')
      const hooks = s.s2Hooks()
      const pack = [
        new ChargeHoneyZombie(s, cx + 70, hooks),
        new HopCage(s, cx + 130, hooks),
        new ShieldKeeper(s, cx + 190, hooks),
        new CanThrower(s, cx + 250, hooks, {
          floorY: () => hooks.floorY(),
          throwCan: () => {},
        }),
      ]
      for (const e of pack) {
        s.addS2Enemy(e)
        report.spawned.push(e.species)
        report.textures.push(e.texture?.key)
        report.sets.push(e.set)
        report.scales.push(e.scaleX)
      }
      const boss = new SecurityDirector(s, cx + 320, cx + 40, cx + 520, {
        floorY: () => hooks.floorY(),
        bossEvent: () => {},
        droneCount: () => 0,
        trainer: {
          hp: 40,
          phase2At: 0.66,
          phase3Below: 0.3,
          phase3Rate: 1.15,
          summon: () => {},
        },
      })
      s.addS2Enemy(boss)
      report.spawned.push(boss.species)
      report.textures.push(boss.texture?.key)
      report.sets.push(boss.set)
      report.scales.push(boss.scaleX)
    }

    if (stageNo === 8) {
      const { LabDrone, TubeSoldier, FileCabinet } = await import('/src/game/enemies/Stage8Enemies.ts')
      const hooks = s.s2Hooks()
      for (const e of [
        new LabDrone(s, cx + 90, hooks),
        new TubeSoldier(s, cx + 160, hooks),
        new FileCabinet(s, cx + 240, hooks),
      ]) {
        s.addS2Enemy(e)
        report.spawned.push(e.species)
        report.textures.push(e.texture?.key)
        report.sets.push(e.set)
        report.scales.push(e.scaleX)
      }
    }

    if (stageNo === 9) {
      const { JailGuard, LockBot } = await import('/src/game/enemies/Stage9Enemies.ts')
      const hooks = s.s2Hooks()
      for (const e of [new JailGuard(s, cx + 110, hooks), new LockBot(s, cx + 210, hooks)]) {
        s.addS2Enemy(e)
        report.spawned.push(e.species)
        report.textures.push(e.texture?.key)
        report.sets.push(e.set)
        report.scales.push(e.scaleX)
      }
    }

    if (stageNo === 10) {
      const { BuildingGuard } = await import('/src/game/enemies/Stage10Enemies.ts')
      const hooks = s.s2Hooks()
      const e = new BuildingGuard(s, cx + 140, hooks)
      s.addS2Enemy(e)
      report.spawned.push(e.species)
      report.textures.push(e.texture?.key)
      report.sets.push(e.set)
      report.scales.push(e.scaleX)
    }

    // Nudge one tick so anims/pose settle.
    for (const e of s.enemies?.getChildren?.() || []) {
      try {
        e.tick?.(16, { boy: s.boy, girl: s.girl, leadX: s.boy?.x ?? 0, prevLeadX: 0 })
      } catch {}
    }
    return report
  }, stageNo)
}

async function shotCanvas(page, name) {
  const dest = path.join(OUT, `${name}.png`)
  const canvas = page.locator('#game-root canvas').first()
  try {
    if (await canvas.isVisible({ timeout: 2000 })) {
      await canvas.screenshot({ path: dest, timeout: 8000 })
    } else {
      await page.screenshot({ path: dest })
    }
  } catch {
    await page.screenshot({ path: dest })
  }
  fs.copyFileSync(dest, path.join(ART, `art-wire-2-${name}.png`))
  console.log('shot', name, fs.statSync(dest).size)
  return dest
}

const log = { shots: [], reports: [], errors: [] }

async function runMode(label, viewport, playMode) {
  const ctx = await browser.newContext({ viewport })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => log.errors.push(`${label}: ${e.message}`))
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await waitBootReady(page)
  console.log(label, 'boot ready')

  for (const stageNo of [7, 8, 9, 10]) {
    await bootPlay(page, { stageNo, playMode })
    const report = await frameStage(page, stageNo)
    log.reports.push({ label, stageNo, report })
    console.log(label, 'stage', stageNo, JSON.stringify(report))
    await page.waitForTimeout(350)
    const name = `${label}-s${stageNo}`
    await shotCanvas(page, name)
    log.shots.push(name)
  }
  await ctx.close()
}

await runMode('1p', { width: 1280, height: 720 }, '1p')
await runMode('2p', { width: 1280, height: 720 }, '2p')
await runMode('mobile', { width: 390, height: 844 }, '1p')

{
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } })
  await ctx.addInitScript(() => {
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 11 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
  })
  const page = await ctx.newPage()
  await page.goto(new URL('/gallery/', BASE).href, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tab', { timeout: 20000 })
  await page.click('.tab[data-tab="enemies"]')
  await page.waitForTimeout(1200)
  await page.locator('text=第7關').first().scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  const gpath = path.join(OUT, 'gallery-enemies-s7.png')
  await page.screenshot({ path: gpath })
  fs.copyFileSync(gpath, path.join(ART, 'art-wire-2-gallery-enemies.png'))
  for (const [label, text] of [
    ['gallery-enemies-s8', '第8關'],
    ['gallery-enemies-s9', '第9關'],
    ['gallery-enemies-s10', '第10關'],
  ]) {
    const el = page.locator(`text=${text}`).first()
    if (await el.count()) {
      await el.scrollIntoViewIfNeeded()
      await page.waitForTimeout(350)
      const p = path.join(OUT, `${label}.png`)
      await page.screenshot({ path: p })
      fs.copyFileSync(p, path.join(ART, `art-wire-2-${label}.png`))
    }
  }
  await page.click('.tab[data-tab="bosses"]')
  await page.waitForTimeout(700)
  const trainer = page.locator('.card[data-id="trainer"]').first()
  if (await trainer.count()) await trainer.scrollIntoViewIfNeeded()
  const bpath = path.join(OUT, 'gallery-boss-trainer.png')
  await page.screenshot({ path: bpath })
  fs.copyFileSync(bpath, path.join(ART, 'art-wire-2-gallery-boss-trainer.png'))
  await ctx.close()
  log.shots.push('gallery-enemies-s7', 'gallery-boss-trainer')
}

fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 2))
await browser.close()
console.log('DONE', OUT)
