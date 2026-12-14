/**
 * props-art-1 acceptance shots — stages 1/3/5 + H-xx closeups.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4533/'
const OUT = 'docs/qa-props-art-1'
const ART = '/opt/cursor/artifacts/props-art-1'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      return (
        !!g?.textures?.exists?.('pickup-sushi') &&
        !!g?.textures?.exists?.('hazard-durian') &&
        !!g?.textures?.exists?.('fx-ambient-bee') &&
        (g.scene.isActive('studio') ||
          g.scene.isActive('logo') ||
          g.scene.isActive('menu') ||
          g.scene.isActive('difficulty') ||
          g.scene.isActive('play'))
      )
    },
    null,
    { timeout: 180000 },
  )
  await page.waitForTimeout(200)
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  await page.locator('#game-root').screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  console.log(JSON.stringify({ kind: 'shot', id, size: fs.statSync(p).size }))
}

async function bootPlay(page, stageNo = 1) {
  await page.evaluate((stageNo) => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', stageNo)
    g.registry.set('difficulty', 'easy')
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('cheat', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  }, stageNo)
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.scene?.getScene('play')?.boy?.body, null, {
    timeout: 90000,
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
    sc.coffeeDone = true
    sc.resumeHeroesAfterIntro?.()
  })
}

async function warp(page, x, y) {
  await page.evaluate(
    ({ x, y }) => {
      const sc = window.__SAKE_GAME__.scene.getScene('play')
      const b = sc.boy
      b.x = x
      b.y = y
      if (b.body) {
        b.body.reset(x, y)
      }
      sc.cameras.main.centerOn(x, y)
      sc.lastCheckpointX = x
    },
    { x, y },
  )
  await page.waitForTimeout(350)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})

const ctx = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 1,
  hasTouch: true,
  isMobile: true,
})
const page = await ctx.newPage()
page.setDefaultTimeout(90000)

await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 120000 })
await waitBoot(page)

const tex = await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  const keys = [
    'pickup-sushi',
    'pickup-sushi-deluxe',
    'hazard-durian',
    'hazard-crusher',
    'hazard-swing',
    'hazard-falling-rock',
    'platform-moving',
    'platform-crumble',
    'blk-spike',
    'blk-wood',
    'prop-sword',
    'prop-fan',
    'prop-enemy-knife',
    'prop-enemy-spear',
    'prop-enemy-club',
    'prop-campfire',
    'prop-owl',
    'fx-ambient-bee',
    'fx-ambient-bird',
    'fx-ambient-butterfly',
  ]
  const out = {}
  for (const k of keys) out[k] = g.textures.exists(k)
  out.anims = {
    campfire: g.anims.exists('prop-campfire-burn'),
    bird: g.anims.exists('fx-ambient-bird-flap'),
    owl: g.anims.exists('prop-owl-blink'),
    crumble: g.anims.exists('platform-crumble-shake'),
  }
  return out
})
console.log(JSON.stringify({ kind: 'textures', ...tex }))

// --- Stage 1: sushi + durian + critters + campfire ---
await bootPlay(page, 1)
await warp(page, 650, 280)
await page.waitForTimeout(600)
await shot(page, 's1-critters-camp')

await warp(page, 1580, 280) // near durian + crusher
await shot(page, 's1-durian-crusher')

await warp(page, 5120, 240) // moving platform
await shot(page, 's1-moving-platform')

// sushi near secrets
await warp(page, 700, 280)
await shot(page, 's1-sushi-area')

// --- Stage 3: sushi + moving platform ---
await bootPlay(page, 3)
await warp(page, 2680, 260)
await shot(page, 's3-sushi')
await warp(page, 2200, 240)
await shot(page, 's3-moving-platform')

// --- Stage 5: crusher + sushi ---
await bootPlay(page, 5)
await warp(page, 960, 240)
await shot(page, 's5-sushi-crushers')

// --- H-xx closeups (spawn temp images if not in view) ---
await bootPlay(page, 1)
await page.evaluate(() => {
  const sc = window.__SAKE_GAME__.scene.getScene('play')
  const b = sc.boy
  const cx = b.x
  const cy = b.y - 40
  const specs = [
    ['hazard-swing', -90],
    ['hazard-falling-rock', -40],
    ['platform-moving', 20],
    ['platform-crumble', 90],
    ['hazard-crusher', 150],
    ['blk-spike', 210],
    ['hazard-durian', 260],
  ]
  for (const [key, dx] of specs) {
    if (!sc.textures.exists(key)) continue
    const img = sc.add.image(cx + dx, cy, key).setDepth(9999).setOrigin(0.5, 1)
    if (key === 'platform-crumble' && sc.anims.exists('platform-crumble-shake')) {
      const spr = sc.add.sprite(cx + dx, cy, key, 1).setDepth(9999).setOrigin(0.5, 1)
      spr.play('platform-crumble-shake')
      img.destroy()
    }
  }
  // weapons row
  const wkeys = ['prop-sword', 'prop-fan', 'prop-enemy-knife', 'prop-enemy-spear', 'prop-enemy-club']
  wkeys.forEach((k, i) => {
    if (!sc.textures.exists(k)) return
    sc.add.image(cx - 80 + i * 50, cy + 70, k).setDepth(9999).setOrigin(0.5, 0.5)
  })
})
await page.waitForTimeout(400)
await shot(page, 'h-xx-closeups')

// Individual H closeups
for (const [id, key] of [
  ['h03-swing', 'hazard-swing'],
  ['h04-falling', 'hazard-falling-rock'],
  ['h06-moving', 'platform-moving'],
  ['h07-crumble', 'platform-crumble'],
  ['h09-crusher', 'hazard-crusher'],
  ['h02-spike', 'blk-spike'],
]) {
  await page.evaluate((key) => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    const b = sc.boy
    // clear previous overlays roughly by restarting play mid-shot is heavy; just place one big
    const img = sc.add.image(b.x, b.y - 20, key).setDepth(10000).setOrigin(0.5, 0.5).setScale(2)
    img.setName('qa-h-focus')
  }, key)
  await page.waitForTimeout(200)
  await shot(page, id)
  await page.evaluate(() => {
    const sc = window.__SAKE_GAME__.scene.getScene('play')
    sc.children.list.filter((c) => c.name === 'qa-h-focus').forEach((c) => c.destroy())
  })
}

await browser.close()
console.log(JSON.stringify({ kind: 'done', out: OUT }))
