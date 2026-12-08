/**
 * fx-heal-1 evidence: record small / medium / large heal VFX as GIFs.
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'fs'
import { join } from 'path'
import { spawnSync } from 'child_process'

const PORT = process.env.PORT || '3851'
const BASE = `http://127.0.0.1:${PORT}`
const OUT = process.env.OUT || '/opt/cursor/artifacts/fx-heal-1'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
})

async function bootPlay(page) {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 5 }))
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 120000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__, null, { timeout: 90000 })
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', 1)
    g.registry.set('difficulty', 'normal')
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('stageRound', 1)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  })
  await page.waitForFunction(
    () => {
      const s = window.__SAKE_GAME__?.scene?.getScene('play')
      return !!(s && s.boy && typeof window.__SAKE_HEAL_FX_DEMO__ === 'function')
    },
    null,
    { timeout: 90000 },
  )
  // Skip intro dialogue
  for (let i = 0; i < 12; i++) {
    const intro = await page.evaluate(() => !!window.__SAKE_GAME__.scene.getScene('play')?.storyIntro)
    if (!intro) break
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
  }
  await page.waitForTimeout(600)
}

function toGif(webmPath, gifPath) {
  const ff = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      webmPath,
      '-vf',
      'fps=12,scale=640:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=64[p];[s1][p]paletteuse',
      gifPath,
    ],
    { encoding: 'utf8' },
  )
  if (ff.status !== 0) {
    console.error(ff.stderr?.slice(-400))
    throw new Error('ffmpeg gif failed for ' + webmPath)
  }
}

const tiers = ['small', 'medium', 'large']
for (const tier of tiers) {
  const context = await browser.newContext({
    viewport: { width: 960, height: 540 },
    deviceScaleFactor: 1,
    recordVideo: { dir: OUT, size: { width: 960, height: 540 } },
  })
  const page = await context.newPage()
  await bootPlay(page)
  // Center camera on boy, lower HP for bar fill read
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    s.boy.hp = Math.max(1, Math.floor(s.heroMaxHp(s.boy) * 0.35))
    s.emitHealth?.()
    s.cameras.main.centerOn(s.boy.x, s.boy.y - 40)
  })
  await page.waitForTimeout(300)
  await page.evaluate((t) => window.__SAKE_HEAL_FX_DEMO__(t, t === 'small' ? 1 : t === 'medium' ? 2 : 4), tier)
  await page.waitForTimeout(1100)
  await context.close()
  // Find newest webm in OUT
  const { readdirSync, statSync } = await import('fs')
  const webs = readdirSync(OUT)
    .filter((f) => f.endsWith('.webm'))
    .map((f) => ({ f, m: statSync(join(OUT, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m)
  const webm = join(OUT, webs[0].f)
  const namedWebm = join(OUT, `heal-${tier}.webm`)
  copyFileSync(webm, namedWebm)
  const gif = join(OUT, `heal-${tier}.gif`)
  toGif(namedWebm, gif)
  console.log('wrote', gif)
}

writeFileSync(
  join(OUT, 'summary.json'),
  JSON.stringify(
    {
      tiers,
      gifs: tiers.map((t) => `heal-${t}.gif`),
      note: 'small=pluses+number+bar; medium=+glow; large=+circles+pillar',
    },
    null,
    2,
  ),
)
await browser.close()
console.log('done', OUT)
