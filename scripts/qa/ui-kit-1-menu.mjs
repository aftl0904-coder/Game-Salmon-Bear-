/**
 * ui-kit-1 append: main-menu cast dim + btn-selected — phone 844×390 × 3 modes.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-ui-kit-1-menu'
const ART = '/opt/cursor/artifacts/ui-kit-1-menu'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  console.log(JSON.stringify({ kind: 'shot', id, size: fs.statSync(p).size }))
}

async function bootToMenu(page) {
  await page.goto(BASE + '?nocache=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 })
  for (let i = 0; i < 50; i++) {
    const scene = await page.evaluate(() =>
      window.__SAKE_GAME__?.scene?.getScenes(true)?.map((s) => s.scene.key),
    )
    if (scene?.includes('menu')) return scene
    await page.keyboard.press('Enter')
    await page.waitForTimeout(300)
    await page.mouse.click(420, 200)
    await page.waitForTimeout(120)
  }
  return null
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
const phone = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 844, height: 390 },
})
const page = await phone.newPage()
const scenes = await bootToMenu(page)
console.log(JSON.stringify({ kind: 'boot', scenes }))

const modes = [
  { id: '01-solo-lunbo', cursor: 0 },
  { id: '02-solo-kibobo', cursor: 1 },
  { id: '03-coop', cursor: 2 },
]
for (const m of modes) {
  await page.evaluate((c) => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('menu')
    if (!sc) return
    sc.cursor = c
    sc.refresh?.(false)
  }, m.cursor)
  await page.waitForTimeout(220)
  const state = await page.evaluate(() => {
    const sc = window.__SAKE_GAME__?.scene?.getScene?.('menu')
    const choice = sc?.choices?.[sc.cursor]
    const shades = {}
    for (const id of ['boy', 'girl', 'bear']) {
      const img = sc?.shade?.[id]
      shades[id] = img ? { alpha: Number(img.alpha.toFixed(2)), tint: img.tintTopLeft } : null
    }
    const plaques = (sc?.plaques || []).map((p, i) => ({
      i,
      alpha: p.bg?.alpha,
      tex: p.bg?.texture?.key,
      on: i === sc.cursor,
    }))
    const stamp = sc?.children?.list?.find?.(
      (o) => typeof o.text === 'string' && o.text.startsWith('v'),
    )
    return {
      cursor: sc?.cursor,
      text: choice?.text,
      lit: choice?.lit,
      shades,
      plaques,
      stamp: stamp ? { x: stamp.x, y: stamp.y, originX: stamp.originX, text: stamp.text } : null,
    }
  })
  console.log(JSON.stringify({ kind: 'state', id: m.id, state }))
  await shot(page, m.id)
}

await browser.close()
console.log('done ui-kit-1-menu')
