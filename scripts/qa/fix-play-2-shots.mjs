/**
 * fix-play-2 evidence: 20 tutorial pages (mobile), bike/pour/flag playframes,
 * and queen phase stills if the play scene boots.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const OUT = process.env.QA_OUT || path.join(ROOT, 'docs/qa-fix-play-2')
const BASE = process.env.QA_BASE || 'http://127.0.0.1:47692/'
fs.mkdirSync(OUT, { recursive: true })
fs.mkdirSync(path.join(OUT, 'tutorials'), { recursive: true })
fs.mkdirSync(path.join(OUT, 'art'), { recursive: true })
fs.mkdirSync(path.join(OUT, 'queen'), { recursive: true })

const TUTORIALS = [
  { id: 'gacha', pages: [{ title: '扭蛋・停轉盤', lines: ['轉盤轉緊撳停'], tip: '手機撳畫面' }] },
  { id: 'stall-flag', pages: [{ title: '舉旗大賽', lines: ['跟指令舉紅或藍旗'], tip: '←紅 →藍' }] },
  { id: 'transit-bike-climb', pages: [{ title: '單車上斜', lines: ['連撳踩單車上斜'], tip: '連撳' }] },
  { id: 'stall-pour', pages: [{ title: '倒雞蛋仔漿', lines: ['倒漿到線就停'], tip: '撳住倒' }] },
  { id: 'transit-umbrella', pages: [{ title: '撐傘送熊', lines: ['左右走收雨點'], tip: '←→' }] },
  { id: 'stall-lantern', pages: [{ title: '夜市揀燈籠', lines: ['記住熄燈再打著'], tip: '揀＋確定' }] },
  { id: 'transit-kite', pages: [{ title: '放風箏', lines: ['控風箏躲雀仔'], tip: '上下' }] },
  { id: 'stall-tilt', pages: [{ title: '傾斜入窿', lines: ['傾斜入綠色窿'], tip: '方向' }] },
  { id: 'transit-ferry', pages: [{ title: '過海渡輪', lines: ['撳掣過海避浪'], tip: '左右跳' }] },
  { id: 'stall-sashimi', pages: [{ title: '切刺身', lines: ['標記到中線落刀'], tip: '確定' }] },
  { id: 'transit-memory-pics', pages: [{ title: '配對圖卡', lines: ['翻牌配對相同圖'], tip: '揀翻' }] },
  { id: 'stall-goldfish', pages: [{ title: '撈金魚', lines: ['撈金魚入網'], tip: '移網撈' }] },
  { id: 'bike-cage-chase', pages: [{ title: '追籠車', lines: ['踩單車換線追籠'], tip: '換線踩' }] },
  { id: 'stall-memory', pages: [{ title: '記貨單', lines: ['記籠入邊隻再配'], tip: '十字' }] },
  { id: 'transit-stealth', pages: [{ title: '潛行', lines: ['躲探照燈偷過'], tip: '郁匿' }] },
  { id: 'stall-recipe', pages: [{ title: '配方配對', lines: ['符號放入空位'], tip: '揀放' }] },
  { id: 'transit-coffee-tray', pages: [{ title: '托盤咖啡', lines: ['托盤唔好瀉咖啡'], tip: '平衡' }] },
  { id: 'claw', pages: [{ title: '抓抓機', lines: ['移爪落落夾公仔'], tip: '左右落爪' }] },
  { id: 'transit-photo', pages: [{ title: '影相', lines: ['對準影相'], tip: '移鏡影' }] },
  { id: 'stall-shake', pages: [{ title: '搖勻蜜糖', lines: ['左右搖勻蜜糖'], tip: '連撳' }] },
]

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

async function shot(page, file) {
  const canvas = page.locator('#game-root canvas').first()
  try {
    if (await canvas.isVisible({ timeout: 1500 })) {
      await canvas.screenshot({ path: file, timeout: 8000 })
      return
    }
  } catch {
    /* fall through */
  }
  await page.screenshot({ path: file })
}

const log = []

async function bootPlay(page) {
  await page.evaluate(() => {
    const game = window.__SAKE_GAME__
    game.registry.set('stageNo', 2)
    game.registry.set('playMode', '1p')
    game.registry.set('difficulty', 'normal')
    game.registry.set('soloCast', 'boy')
    for (const s of game.scene.getScenes(true)) game.scene.stop(s.scene.key)
    game.scene.start('play')
  })
  const t0 = Date.now()
  while (Date.now() - t0 < 25000) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(100)
    const ok = await page.evaluate(() => !!window.__SAKE_GAME__?.scene?.isActive('play'))
    if (ok) break
  }
  await page.waitForTimeout(400)
}

try {
  // ── Mobile tutorials (all 20) ──────────────────────────────────────────
  {
    const page = await browser.newPage({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    })
    page.on('pageerror', (e) => console.error('PAGEERROR', e.message))
    await page.addInitScript(() => {
      localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
      localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
      localStorage.setItem('sake-kuma-mg-seen-v1', '{}')
      localStorage.setItem('sake-kuma-mg-seen-v2', '{}')
      document.documentElement.classList.remove('portrait')
    })
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
    await page.waitForTimeout(2000)
    await page.evaluate(() => {
      document.body.classList.remove('portrait')
      const hint = document.getElementById('rotate-hint')
      if (hint) hint.setAttribute('aria-hidden', 'true')
    })
    await bootPlay(page)

    for (const t of TUTORIALS) {
      const file = path.join(OUT, 'tutorials', `${t.id}-mobile.png`)
      try {
        await page.evaluate(async ({ id, pages }) => {
          const s = window.__SAKE_GAME__.scene.getScene('play')
          try {
            s.physics?.pause?.()
          } catch {
            /* */
          }
          if (window.__QA_TUT_END) {
            try {
              window.__QA_TUT_END()
            } catch {
              /* */
            }
            window.__QA_TUT_END = null
          }
          const { showTutorial } = await import('/src/game/minigames.ts')
          const p = showTutorial(s, id, pages)
          window.__QA_TUT = p
          // Keep tutorial open for screenshot — resolve later via Space if needed
          window.__QA_TUT_END = () => {
            /* noop — tutorial ends itself on Start */
          }
        }, t)
        await page.waitForTimeout(700)
        await shot(page, file)
        // Dismiss
        await page.keyboard.press('Space')
        await page.waitForTimeout(200)
        const size = fs.statSync(file).size
        console.log('TUT', t.id, size)
        log.push({ kind: 'tutorial', id: t.id, size, ok: size > 1500, file })
      } catch (e) {
        console.error('TUT FAIL', t.id, e.message)
        log.push({ kind: 'tutorial', id: t.id, ok: false, error: String(e.message) })
        await page.screenshot({ path: file.replace('.png', '-fallback.png') }).catch(() => {})
      }
    }

    // Art: bike / pour / flag play frames
    for (const art of [
      { id: 'bike-climb', mod: 'transit', fn: 'bikeClimbGame' },
      { id: 'pour', mod: 'minigames', fn: 'pourGame' },
      { id: 'flag', mod: 'minigames', fn: 'flagRace' },
    ]) {
      const file = path.join(OUT, 'art', `${art.id}-mobile.png`)
      try {
        await page.evaluate(async ({ mod, fn }) => {
          const s = window.__SAKE_GAME__.scene.getScene('play')
          try {
            s.physics?.pause?.()
          } catch {
            /* */
          }
          if (window.__QA_MINI__?.destroy) {
            try {
              window.__QA_MINI__.destroy()
            } catch {
              /* */
            }
          }
          const url =
            mod === 'transit' ? '/src/game/transitMinigames.ts' : '/src/game/minigames.ts'
          const m = await import(url)
          window.__QA_MINI__ = m[fn](s)
        }, art)
        await page.waitForTimeout(900)
        if (art.id === 'pour') {
          // Hold to show stream
          await page.keyboard.down('Space')
          await page.waitForTimeout(600)
          await page.keyboard.up('Space')
          await page.waitForTimeout(200)
        }
        if (art.id === 'flag') {
          await page.keyboard.press('ArrowLeft')
          await page.waitForTimeout(200)
        }
        if (art.id === 'bike-climb') {
          await page.keyboard.press('ArrowLeft')
          await page.waitForTimeout(100)
          await page.keyboard.press('ArrowRight')
          await page.waitForTimeout(200)
        }
        await shot(page, file)
        const size = fs.statSync(file).size
        console.log('ART', art.id, size)
        log.push({ kind: 'art', id: art.id, size, ok: size > 1500, file })
        await page.evaluate(() => {
          try {
            window.__QA_MINI__?.destroy?.()
          } catch {
            /* */
          }
          window.__QA_MINI__ = null
        })
      } catch (e) {
        console.error('ART FAIL', art.id, e.message)
        log.push({ kind: 'art', id: art.id, ok: false, error: String(e.message) })
      }
    }

    // Also desktop art shots
    await page.close()
  }

  // Desktop art + queen attempt
  {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    })
    await page.addInitScript(() => {
      localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
      localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
      localStorage.setItem('sake-kuma-mg-seen-v2', '{}')
    })
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
    await page.waitForTimeout(2000)
    await bootPlay(page)

    for (const art of [
      { id: 'bike-climb', mod: 'transit', fn: 'bikeClimbGame' },
      { id: 'pour', mod: 'minigames', fn: 'pourGame' },
      { id: 'flag', mod: 'minigames', fn: 'flagRace' },
    ]) {
      const file = path.join(OUT, 'art', `${art.id}-desktop.png`)
      try {
        await page.evaluate(async ({ mod, fn }) => {
          const s = window.__SAKE_GAME__.scene.getScene('play')
          try {
            s.physics?.pause?.()
          } catch {
            /* */
          }
          if (window.__QA_MINI__?.destroy) {
            try {
              window.__QA_MINI__.destroy()
            } catch {
              /* */
            }
          }
          const url =
            mod === 'transit' ? '/src/game/transitMinigames.ts' : '/src/game/minigames.ts'
          const m = await import(url)
          window.__QA_MINI__ = m[fn](s)
        }, art)
        await page.waitForTimeout(800)
        if (art.id === 'pour') {
          await page.keyboard.down('Space')
          await page.waitForTimeout(500)
          await page.keyboard.up('Space')
        }
        if (art.id === 'flag') await page.keyboard.press('ArrowRight')
        await shot(page, file)
        const size = fs.statSync(file).size
        console.log('ART-D', art.id, size)
        log.push({ kind: 'art-desktop', id: art.id, size, ok: size > 1500, file })
        await page.evaluate(() => {
          try {
            window.__QA_MINI__?.destroy?.()
          } catch {
            /* */
          }
        })
      } catch (e) {
        console.error('ART-D FAIL', art.id, e.message)
        log.push({ kind: 'art-desktop', id: art.id, ok: false, error: String(e.message) })
      }
    }

    // Queen phase screenshots: spawn QueenBee directly into play if possible
    try {
      const ok = await page.evaluate(async () => {
        const s = window.__SAKE_GAME__.scene.getScene('play')
        if (!s) return false
        try {
          s.physics?.resume?.()
        } catch {
          /* */
        }
        const { QueenBee } = await import('/src/game/enemies/Stage2Enemies.ts')
        const floorY = typeof s.floorY === 'function' ? s.floorY() : 300
        const hooks = {
          floorY: () => floorY,
          spawnMiniBee: () => undefined,
          spawnEgg: () => undefined,
          spray: () => undefined,
          bossEvent: () => undefined,
        }
        if (window.__QA_QUEEN__) {
          try {
            window.__QA_QUEEN__.destroy?.()
          } catch {
            /* */
          }
        }
        const q = new QueenBee(s, 400, 80, 560, hooks)
        window.__QA_QUEEN__ = q
        s.queen = q
        return true
      })
      if (ok) {
        const phases = [
          { name: 'phase1-hover', hpFrac: 1, wait: 800 },
          { name: 'phase2-half', hpFrac: 0.5, wait: 1200 },
          { name: 'phase3-low', hpFrac: 0.25, wait: 1200 },
        ]
        for (const ph of phases) {
          await page.evaluate(({ hpFrac }) => {
            const q = window.__QA_QUEEN__
            if (!q) return
            q.hp = Math.max(1, Math.floor(q.maxHp * hpFrac))
            if (typeof q.updatePhase === 'function') q.updatePhase()
            // force hover act
            q.act = 'hover'
            q.t = 0
          }, ph)
          // Drive a few ticks by waiting
          await page.waitForTimeout(ph.wait)
          const file = path.join(OUT, 'queen', `${ph.name}.png`)
          await shot(page, file)
          const size = fs.statSync(file).size
          console.log('QUEEN', ph.name, size)
          log.push({ kind: 'queen', id: ph.name, size, ok: size > 1500, file })
        }
      } else {
        log.push({ kind: 'queen', ok: false, error: 'play scene missing' })
      }
    } catch (e) {
      console.error('QUEEN FAIL', e.message)
      log.push({ kind: 'queen', ok: false, error: String(e.message) })
    }

    await page.close()
  }
} finally {
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify({ log, out: OUT }, null, 2))
  // Markdown table for tutorials
  const tuts = log.filter((x) => x.kind === 'tutorial')
  const lines = [
    '# fix-play-2 QA',
    '',
    '## 教學頁（手機）',
    '',
    '| # | id | 結果 | 截圖 |',
    '|---|-----|------|------|',
    ...tuts.map((t, i) => `| ${i + 1} | ${t.id} | ${t.ok ? 'PASS' : 'FAIL'} | tutorials/${t.id}-mobile.png |`),
    '',
    '## 單車／倒漿／舉旗',
    '',
    '| 遊戲 | mobile | desktop |',
    '|------|--------|---------|',
    '| bike-climb | art/bike-climb-mobile.png | art/bike-climb-desktop.png |',
    '| pour | art/pour-mobile.png | art/pour-desktop.png |',
    '| flag | art/flag-mobile.png | art/flag-desktop.png |',
    '',
    '## 女王蜂',
    '',
    '| phase | 檔 |',
    '|-------|----|',
    ...log.filter((x) => x.kind === 'queen').map((x) => `| ${x.id ?? 'n/a'} | ${x.ok ? `queen/${x.id}.png` : x.error} |`),
    '',
  ]
  fs.writeFileSync(path.join(OUT, 'README.md'), lines.join('\n'))
  await browser.close()
}

const failed = log.filter((x) => !x.ok)
console.log(JSON.stringify({ total: log.length, failed: failed.length, out: OUT }, null, 2))
if (failed.length) process.exitCode = 1
