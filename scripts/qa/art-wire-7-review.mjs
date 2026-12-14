/**
 * art-wire-7 review shots: titleSplash real-flow (0.5s), recipe/sashimi, stages 3/5/6/9, map markers.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47841/'
const OUT = 'docs/qa-art-wire-7-review'
fs.mkdirSync(OUT, { recursive: true })

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const b64 = await page.evaluate(() => document.querySelector('#game-root canvas').toDataURL('image/png').split(',')[1])
  fs.writeFileSync(p, Buffer.from(b64, 'base64'))
  console.log(JSON.stringify({ kind: 'shot', id, size: fs.statSync(p).size }))
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForTimeout(800)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// —— 3a title splash real-ish flow via map goNext + launch (no clicks mid-splash) ——
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)

  for (const stageNo of [1, 2]) {
    await page.evaluate((to) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', '1p')
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', to)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      // Simulate arrive() camera already faded: start map then launch splash as goNext does.
      g.scene.start('worldmap', { from: Math.max(1, to - 1), to, next: 'play', stageNo: to })
    }, stageNo)
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('worldmap'), null, { timeout: 30000 })
    await page.waitForTimeout(400)
    // Force faded map cam then launch splash (review: must NOT draw on faded cam)
    await page.evaluate((to) => {
      const g = window.__SAKE_GAME__
      const map = g.scene.getScene('worldmap')
      try {
        map.cameras.main.fadeOut(0, 255, 250, 235)
        map.cameras.main.setZoom(5)
        map.cameras.main.setRotation(0.9)
      } catch {}
      map.scene.launch('titleSplash', {
        stageNo: to,
        onDone: () => {
          window.__AW7_SPLASH_DONE = to
        },
      })
    }, stageNo)
    // Capture every 0.5s for ~2.5s — need ≥1s of title art visible
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(500)
      const active = await page.evaluate(() => window.__SAKE_GAME__.scene.isActive('titleSplash'))
      await shot(page, `title-s${stageNo}-t${i}`)
      console.log(JSON.stringify({ kind: 'splash-tick', stageNo, i, active }))
    }
  }
  await page.close()
}

// —— recipe / sashimi / stages / map ——
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)

  async function bootPlay(stageNo) {
    await page.evaluate((stageNo) => {
      const g = window.__SAKE_GAME__
      g.registry.set('stageNo', stageNo)
      g.registry.set('playMode', '1p')
      g.registry.set('soloCast', 'boy')
      g.registry.set('cheat', true)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('play')
    }, stageNo)
    await page.waitForFunction(() => !!window.__SAKE_GAME__?.scene?.getScene('play')?.boy, null, { timeout: 90000 })
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Enter')
      await page.waitForTimeout(40)
    }
    await page.evaluate(() => {
      const sc = window.__SAKE_GAME__.scene.getScene('play')
      try {
        sc.storyIntro?.destroy?.()
      } catch {}
      sc.storyIntro = null
      sc.started = true
      sc.coffeeDone = true
      sc.time.paused = false
      sc.resumeHeroesAfterIntro?.()
    })
  }

  // recipe
  await bootPlay(8)
  await page.evaluate(async () => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    try {
      window.__QA_MINI__?.destroy?.()
    } catch {}
    const m = await import('/src/game/stallMinigamesV2.ts')
    window.__QA_MINI__ = m.recipeMatchGame(sc)
  })
  await page.waitForTimeout(900)
  await shot(page, 'recipe-hint')

  // sashimi mid-cut
  await page.evaluate(() => {
    try {
      window.__QA_MINI__?.destroy?.()
    } catch {}
  })
  await bootPlay(5)
  await page.evaluate(async () => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const m = await import('/src/game/stallMinigamesV2.ts')
    window.__QA_MINI__ = m.sashimiCutGame(sc)
  })
  await page.waitForTimeout(1000)
  await shot(page, 'sashimi-cutting')

  // stage 3 night market
  await bootPlay(3)
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const x = 900
    if (sc.boy) {
      sc.boy.setPosition(x, sc.boy.y)
      sc.boy.body?.reset(x, sc.boy.y)
    }
    sc.cameras.main.centerOn(x, 180)
  })
  await page.waitForTimeout(400)
  await shot(page, 's3-night-market')

  // stage 5 sushi/crusher
  await bootPlay(5)
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const x = 700
    if (sc.boy) {
      sc.boy.setPosition(x, sc.boy.y)
      sc.boy.body?.reset(x, sc.boy.y)
    }
    sc.cameras.main.centerOn(x, 180)
  })
  await page.waitForTimeout(400)
  await shot(page, 's5-sushi-crusher')

  // stage 6 mall décor
  await bootPlay(6)
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const x = 800
    if (sc.boy) {
      sc.boy.setPosition(x, sc.boy.y)
      sc.boy.body?.reset(x, sc.boy.y)
    }
    sc.cameras.main.centerOn(x, 180)
  })
  await page.waitForTimeout(400)
  await shot(page, 's6-mall-decor')

  // stage 9 cages
  await bootPlay(9)
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const x = 700
    if (sc.boy) {
      sc.boy.setPosition(x, sc.boy.y)
      sc.boy.body?.reset(x, sc.boy.y)
    }
    sc.cameras.main.centerOn(x, 180)
  })
  await page.waitForTimeout(400)
  await shot(page, 's9-cages')

  // map markers (skip verse overlay)
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('worldmap', { from: 1, to: 2, next: 'transit', stageNo: 2 })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('worldmap'), null, { timeout: 30000 })
  await page.waitForTimeout(500)
  await page.evaluate(() => {
    const map = window.__SAKE_GAME__.scene.getScene('worldmap')
    // nuke verse / dialogue overlays
    for (const c of [...(map.children?.list ?? [])]) {
      try {
        if ((c.depth ?? 0) >= 2 && c.type === 'Text') c.destroy(true)
        if (c.type === 'Rectangle' && (c.depth ?? 0) >= 1) c.setVisible(false)
      } catch {}
    }
  })
  await page.waitForTimeout(300)
  await shot(page, 'map-markers')

  await page.close()
}

await browser.close()
console.log(JSON.stringify({ kind: 'done', out: OUT }))
