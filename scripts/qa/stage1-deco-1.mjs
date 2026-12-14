/**
 * stage1-deco-1 acceptance shots — start / mid / coffee + parallax pair.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4533/'
const OUT = 'docs/qa-stage1-deco-1'
const ART = '/opt/cursor/artifacts/stage1-deco-1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  // Phaser isBooted ≠ assets ready — wait for BootScene bake + deco fits.
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      if (!g?.textures || g.scene.isActive('boot')) return false
      const art = g.registry?.get?.('artOverrides')
      if (!Array.isArray(art) || art.length < 10) return false
      return g.textures.exists('s1d-far-hills-fit') || g.textures.exists('s1d-far-hills')
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(400)
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const b64 = await page.evaluate(() => document.querySelector('#game-root canvas').toDataURL('image/png').split(',')[1])
  fs.writeFileSync(p, Buffer.from(b64, 'base64'))
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  console.log(JSON.stringify({ kind: 'shot', id, size: fs.statSync(p).size }))
}

async function bootPlay(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', 1)
    g.registry.set('difficulty', 'easy')
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('cheat', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.scene?.getScene('play')?.boy?.body, null, { timeout: 90000 })
  for (let i = 0; i < 5; i++) {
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
    sc.startedAt = sc.time.now
    sc.coffeeDone = true
    sc.resumeHeroesAfterIntro?.()
    for (const t of sc.levelTipLabels ?? []) t.setVisible(false)
  })
  await page.waitForTimeout(400)
}

async function warp(page, x, y = 280) {
  await page.evaluate(
    ({ x, y }) => {
      const sc = window.__SAKE_GAME__.scene.getScene('play')
      sc.boy.x = x
      sc.boy.y = y
      sc.boy.body?.reset?.(x, y)
      sc.cameras.main.centerOn(x, y)
      sc.lastCheckpointX = Math.max(220, x - 40)
    },
    { x, y },
  )
  await page.waitForTimeout(500)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})

// Phone
{
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  })
  const page = await ctx.newPage()
  await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)
  const tex = await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    return {
      far: g.textures.exists('s1d-far-hills-fit'),
      mid: g.textures.exists('s1d-mid-treeline-fit'),
      tree: g.textures.exists('forest-tree'),
      leaf: g.anims.exists('s1d-leaf-fall'),
    }
  })
  console.log(JSON.stringify({ kind: 'textures', ...tex }))
  await bootPlay(page)
  await warp(page, 280)
  await shot(page, 'phone-start')
  await warp(page, 2200)
  await shot(page, 'phone-mid')
  await warp(page, 1340)
  await shot(page, 'phone-coffee')
  // parallax pair — nudge camera + tick deco so TileSprite tilePosition updates
  await warp(page, 800)
  await shot(page, 'phone-parallax-a')
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    sc.cameras.main.scrollX += 220
    sc.stage1Deco?.tick?.(sc.cameras.main.scrollX, 16)
  })
  await page.waitForTimeout(400)
  await shot(page, 'phone-parallax-b')
  await ctx.close()
}

// Desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  await page.goto(BASE + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)
  await bootPlay(page)
  await warp(page, 280)
  await shot(page, 'desk-start')
  await warp(page, 2200)
  await shot(page, 'desk-mid')
  await warp(page, 1340)
  await shot(page, 'desk-coffee')
  await ctx.close()
}

await browser.close()
console.log(JSON.stringify({ kind: 'done', out: OUT }))
