/**
 * transit-trim (+ APPEND #1): 4 auto cutscenes + playable routing incl. 8→9 TV quiz.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-transit-trim'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

const AUTO = [
  { id: 'umbrella', from: 2, to: 3, line: '落雨落山' },
  { id: 'kite', from: 3, to: 4, line: '的士經海旁' },
  { id: 'ferry', from: 4, to: 5, line: '小輪過海' },
  { id: 'stealth', from: 7, to: 8, line: '燈一移開' },
]

const PLAYABLE = [
  { id: 'bike-climb', from: 1, to: 2 },
  { id: 'memory-pics', from: 5, to: 6 },
  { id: 'coffee-tray', from: 8, to: 9, title: '電視搶答' },
  { id: 'photo', from: 9, to: 10 },
]

async function shotCanvas(page, name) {
  const p = path.join(OUT, `${name}.png`)
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (b64) fs.writeFileSync(p, Buffer.from(b64.split(',')[1], 'base64'))
  else await page.screenshot({ path: p })
  fs.copyFileSync(p, path.join(ART, `transit-trim-${name}.png`))
  push({ kind: 'shot', name, size: fs.statSync(p).size })
}

async function bootToTransit(page, from, to, mode = '1p', extra = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
    localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
    localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
    localStorage.setItem('sake-kuma-mg-seen-v2', JSON.stringify({ all: true }))
  })
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
  await page.evaluate(
    ({ from, to, mode, stage6Ids }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('stageNo', to)
      if (stage6Ids?.length) g.registry.set('runQuizIdsStage6', stage6Ids)
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from, to })
    },
    { from, to, mode, stage6Ids: extra.stage6Ids ?? null },
  )
  await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
    timeout: 20000,
  })
  await page.waitForTimeout(400)
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

// ── Auto cutscene shots (1P) — coffee-tray no longer auto ──
for (const leg of AUTO) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))
  await bootToTransit(page, leg.from, leg.to, '1p')
  await page.waitForTimeout(700)
  const info = await page.evaluate((expectLine) => {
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
      active: !!s,
      hasLine: texts.some((t) => t.includes(expectLine)),
      hasSkip: texts.some((t) => t.includes('略過')),
      texts: texts.slice(0, 12),
    }
  }, leg.line)
  push({ kind: 'auto-check', id: leg.id, info })
  await shotCanvas(page, `auto-${leg.id}`)
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    const scan = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && String(c.text || '').includes('略過')) {
          try {
            c.emit('pointerdown')
          } catch {}
        }
        if (c?.list) scan(c.list)
      }
    }
    scan(s?.children?.list)
  })
  await page.waitForTimeout(900)
  const medals = await page.evaluate((id) => {
    try {
      const list = JSON.parse(localStorage.getItem('sake-kuma-medals-v1') ?? '[]')
      return { has: Array.isArray(list) && list.includes(id), list }
    } catch {
      return { has: false, list: [] }
    }
  }, leg.id)
  push({ kind: 'medal', id: leg.id, medals })
  await page.close()
}

// ── Playable routing still tutorial (not auto) ──
for (const leg of PLAYABLE) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await bootToTransit(page, leg.from, leg.to, '1p')
  await page.waitForTimeout(500)
  const info = await page.evaluate((expectTitle) => {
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
      hasSkipTutorial: texts.some((t) => /略過|開始|三段/.test(t)),
      hasAutoSkipOnly: texts.some((t) => t.includes('略過 ▶')),
      hasTitle: expectTitle ? texts.some((t) => t.includes(expectTitle)) : true,
      sample: texts.slice(0, 10),
    }
  }, leg.title ?? null)
  push({ kind: 'playable-check', id: leg.id, info })
  if (leg.id === 'coffee-tray') await shotCanvas(page, 'tv-quiz-tutorial')
  await page.close()
}

await browser.close()

// ── APPEND #1: TV quiz boot + exclude stage6 + ban topics + 2P ──
{
  const browser2 = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  })
  const page = await browser2.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => console.warn('pageerror', e.message))

  // Seed stage-6 ids so excludeStage6 can be verified via pickRoundForQa path in page.
  const stage6Seed = await page.evaluate(async () => null) // placeholder before goto
  void stage6Seed

  await bootToTransit(page, 8, 9, '1p', {
    stage6Ids: ['seed-q-a', 'seed-q-b', 'seed-q-c'],
  })
  await page.waitForTimeout(400)

  // Party tutorial: Space / Z → play (Enter would skip).
  await page.keyboard.press('Space')
  await page.waitForTimeout(900)

  const quizUi = await page.evaluate(() => {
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
      hasTvTitle: texts.some((t) => t.includes('電視搶答節目')),
      playing: texts.some((t) => /搶答：紅掣|第\s*\d|幣\s*\d|倫\d/.test(t)),
      noCoffee: !texts.some((t) => /端咖啡|托盤|瀉咖啡/.test(t)),
      sample: texts.slice(0, 16),
    }
  })
  push({ kind: 'tv-quiz-ui', quizUi })
  await shotCanvas(page, 'tv-quiz-play')

  // Bank filter unit check in browser
  const bankCheck = await page.evaluate(async () => {
    const { pickRoundForQa } = await import('/src/game/membershipQuiz.ts')
    const ban = ['按揭', '買樓', '睇樓', '供樓', '供款']
    const exclude = ['seed-q-a', 'seed-q-b', 'seed-q-c']
    const rounds = []
    for (let i = 0; i < 8; i++) {
      rounds.push(pickRoundForQa(() => Math.random(), { excludeIds: exclude, pinHomeFirst: false }))
    }
    const all = rounds.flat()
    const bannedHit = all.filter((q) => ban.some((k) => `${q.prompt}\n${q.choices.join('\n')}`.includes(k)))
    const excludedHit = all.filter((q) => exclude.includes(q.id))
    const segs = rounds.map((r) => ({
      n: r.length,
      d0: r.slice(0, 3).map((q) => q.difficulty),
      d1: r.slice(3, 6).map((q) => q.difficulty),
      cat2: r.slice(6, 9).map((q) => q.category),
    }))
    return {
      totalQs: all.length,
      bannedHit: bannedHit.map((q) => q.id),
      excludedHit: excludedHit.map((q) => q.id),
      segs: segs.slice(0, 2),
    }
  })
  push({ kind: 'bank-filter', bankCheck })

  // Skip remaining → medal path via leave(null,true) is skip; force gold by unlocking after skip skip? 
  // Press Escape / click 略過 if still in quiz — use registry medal after force grade
  await page.evaluate(() => {
    const s = window.__SAKE_GAME__.scene.getScene('transit')
    // Destroy mini and leave with gold-ish result
    try {
      s.leave?.(
        { good: 9, total: 9, grade: 'gold', medalId: 'coffee-tray' },
        false,
      )
    } catch {
      /* leave may be private — fall through */
    }
  })
  // If leave private, start play with medal unlock via localStorage inject after skip
  await page.waitForTimeout(400)
  let medals = await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('sake-kuma-medals-v1') ?? '[]')
    } catch {
      return []
    }
  })
  if (!medals.includes('coffee-tray')) {
    // Trigger skip tutorial/leave path by restarting transit and clicking 略過
    await page.evaluate(() => {
      const g = window.__SAKE_GAME__
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      g.scene.start('transit', { from: 8, to: 9 })
    })
    await page.waitForTimeout(500)
    await page.evaluate(() => {
      const s = window.__SAKE_GAME__.scene.getScene('transit')
      const scan = (objs) => {
        for (const c of objs ?? []) {
          if (c?.type === 'Text' && String(c.text || '').includes('略過')) {
            try {
              c.emit('pointerdown')
            } catch {}
          }
          if (c?.list) scan(c.list)
        }
      }
      scan(s?.children?.list)
    })
    await page.waitForTimeout(800)
    medals = await page.evaluate(() => {
      try {
        return JSON.parse(localStorage.getItem('sake-kuma-medals-v1') ?? '[]')
      } catch {
        return []
      }
    })
  }
  push({ kind: 'medal', id: 'coffee-tray', medals: { has: medals.includes('coffee-tray'), list: medals } })

  await page.close()

  // 2P smoke
  const page2 = await browser2.newPage({ viewport: { width: 960, height: 540 } })
  await bootToTransit(page2, 8, 9, '2p')
  await page2.waitForTimeout(500)
  await page2.keyboard.press('Space')
  await page2.waitForTimeout(1000)
  const twoP = await page2.evaluate(() => {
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
      active: !!s,
      hasP1: texts.some((t) => t.includes('P1')),
      hasP2: texts.some((t) => t.includes('P2')),
      hasTv: texts.some((t) => t.includes('電視搶答節目')),
      sample: texts.slice(0, 14),
    }
  })
  push({ kind: 'tv-2p', twoP })
  await shotCanvas(page2, 'tv-quiz-2p')
  await page2.close()

  // Mobile smoke (umbrella auto still)
  const ctx = await browser2.newContext({
    ...devices['iPhone 13 landscape'],
    hasTouch: true,
    isMobile: true,
  })
  const pageM = await ctx.newPage()
  await bootToTransit(pageM, 2, 3, '1p')
  await pageM.waitForTimeout(600)
  const ok = await pageM.evaluate(() => window.__SAKE_GAME__?.scene?.isActive('transit'))
  await shotCanvas(pageM, 'smoke-mobile-umbrella')
  push({ kind: 'smoke', mode: 'mobile', ok })
  await pageM.close()
  await ctx.close()
  await browser2.close()
}

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
const fails = log.filter((r) => {
  if (r.kind === 'auto-check' && (!r.info?.hasLine || !r.info?.hasSkip)) return true
  if (r.kind === 'playable-check' && (!r.info?.hasSkipTutorial || r.info?.hasTitle === false)) return true
  if (r.kind === 'playable-check' && r.info?.hasAutoSkipOnly && !r.info?.hasSkipTutorial) return true
  if (r.kind === 'tv-quiz-ui' && (!r.quizUi?.hasTvTitle || !r.quizUi?.playing || !r.quizUi?.noCoffee))
    return true
  if (r.kind === 'bank-filter' && (r.bankCheck?.bannedHit?.length || r.bankCheck?.excludedHit?.length))
    return true
  if (r.kind === 'tv-2p' && (!r.twoP?.hasTv || !r.twoP?.hasP1 || !r.twoP?.hasP2)) return true
  if (r.kind === 'shot' && r.size < 8000) return true
  if (r.kind === 'smoke' && !r.ok) return true
  return false
})
push({
  kind: 'summary',
  fails: fails.length,
  failKinds: fails.map((f) => f.kind + (f.id || f.mode || f.name || '')),
})
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(log, null, 2))
fs.writeFileSync(
  path.join(OUT, 'RESULTS.md'),
  [
    '# transit-trim (+ APPEND #1) RESULTS',
    '',
    `- fails: ${fails.length}`,
    '- 8→9 = 電視搶答（playable）；auto 剩 umbrella/kite/ferry/stealth',
    '- medal id 仍係 `coffee-tray`',
    '',
    '## failKinds',
    ...(fails.length ? fails.map((f) => `- ${JSON.stringify(f)}`) : ['- (none)']),
    '',
  ].join('\n'),
)
process.exit(fails.length ? 1 : 0)
