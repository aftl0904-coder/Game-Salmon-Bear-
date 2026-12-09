/**
 * quiz-show: 8→9 電視搶答 — 1P / 2P / mobile evidence screenshots.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-quiz-show'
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
  fs.copyFileSync(p, path.join(ART, `quiz-show-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function bootToTransit(page, mode = '1p', stage6Ids = null) {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate(
    ({ mode, stage6Ids }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', 9)
      if (stage6Ids?.length) g.registry.set('runQuizIdsStage6', stage6Ids)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from: 8, to: 9 })
    },
    { mode, stage6Ids },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(450)
}

async function startQuiz(page) {
  // Party tutorial: Space → play (Enter = skip)
  await page.keyboard.press('Space')
  await page.waitForTimeout(900)
}

function scanTexts() {
  return (() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
    return texts
  })()
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── 1P ──
{
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await bootToTransit(page, '1p', ['seed-a', 'seed-b'])
  await shotCanvas(page, '1p-tutorial')
  await startQuiz(page)
  const info = await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
    return {
      hasTv: texts.some((t) => t.includes('電視搶答節目')),
      playing: texts.some((t) => /搶答：紅掣|第\s*\d|幣\s*\d/.test(t)),
      noCoffee: !texts.some((t) => /端咖啡|托盤|瀉咖啡/.test(t)),
      sample: texts.slice(0, 14),
    }
  })
  push({ kind: '1p', info })
  await shotCanvas(page, '1p-play')
  await page.close()
}

// ── 2P ──
{
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await bootToTransit(page, '2p')
  await startQuiz(page)
  const info = await page.evaluate(() => {
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(window.__SAKE_GAME__.scene.getScene('transit')?.children?.list)
    return {
      hasTv: texts.some((t) => t.includes('電視搶答節目')),
      hasP1: texts.some((t) => t.includes('P1')),
      hasP2: texts.some((t) => t.includes('P2')),
      sample: texts.slice(0, 14),
    }
  })
  push({ kind: '2p', info })
  await shotCanvas(page, '2p-play')
  await page.close()
}

// ── Mobile ──
{
  const ctx = await browser.newContext({
    ...devices['iPhone 13 landscape'],
    hasTouch: true,
    isMobile: true,
  })
  const page = await ctx.newPage()
  await bootToTransit(page, '1p')
  await shotCanvas(page, 'mobile-tutorial')
  // Touch: tap ▶ 開始 rectangle via evaluate emit on text/rect
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const scan = (objs) => {
      for (const c of objs ?? []) {
        const t = String(c?.text || '')
        if (c?.type === 'Text' && t.includes('開始')) {
          try {
            c.emit('pointerdown', { event: { preventDefault() {} }, stopPropagation() {} })
          } catch {}
        }
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
  })
  // Also Space as fallback (some mobile emulators still receive keys)
  await page.keyboard.press('Space')
  await page.waitForTimeout(1000)
  const info = await page.evaluate(() => {
    const texts = []
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.text) texts.push(String(c.text))
        if (c?.list) scan(c.list)
      }
    }
    scan(window.__SAKE_GAME__.scene.getScene('transit')?.children?.list)
    return {
      hasTv: texts.some((t) => t.includes('電視搶答節目')),
      playing: texts.some((t) => /搶答：紅掣|第\s*\d|幣\s*\d/.test(t)),
      sample: texts.slice(0, 14),
    }
  })
  push({ kind: 'mobile', info })
  await shotCanvas(page, 'mobile-play')
  await page.close()
  await ctx.close()
}

// ── Bank filter ──
{
  const page = await browser.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  const bank = await page.evaluate(async () => {
    const { pickRoundForQa } = await import('/src/game/membershipQuiz.ts')
    const ban = ['按揭', '買樓', '睇樓', '供樓', '供款']
    const first = pickRoundForQa(() => 0.37, { pinHomeFirst: false })
    const ids = first.map((q) => q.id)
    const second = pickRoundForQa(() => 0.37, { excludeIds: ids, pinHomeFirst: false })
    const all = [...first, ...second]
    return {
      overlap: second.filter((q) => ids.includes(q.id)).map((q) => q.id),
      banned: all
        .filter((q) => ban.some((k) => `${q.prompt}\n${q.choices.join('\n')}`.includes(k)))
        .map((q) => q.id),
      segs: {
        a: [
          first.slice(0, 3).map((q) => q.difficulty),
          first.slice(3, 6).map((q) => q.difficulty),
          first.slice(6).map((q) => q.category),
        ],
      },
    }
  })
  push({ kind: 'bank', bank })
  await page.close()
}

await browser.close()

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind === '1p' && (!r.info?.hasTv || !r.info?.playing || !r.info?.noCoffee)) return true
  if (r.kind === '2p' && (!r.info?.hasTv || !r.info?.hasP1 || !r.info?.hasP2)) return true
  if (r.kind === 'mobile' && (!r.info?.hasTv || !r.info?.playing)) return true
  if (r.kind === 'bank' && (r.bank?.overlap?.length || r.bank?.banned?.length)) return true
  if (r.kind === 'shot' && r.size < 8000) return true
  return false
})
push({ kind: 'summary', fails: fails.length, failKinds: fails.map((f) => f.kind) })
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.writeFileSync(
  path.join(OUT, 'RESULTS.md'),
  [
    '# quiz-show RESULTS',
    '',
    `- fails: ${fails.length}`,
    '- 8→9 電視搶答節目（playable；medal id `coffee-tray`）',
    '- 1P / 2P / mobile 截圖見本目錄',
    '',
    '## failKinds',
    ...(fails.length ? fails.map((f) => `- ${f.kind}`) : ['- (none)']),
    '',
  ].join('\n'),
)
process.exit(fails.length ? 1 : 0)
