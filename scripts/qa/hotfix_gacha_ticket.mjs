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

async function bootGacha(page, { clearSeen = true } = {}) {
  if (clearSeen) {
    await page.evaluate(() => localStorage.removeItem('sake-kuma-mg-seen-v2'))
  } else {
    await page.evaluate(() =>
      localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true })),
    )
  }
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.remove('forceCharm')
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('gacha')
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('gacha'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(300)
}

async function dismissTutorialKeys(page) {
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(200)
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

function padProbe(page) {
  return page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const pads = s?.children?.list?.find((c) => c?.name === 'minigame-pads')
    const labels = []
    const walk = (objs) => {
      for (const o of objs ?? []) {
        if (o?.type === 'Text' && o.text) labels.push(String(o.text))
        if (o?.list) walk(o.list)
      }
    }
    if (pads?.list) walk(pads.list)
    return {
      phase: s?.phase ?? null,
      focus: s?.charmPick?.focus ?? null,
      hasPick: !!s?.charmPick,
      labels: [...new Set(labels)],
      hasStop: labels.some((t) => /停/.test(t)),
      hasMash: labels.some((t) => /連撳|跳/.test(t)),
      hasPick2:
        labels.includes('←') && labels.includes('→') && labels.some((t) => /確定/.test(t)),
    }
  })
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Mobile pack (844×390) ─────────────────────────────────────────────────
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
  page.on('pageerror', (e) => push({ kind: 'pageerror', text: e.message }))
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 120000 })
  // Wait BootScene charm textures before starting gacha (else pick cards may miss icons).
  await page.waitForFunction(
    () => {
      const g = window.__SAKE_GAME__
      const boot = g?.scene?.getScene?.('boot') ?? g?.scene?.getScenes?.(false)?.[0]
      const tex = g?.textures ?? boot?.textures
      return !!(tex && tex.exists('charm-speed') && tex.exists('charm-omamori'))
    },
    null,
    { timeout: 120000 },
  )

  // 1) Tutorial
  await bootGacha(page, { clearSeen: true })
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
      return texts.some((t) => /對準目標撳停|停！|轉盤轉緊/.test(t))
    },
    null,
    { timeout: 15000 },
  )
  await page.waitForTimeout(800)
  await shot(page, '10-tutorial')

  // 2) Spin 「停！」 pad — dismiss via ▶開始 then tap to start
  const box = await page.locator('canvas').boundingBox()
  const tap = async (gx, gy) => {
    await page.touchscreen.tap(box.x + (box.width * gx) / 640, box.y + (box.height * gy) / 360)
  }
  await tap(240, 312) // ▶開始
  await page.waitForTimeout(500)
  await tap(320, 200) // begin skill
  await page.waitForTimeout(600)
  await page
    .waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'spin', null, {
      timeout: 12000,
    })
    .catch(() => {})
  await page.waitForTimeout(400)
  push({ kind: 'spin-pads', ...(await padProbe(page)) })
  await shot(page, '11-spin-tap1-stop')

  // 3) Gold pick — left highlight
  await bootGacha(page, { clearSeen: false })
  await dismissTutorialKeys(page)
  await forceGrade(page, 3)
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.charmPick, null, {
    timeout: 20000,
  })
  await page.waitForTimeout(400)
  push({ kind: 'pick-left-probe', ...(await padProbe(page)) })
  const pickUi = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    const p = s.charmPick
    const names = new Set([p?.a?.name, p?.b?.name].filter(Boolean))
    const descs = new Set([p?.a?.desc, p?.b?.desc].filter(Boolean))
    const cardH = 168
    // Exactly the charm images inside card containers (must be 2).
    const inCard = []
    for (const cr of p?.cardRoots ?? []) {
      for (const o of cr?.list ?? []) {
        const key = o?.texture?.key != null ? String(o.texture.key) : ''
        if ((o?.type === 'Image' || o?.type === 'Sprite') && key.startsWith('charm-')) {
          inCard.push({
            key,
            displayHeight: Math.round(o.displayHeight ?? o.height ?? 0),
            visible: o.visible !== false,
            alpha: o.alpha ?? 1,
          })
        }
      }
    }
    // Scene-level leftovers (must be none visible).
    const strayCharm = []
    const capsules = []
    const ghosts = []
    const cardSet = new Set(p?.cardRoots ?? [])
    const walkScene = (objs, insideCard) => {
      for (const o of objs ?? []) {
        const inCardNow = insideCard || cardSet.has(o)
        if (o === p?.root) {
          walkScene(o.list, false)
          continue
        }
        if (cardSet.has(o)) {
          walkScene(o.list, true)
          continue
        }
        const key = o?.texture?.key != null ? String(o.texture.key) : ''
        const vis = o.visible !== false && (o.alpha ?? 1) > 0.05
        if (vis && (o?.type === 'Image' || o?.type === 'Sprite') && key.startsWith('charm-') && !inCardNow) {
          strayCharm.push({ key, x: Math.round(o.x), y: Math.round(o.y) })
        }
        if (vis && key === 'gacha-capsules') {
          capsules.push({ x: Math.round(o.x), y: Math.round(o.y), visible: true })
        }
        if (o?.type === 'Text' && o.text && vis && !inCardNow) {
          const t = String(o.text)
          if (names.has(t) || descs.has(t) || [...descs].some((d) => d.length > 4 && t.includes(d))) {
            ghosts.push({ text: t, x: Math.round(o.x), y: Math.round(o.y) })
          }
        }
        if (o?.list) walkScene(o.list, inCardNow)
      }
    }
    walkScene(s.children?.list, false)
    // Also check this.capsule ref.
    if (s.capsule && s.capsule.visible !== false && (s.capsule.alpha ?? 1) > 0.05) {
      capsules.push({ via: 'capsuleRef', visible: true })
    }
    const iconCount = inCard.length
    const iconOk =
      iconCount === 2 &&
      inCard.every((im) => im.displayHeight >= cardH * 0.35 && im.displayHeight <= cardH * 0.55)
    const capsuleOk = capsules.length === 0
    const strayOk = strayCharm.length === 0
    const ghostOk = ghosts.length === 0
    return {
      a: p?.a?.id,
      b: p?.b?.id,
      names: [...names],
      iconCount,
      icons: inCard,
      iconOk,
      strayCharm,
      capsules,
      ghosts,
      ghostOk,
      capsuleOk,
      strayOk,
      ok: iconOk && ghostOk && capsuleOk && strayOk,
    }
  })
  push({ kind: 'pick-ui-assert', ...pickUi })
  if (!pickUi.ok) {
    push({ kind: 'FAIL', reason: 'pick-ui-assert', detail: pickUi })
  }
  await shot(page, '12-pick-highlight-left')

  // → then right highlight
  await page.evaluate(() => window.__SAKE_GAME__.scene.getScene('gacha').setCharmFocus(1))
  await page.waitForTimeout(250)
  push({ kind: 'pick-right-probe', ...(await padProbe(page)) })
  await shot(page, '13-pick-highlight-right')

  // Confirm → reveal
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('gacha')
    s.commitCharmPick(s.charmPick.focus)
  })
  await page.waitForFunction(() => window.__SAKE_GAME__.scene.getScene('gacha')?.phase === 'reveal', null, {
    timeout: 8000,
  })
  await page.waitForTimeout(450)
  await shot(page, '14-after-confirm-reveal')

  // 15s auto-pick (shortened timer for evidence)
  await bootGacha(page, { clearSeen: false })
  await dismissTutorialKeys(page)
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

  await bootGacha(page, { clearSeen: false })
  await dismissTutorialKeys(page)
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

  await bootGacha(page, { clearSeen: false })
  await dismissTutorialKeys(page)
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
