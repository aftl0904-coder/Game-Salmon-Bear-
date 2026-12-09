/**
 * flag-redo layout fix evidence: howto + play (1P / 2P / mobile).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-flag-redo'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function bootQuiet(page, mode = '1p') {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate(({ mode }) => {
    const g = window.__SAKE_GAME__
    g.registry.set('stageNo', 1)
    g.registry.set('playMode', mode)
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  }, { mode })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 20000,
  })
  // Skip intros without holding Enter (avoids pause menu).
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
    s.physics.pause()
    s.time.paused = false
    s.started = true
    s.coffeeDone = false
    for (const h of [s.boy, s.girl]) {
      if (!h) continue
      h.hp = Math.max(h.hp, 8)
      h.alive = true
      h.setVelocity(0, 0)
    }
  })
  await page.waitForTimeout(200)
}

async function startFlag(page, { touch = false } = {}) {
  return page.evaluate(async ({ touch }) => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    s.physics.pause()
    if (touch) s.registry.set('qaForceTouch', true)
    else s.registry.remove('qaForceTouch')
    const mod = await import('/src/game/minigames.ts')
    const mini = mod.flagRace(s)
    s.storyIntro = mini
    window.__FLAG_MINI__ = mini
    return mini.debug()
  }, { touch })
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`)
  // Phaser WebGL canvas.screenshot() often blanks under swiftshader — use toDataURL.
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (b64) {
    fs.writeFileSync(p, Buffer.from(b64.split(',')[1], 'base64'))
  } else {
    await page.screenshot({ path: p, fullPage: false })
  }
  const size = fs.statSync(p).size
  if (size < 12000) await page.screenshot({ path: p, fullPage: false })
  fs.copyFileSync(p, path.join(ART, `flag-redo-${name}.png`))
  push({ kind: 'shot', name, path: p, size: fs.statSync(p).size })
}

async function layoutCheck(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    const texts = []
    const scan = (objs, depth = 0) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.active && (c.text || '').length) {
          let vis = c.visible
          let p = c.parentContainer
          while (p) {
            if (p.visible === false) vis = false
            p = p.parentContainer
          }
          if (!vis) continue
          const b = c.getBounds?.() ?? { x: c.x, y: c.y, width: c.width, height: c.height }
          texts.push({
            text: String(c.text).slice(0, 48),
            x: Math.round(b.x),
            y: Math.round(b.y),
            w: Math.round(b.width),
            h: Math.round(b.height),
          })
        }
        if (c?.list) scan(c.list, depth + 1)
      }
    }
    scan(s.children.list)
    const ui = s.scene.get('UIScene')
    if (ui) scan(ui.children.list)
    const interesting = texts.filter((t) =>
      /第\s*\d|段|分數|你|1P|2P|紅旗|藍旗|舉|放|唔好|紅▲|藍▲/.test(t.text),
    )
    const overlaps = []
    for (let i = 0; i < interesting.length; i++) {
      for (let j = i + 1; j < interesting.length; j++) {
        const a = interesting[i]
        const b = interesting[j]
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) {
          overlaps.push([a.text, b.text])
        }
      }
    }
    const combat = ui?.children?.getByName?.('touch-controls')
    const combatPadLabels = []
    if (combat && combat.visible) {
      scan(combat.list)
    }
    const padsVisible = texts.filter((t) => /^(紅|藍)[▲▼]$|^[攻跳換絕←→蹲]$/.test(t.text)).map((t) => t.text)
    return {
      interesting,
      overlaps,
      combatVisible: combat ? combat.visible : null,
      padsVisible,
      phase: window.__FLAG_MINI__?.debug()?.phase,
      cmd: window.__FLAG_MINI__?.debug()?.cmd,
    }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

async function runDesktop(mode, howtoName, playName) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await bootQuiet(page, mode)
  const started = await startFlag(page)
  push({ kind: `${mode}-howto-phase`, started })
  await page.waitForTimeout(250)
  await shot(page, howtoName)
  await page.evaluate(() => window.__FLAG_MINI__.kickHowto())
  await page.waitForTimeout(350)
  await page.evaluate(() => window.__FLAG_MINI__.forceCmd('raise-red'))
  await page.waitForTimeout(200)
  const lay = await layoutCheck(page)
  push({ kind: `${mode}-layout`, ...lay })
  await shot(page, playName)
  await page.evaluate(() => window.__FLAG_MINI__?.destroy?.())
  await page.close()
}

await runDesktop('1p', 'howto-1p', 'play-1p')
await runDesktop('2p', 'howto-2p', 'play-2p')
await browser.close()

// Mobile
{
  const browser2 = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  })
  const ctx = await browser2.newContext({
    ...devices['iPhone 13 landscape'],
    hasTouch: true,
    isMobile: true,
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await bootQuiet(page, '1p')
  const started = await startFlag(page, { touch: true })
  push({ kind: 'mobile-howto-phase', started })
  await page.waitForTimeout(250)
  await shot(page, 'howto-mobile')
  await page.evaluate(() => window.__FLAG_MINI__.kickHowto())
  await page.waitForTimeout(350)
  await page.evaluate(() => window.__FLAG_MINI__.forceCmd('raise-blue'))
  await page.waitForTimeout(200)
  const lay = await layoutCheck(page)
  push({ kind: 'mobile-layout', ...lay })
  await shot(page, 'play-mobile')
  await page.evaluate(() => window.__FLAG_MINI__?.destroy?.())
  await browser2.close()
}

fs.writeFileSync(path.join(OUT, 'layout-results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind?.endsWith('layout') && r.overlaps?.length) return true
  if (r.kind === 'mobile-layout' && r.combatVisible === true) return true
  if (r.kind === 'mobile-layout' && !r.padsVisible?.some((p) => p.startsWith('紅'))) return true
  if (r.kind === 'shot' && r.size < 12000) return true
  return false
})
push({ kind: 'summary', fails: fails.length, failKinds: fails.map((f) => f.kind + (f.name ? ':' + f.name : '')) })
process.exit(fails.length ? 1 : 0)
