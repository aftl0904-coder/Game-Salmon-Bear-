/**
 * hotfix-gacha ticket: full evidence pack (mobile 844×390 + silver/bronze).
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:47651/'
const OUT = 'docs/qa-hotfix-gacha-pick'
const ART = '/opt/cursor/artifacts/hotfix-gacha-pick'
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

async function bootGacha(page) {
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('gacha')
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('gacha'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(300)
}

async function forceGrade(page, good) {
  await page.evaluate(async (g) => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.good = g
    s.total = 3
    s.skipped = false
    s.wheels = []
    s.phase = 'segWait'
    await s.finishSkill(false)
  }, good)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Mobile pack (iPhone landscape ~844×390) ───────────────────────────────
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
    if (t.includes('[gacha-pick]')) push({ kind: 'console', text: t })
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })

  // 1) Tutorial
  await bootGacha(page)
  await page.waitForFunction(
    () => {
      const s = window.__SAKE_GAME__.scene.getScene('gacha')
      const texts = []
      const walk = (objs) => {
        for (const o of objs ?? []) {
          if (o?.type === 'Text' && o.text) texts.push(String(o.text))
          if (o?.list) walk(o.list)
        }
      }
      walk(s?.children?.list)
      return texts.some((t) => /對準目標撳停|停！/.test(t))
    },
    null,
    { timeout: 15000 },
  )
  await page.waitForTimeout(800)
  await shot(page, '10-tutorial')

  // Start tutorial → intro → force into spin for 停！ pad shot
  const box = await page.locator('canvas').boundingBox()
  const tap = async (gx, gy) => {
    await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
  }
  await tap(240, 312) // ▶開始
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    // Skip remaining tutorial if still up
    for (const c of [...(s.children?.list ?? [])]) {
      try {
        if (/開始|略過/.test(String(c.text ?? ''))) c.destroy?.(true)
      } catch {}
    }
    s.inputReadyAt = 0
    s.beginSkill?.()
  })
  await page.waitForTimeout(200)
  // Jump straight to segment spin
  await page.evaluate(async () => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    if (s.phase !== 'spin') {
      s.phase = 'segWait'
      await s.startSegment?.(1)
    }
  })
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'spin', null, {
    timeout: 10000,
  })
  await page.waitForTimeout(300)
  const spinPads = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const pads = s.children.list.find((c) => c?.name === 'minigame-pads')
    const labels = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) labels.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    if (pads?.list) walk(pads.list)
    return { phase: s.phase, labels: [...new Set(labels)] }
  })
  push({ kind: 'spin-pads', ...spinPads })
  await shot(page, '11-spin-tap1-stop')

  // 2) Gold pick — left highlight
  await bootGacha(page)
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(30)
  }
  await forceGrade(page, 3)
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.charmPick, null, {
    timeout: 20000,
  })
  await page.waitForTimeout(400)
  const pickProbe = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const pads = s.children.list.find((c) => c?.name === 'minigame-pads')
    const labels = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) labels.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    if (pads?.list) walk(pads.list)
    return {
      focus: s.charmPick?.focus,
      labels: [...new Set(labels)],
      hasPick2:
        labels.includes('←') && labels.includes('→') && labels.some((t) => /確定/.test(t)),
      hasMash: labels.some((t) => /連撳|跳/.test(t)),
    }
  })
  push({ kind: 'pick-left-probe', ...pickProbe })
  await shot(page, '12-pick-highlight-left')

  // → then right highlight
  await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('gacha').setCharmFocus(1))
  await page.waitForTimeout(200)
  push({
    kind: 'pick-right-probe',
    focus: await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('gacha').charmPick?.focus),
  })
  await shot(page, '13-pick-highlight-right')

  // Confirm → reveal / toward game
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.commitCharmPick(s.charmPick.focus)
  })
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal', null, {
    timeout: 8000,
  })
  await page.waitForTimeout(400)
  await shot(page, '14-after-confirm-reveal')

  // 15s auto-pick evidence (shorten timer)
  await bootGacha(page)
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(30)
  }
  await forceGrade(page, 3)
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.charmPick, null, {
    timeout: 20000,
  })
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const p = s.charmPick
    p.autoTimer?.remove(false)
    p.autoTimer = s.time.delayedCall(1200, () => {
      if (s.phase === 'charm' && s.charmPick) s.commitCharmPick(0)
    })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal', null, {
    timeout: 8000,
  })
  await page.waitForTimeout(350)
  await shot(page, '15-auto-pick-left')

  await ctx.close()
}

// ── Silver / bronze ───────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 3 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })

  await bootGacha(page)
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(30)
  }
  await forceGrade(page, 2)
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal', null, {
    timeout: 20000,
  })
  const silver = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    return { phase: s.phase, grade: s.lastGrade, hasPick: !!s.charmPick }
  })
  push({ kind: 'silver', ...silver, ok: silver.grade === 'silver' && !silver.hasPick })
  await shot(page, '16-silver-reveal')

  await bootGacha(page)
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(30)
  }
  await forceGrade(page, 0)
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal', null, {
    timeout: 20000,
  })
  const bronze = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    return { phase: s.phase, grade: s.lastGrade, hasPick: !!s.charmPick }
  })
  push({ kind: 'bronze', ...bronze, ok: bronze.grade === 'bronze' && !bronze.hasPick })
  await shot(page, '17-bronze-reveal')

  await page.close()
}

fs.writeFileSync(path.join(OUT, 'ticket-results.json'), JSON.stringify(log, null, 2))
fs.copyFileSync(path.join(OUT, 'ticket-results.json'), path.join(ART, 'ticket-results.json'))
await browser.close()
console.log('DONE', OUT)
