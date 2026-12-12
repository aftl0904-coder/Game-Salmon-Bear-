/**
 * art-wire-6 Claude reject-4: ferry/umbrella sprites, umbrella hold, kite pupu, s7 tip.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47697/'
const OUT = 'docs/qa-art-wire-6/reject4'
const ART = '/opt/cursor/artifacts/reject4'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })
const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function fresh(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      const t = g?.textures
      const readyTex = !!(
        t &&
        t.exists('aw5-char-lunbo-idle') &&
        t.exists('aw6-umbrella') &&
        t.exists('aw6-taxi') &&
        t.exists('aw6-ferry')
      )
      // Boot sunburst must be gone — studio (or any non-boot) owns the canvas.
      const bootGone = !g.scene.isActive('boot') && !g.scene.isVisible('boot')
      return readyTex && bootGone
    },
    null,
    { timeout: 120000 },
  )
  await page.waitForTimeout(400)
  return page
}

async function bootTransit(page, from, to) {
  await page.evaluate(
    ({ from, to }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', '1p')
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', to)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from, to })
    },
    { from, to },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
    timeout: 20000,
  })
  // Let cutscene advance so cast is mid-frame (umbrella grip readable).
  await page.waitForTimeout(2200)
}

async function shot(page, id) {
  const p = path.join(OUT, `${id}.png`)
  // Prefer the Phaser canvas — avoids capturing a Vite HMR boot overlay on the page.
  const canvas = page.locator('canvas').first()
  if (await canvas.count()) {
    await canvas.screenshot({ path: p, type: 'png' })
  } else {
    await page.screenshot({ path: p, type: 'png' })
  }
  fs.copyFileSync(p, path.join(ART, `${id}.png`))
  push({ kind: 'shot', id, size: fs.statSync(p).size })
}

async function probeTransit(page) {
  return page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const s = g.scene.getScenes(true).find((sc) => sc.scene.key === 'transit') || g.scene.getScene('transit')
    const keys = new Set()
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.texture?.key) keys.add(o.texture.key)
        if (o?.list) walk(o.list)
      }
    }
    walk(s?.children?.list)
    // Also containers
    for (const c of s?.children?.list ?? []) if (c?.list) walk(c.list)
    const tex = g.textures
    const idleKey = 'aw5-char-lunbo-idle'
    return {
      keys: [...keys].filter((k) => /anim-|aw5-char|aw6-|mg-kite/.test(k)),
      hasAnimLunbo: tex.exists('anim-lunbo'),
      hasAnimKibobo: tex.exists('anim-kibobo'),
      aw5LunboFrames: tex.exists(idleKey) ? tex.get(idleKey).frameTotal : 0,
      hasFlagSheet: tex.exists('aw5-char-lunbo'),
    }
  })
}

let browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// 1+2: umbrella 2→3
let page = await fresh(browser)
await bootTransit(page, 2, 3)
push({ kind: 'probe-umbrella', ...(await probeTransit(page)) })
await shot(page, '01-umbrella-hold-no-flag')

// 1: ferry 4→5
await page.close()
page = await fresh(browser)
await bootTransit(page, 4, 5)
push({ kind: 'probe-ferry', ...(await probeTransit(page)) })
await shot(page, '02-ferry-idle-no-flag')

// 3: kite 3→4
await page.close()
page = await fresh(browser)
await bootTransit(page, 3, 4)
push({ kind: 'probe-kite', ...(await probeTransit(page)) })
await shot(page, '03-kite-pupu-rear-window')

// 4: stage 7 tip — new browser so WebGL backbuffer isn't stuck on boot after transit reloads
await page.close()
await browser.close()
browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})
page = await fresh(browser)
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  g.registry.set('playMode', '1p')
  g.registry.set('soloCast', 'boy')
  g.registry.set('difficulty', 'normal')
  g.registry.set('stageNo', 7)
  // Skip C1 picnic / story stills that can cover tips.
  g.registry.set('sake-skip-story', '1')
  for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
  g.scene.start('play')
})
await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, { timeout: 25000 })
// Mash through any remaining dialogue, then Escape.
for (let i = 0; i < 25; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
}
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
// Soft-clear overlays only — do NOT destroy deep containers (that can remount boot).
await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  const s = g.scene.getScene('play')
  for (const sc of g.scene.getScenes(true)) {
    const k = sc.scene.key
    if (k !== 'play' && k !== 'boot' && k !== 'hud' && k !== 'ui') {
      try {
        g.scene.stop(k)
      } catch {}
    }
  }
  try {
    s.storyIntro?.destroy?.()
  } catch {}
  s.storyIntro = null
  for (const c of [...(s.children?.list ?? [])]) {
    try {
      const t = String(c.text ?? '')
      if (/跳過|略過/.test(t)) c.setVisible(false)
    } catch {}
  }
  s.physics?.resume?.()
  s.time.paused = false
  s.started = true
})
await page.waitForTimeout(400)
const tipProbe = await page.evaluate(() => {
  const g = window.__SAKE_GAME__
  const s = g.scene.getScene('play')
  if (!s) return { ok: false, reason: 'no-play' }
  s.physics?.resume?.()
  s.time.paused = false
  s.started = true
  const cam = s.cameras.main
  try {
    cam.stopFollow()
  } catch {}
  try {
    cam.stopFollow()
  } catch {}
  if (s.boy) {
    s.boy.x = 260
    s.boy.y = 286
    s.boy.body?.reset?.(260, 286)
  }
  cam.setScroll(0, 0)
  try {
    s.clampLevelTipsInView?.()
  } catch {}
  const sign = s.children.list.find(
    (c) => c?.type === 'Text' && /企穩先打|輸送帶推住/.test(String(c.text ?? '')),
  )
  const tip = sign
  const ox = tip?.originX ?? 0.5
  const left = tip ? tip.x - ox * tip.width : null
  const right = tip ? tip.x + (1 - ox) * tip.width : null
  const loading = g.scene.isActive('boot') || g.scene.isVisible('boot')
  return {
    tipText: tip?.text ?? null,
    tipX: tip?.x ?? null,
    width: tip?.width ?? null,
    originX: ox,
    scrollX: cam.scrollX,
    left,
    right,
    ok: !!(tip && !loading && left >= cam.scrollX + 4 && right <= cam.scrollX + 640 - 4),
    stageNo: s.stageNo,
    loading,
    activeScenes: g.scene.getScenes(true).map((sc) => sc.scene.key),
  }
})
push({ kind: 'probe-s7-tip', ...tipProbe })
// Settle: stop follow again, wait until tip math says on-screen and boot is gone.
for (let i = 0; i < 30; i++) {
  const ready = await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    if (!g?.scene?.isActive('play') || g.scene.isActive('boot')) return false
    const s = g.scene.getScene('play')
    try {
      s.cameras.main.stopFollow()
    } catch {}
    s.cameras.main.setScroll(0, 0)
    try {
      s.clampLevelTipsInView?.()
    } catch {}
    const tip = s.children.list.find((c) => /企穩先打|輸送帶推住/.test(String(c.text ?? '')))
    if (!tip) return false
    const left = tip.x - tip.originX * tip.width
    return left >= 4
  })
  await page.waitForTimeout(100)
  if (ready && i >= 8) break
}
await page.waitForTimeout(600)
await page.evaluate(() => {
  const s = window.__SAKE_GAME__.scene.getScene('play')
  try {
    s.cameras.main.stopFollow()
  } catch {}
  s.cameras.main.setScroll(0, 0)
  if (s.boy) {
    s.boy.x = 260
    s.boy.y = 286
    s.boy.body?.reset?.(260, 286)
  }
  try {
    s.clampLevelTipsInView?.()
  } catch {}
})
await page.waitForTimeout(200)
await shot(page, '04-stage7-tip-onscreen')

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'results.json'), path.join(ART, 'results.json'))
await browser.close()
console.log('DONE', OUT)
