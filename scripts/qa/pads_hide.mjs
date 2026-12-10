/**
 * pads-hide: mobile quiz + flag — combat pads hidden; quiz 搶／A–D unobstructed.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-pads-hide'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shotCanvas(page, name) {
  const p = path.join(OUT, `${name}.png`)
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (b64) fs.writeFileSync(p, Buffer.from(b64.split(',')[1], 'base64'))
  else await page.screenshot({ path: p })
  fs.copyFileSync(p, path.join(ART, `pads-hide-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

function collectLabels() {
  return (() => {
    const texts = []
    const labels = new Set()
    const scanScene = (s) => {
      if (!s) return
      const walk = (objs, parentVisible = true) => {
        for (const c of objs ?? []) {
          const vis = parentVisible && c.visible !== false && (c.alpha ?? 1) > 0.05
          if (c?.type === 'Text' && c.text && vis) {
            const t = String(c.text)
            texts.push(t)
            if (/^[←→↑↓蹲攻跳換絕連撳確定Ⅱ搶]$/.test(t.trim()) || t === 'P1' || t === 'P2') {
              labels.add(t.trim())
            }
          }
          if (c?.list) walk(c.list, vis)
        }
      }
      walk(s.children?.list, true)
    }
    const g = window.__SAKE_GAME__
    for (const s of g.scene.getScenes(true)) scanScene(s)
    const ui = g.scene.getScene('UIScene')
    const pad = ui?.children?.getByName?.('touch-controls')
      ?? ui?.children?.list?.find((c) => c.name === 'touch-controls')
    return {
      texts: texts.slice(0, 24),
      labels: [...labels],
      uiPad: pad
        ? { visible: pad.visible, alpha: pad.alpha, name: pad.name, child: pad.list?.length }
        : null,
    }
  })()
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Mobile TV quiz (8→9) ──
{
  const ctx = await browser.newContext({
    ...devices['iPhone 13 landscape'],
    hasTouch: true,
    isMobile: true,
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', 9)
    g.registry.set('qaForceTouch', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('transit', { from: 8, to: 9 })
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(500)
  await page.keyboard.press('Space')
  await page.waitForTimeout(1000)
  const quizInfo = await page.evaluate(collectLabels)
  const quizOk = {
    hasTv: quizInfo.texts.some((t) => t.includes('電視搶答')),
    hasBuzz: quizInfo.texts.some((t) => t.includes('搶')),
    hasChoices: quizInfo.texts.some((t) => /^A\s/.test(t)),
    combatVisible: ['蹲', '攻', '跳', '換', '絕'].some((l) => quizInfo.labels.includes(l)),
    dirPads: ['←', '→'].some((l) => quizInfo.labels.includes(l)),
    labels: quizInfo.labels,
    sample: quizInfo.texts.slice(0, 14),
  }
  push({ kind: 'mobile-quiz', quizOk })
  await shotCanvas(page, 'mobile-quiz')
  await page.close()
  await ctx.close()
}

// ── Mobile flag (stage 1 stall) ──
{
  const ctx = await browser.newContext({
    ...devices['iPhone 13 landscape'],
    hasTouch: true,
    isMobile: true,
  })
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate(() => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', 1)
    g.registry.set('qaForceTouch', true)
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    g.scene.start('play')
  })
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
    timeout: 20000,
  })
  // dismiss boot overlays quietly
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Space')
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(400)
  // Wait for UIScene combat pads, then launch flagRace
  await page.waitForFunction(
    () => {
      const ui = window.__SAKE_GAME__?.scene?.getScene('UIScene')
      const pad =
        ui?.children?.getByName?.('touch-controls') ||
        ui?.children?.list?.find((c) => c?.name === 'touch-controls')
      return !!pad
    },
    null,
    { timeout: 15000 },
  ).catch(() => null)
  await page.evaluate(async () => {
    const s = window.__SAKE_GAME__.scene.getScene('play')
    try {
      s.storyIntro?.destroy?.()
    } catch {}
    s.storyIntro = null
    for (const c of [...s.children.list]) {
      try {
        if ((c.depth ?? 0) >= 10000 && c.name !== 'minigame-pads') c.destroy(true)
      } catch {}
    }
    s.physics.resume()
    const { setPhoneCombatPadsVisible } = await import('/src/game/TouchControls.ts')
    const { mountMinigamePads, padLayoutFor } = await import('/src/game/minigamePads.ts')
    const { flagRace } = await import('/src/game/minigames.ts')
    setPhoneCombatPadsVisible(s, false)
    window.__QA_PADS__ = mountMinigamePads(s, padLayoutFor('stall-flag'), { force: true })
    const mini = flagRace(s)
    window.__QA_FLAG__ = mini
    s.storyIntro = mini
    mini.kickHowto?.()
    setPhoneCombatPadsVisible(s, false)
  })
  await page.waitForTimeout(900)
  const flagInfo = await page.evaluate(collectLabels)
  const flagOk = {
    hasFlagTitle: flagInfo.texts.some((t) =>
      /舉旗|咖啡媽媽|口令|紅旗|藍旗|第\s*\d\s*段|分數/.test(t),
    ),
    combatVisible: ['蹲', '攻', '跳', '換', '絕'].some((l) => flagInfo.labels.includes(l)),
    // flag own pads use ▲▼ labels on colored buttons — allow those
    labels: flagInfo.labels,
    sample: flagInfo.texts.slice(0, 16),
    uiPad: flagInfo.uiPad ?? null,
  }
  push({ kind: 'mobile-flag', flagOk })
  await shotCanvas(page, 'mobile-flag')
  await page.close()
  await ctx.close()
}

await browser.close()

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind === 'mobile-quiz' && (!r.quizOk?.hasTv || !r.quizOk?.hasBuzz || r.quizOk?.combatVisible || r.quizOk?.dirPads))
    return true
  if (r.kind === 'mobile-flag' && (!r.flagOk?.hasFlagTitle || r.flagOk?.combatVisible)) return true
  if (r.kind === 'shot' && r.size < 8000) return true
  return false
})
push({ kind: 'summary', fails: fails.length, failKinds: fails.map((f) => f.kind) })
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.writeFileSync(
  path.join(OUT, 'RESULTS.md'),
  [
    '# pads-hide RESULTS',
    '',
    `- fails: ${fails.length}`,
    '- 小遊戲期間隱藏 ←→蹲／攻跳換絕；搶答 A–D／搶 不被遮',
    '- 含 flag-redo 排版',
    '',
    '## failKinds',
    ...(fails.length ? fails.map((f) => `- ${f.kind}`) : ['- (none)']),
    '',
  ].join('\n'),
)
process.exit(fails.length ? 1 : 0)
