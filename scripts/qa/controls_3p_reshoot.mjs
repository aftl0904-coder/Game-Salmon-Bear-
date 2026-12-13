/**
 * controls-3p-1 acceptance fix: re-screenshot all 23 party tutorials (phone + desktop).
 * Confirms no title/header overlap and demo chip stays inside the demo frame.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:48294/'
const OUT = path.join(ROOT, 'docs/qa-controls-3p')
const ART = '/opt/cursor/artifacts/controls-3p'
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const controls = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/minigame-controls.json'), 'utf8'))
const GAMES = controls.games

const ENTRY = {
  gacha: { kind: 'gacha' },
  claw: { kind: 'claw' },
  'stall-claw': { kind: 'stall', stage: 9 },
  'bike-cage-chase': { kind: 'bike', to: 7 },
  'bike-ride': { kind: 'bike', to: 2 },
  'stall-flag': { kind: 'stall', stage: 1 },
  'stall-pour': { kind: 'stall', stage: 2 },
  'stall-lantern': { kind: 'stall', stage: 3 },
  'stall-tilt': { kind: 'stall', stage: 4 },
  'stall-sashimi': { kind: 'stall', stage: 5 },
  'stall-goldfish': { kind: 'stall', stage: 6 },
  'stall-memory': { kind: 'stall', stage: 7 },
  'stall-recipe': { kind: 'stall', stage: 8 },
  'stall-shake': { kind: 'stall', stage: 10 },
  'stall-timing': { kind: 'stall', stage: 2, forceGame: 'timing' },
  'transit-bike-climb': { kind: 'transit', from: 1, to: 2 },
  'transit-umbrella': { kind: 'transit', from: 2, to: 3, auto: true },
  'transit-kite': { kind: 'transit', from: 3, to: 4, auto: true },
  'transit-ferry': { kind: 'transit', from: 4, to: 5, auto: true },
  'transit-memory-pics': { kind: 'transit', from: 5, to: 6 },
  'transit-stealth': { kind: 'transit', from: 7, to: 8, auto: true },
  'transit-coffee-tray': { kind: 'transit', from: 8, to: 9, auto: true },
  'transit-photo': { kind: 'transit', from: 9, to: 10 },
}

const push = (r) => console.log(JSON.stringify(r))

async function shot(page, id) {
  const p = path.join(OUT, 'shots', `${id}.png`)
  const canvas = page.locator('#game-root canvas').first()
  if (await canvas.count()) await canvas.screenshot({ path: p, type: 'png' })
  else await page.screenshot({ path: p, type: 'png' })
  try {
    fs.copyFileSync(p, path.join(ART, `${id}.png`))
  } catch {
    /* */
  }
  return p
}

async function waitBoot(page) {
  await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 180000 })
  await page.waitForTimeout(600)
}

async function findText(page, needle) {
  return page.evaluate((needle) => {
    const g = window.__SAKE_GAME__
    let hit = null
    const walk = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.visible !== false && String(c.text || '').includes(needle)) {
          hit = { x: c.x, y: c.y, text: String(c.text), w: c.width, h: c.height }
        }
        if (c?.list) walk(c.list)
      }
    }
    for (const s of g.scene.getScenes(true)) walk(s.children?.list)
    return hit
  }, needle)
}

/** Layout probe: 「操作」above headers; demo chip text inside its rect. */
async function probeLayout(page) {
  return page.evaluate(() => {
    const g = window.__SAKE_GAME__
    const texts = []
    const rects = []
    const walk = (objs, parent) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.visible !== false && (c.alpha ?? 1) > 0.2) {
          texts.push({
            t: String(c.text || ''),
            x: c.x,
            y: c.y,
            w: c.width,
            h: c.height,
            top: c.y - c.height * (c.originY ?? 0.5),
            bot: c.y + c.height * (1 - (c.originY ?? 0.5)),
          })
        }
        if (c?.type === 'Rectangle' && c.visible !== false) {
          rects.push({
            x: c.x,
            y: c.y,
            w: Math.abs(c.width ?? c.displayWidth ?? 0),
            h: Math.abs(c.height ?? c.displayHeight ?? 0),
          })
        }
        if (c?.list) walk(c.list, c)
      }
    }
    for (const s of g.scene.getScenes(true)) walk(s.children?.list)
    const op = texts.find((x) => x.t === '操作')
    const heads = texts.filter((x) => /手機|鍵盤|手掣/.test(x.t))
    const finger = texts.find((x) => x.t.includes('撳呢度'))
    // chip = gold-ish rect near finger
    let chipOk = true
    let chipDetail = null
    if (finger) {
      const chipLbl = texts.find(
        (x) =>
          Math.abs(x.y - (finger.y + 28)) < 8 &&
          Math.abs(x.x - finger.x) < 8 &&
          x.t !== finger.t &&
          !x.t.includes('開始') &&
          !x.t.includes('略過'),
      )
      if (chipLbl) {
        const box = rects
          .filter((r) => Math.abs(r.x - chipLbl.x) < 4 && Math.abs(r.y - chipLbl.y) < 4)
          .sort((a, b) => a.w * a.h - b.w * b.h)[0]
        if (box) {
          const left = box.x - box.w / 2
          const right = box.x + box.w / 2
          const tLeft = chipLbl.x - chipLbl.w / 2
          const tRight = chipLbl.x + chipLbl.w / 2
          chipOk = tLeft >= left - 1 && tRight <= right + 1
          chipDetail = { text: chipLbl.t, tLeft, tRight, left, right, chipOk }
        }
      }
    }
    let opGap = null
    let opOk = true
    if (op && heads.length) {
      const headTop = Math.min(...heads.map((h) => h.top))
      opGap = headTop - op.bot
      opOk = opGap >= 6
    }
    return { opGap, opOk, chipOk, chipDetail, hasStart: texts.some((t) => t.t.includes('開始')) }
  })
}

async function enterTutorial(page, entry) {
  await page.evaluate((entry) => {
    const g = window.__SAKE_GAME__
    g.registry.set('playMode', '1p')
    g.registry.set('soloCast', 'boy')
    g.registry.set('difficulty', 'normal')
    g.registry.set('stageNo', entry.stage ?? entry.to ?? entry.from ?? 1)
    g.registry.set('carryCoins', 5)
    localStorage.setItem('sake-kuma-mg-seen-v1', '{}')
    localStorage.setItem('sake-kuma-mg-seen-v2', '{}')
    for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
    if (entry.kind === 'gacha') g.scene.start('gacha')
    else if (entry.kind === 'claw') g.scene.start('claw')
    else if (entry.kind === 'bike') g.scene.start('bike', { to: entry.to })
    else if (entry.kind === 'transit') g.scene.start('transit', { from: entry.from, to: entry.to })
    else g.scene.start('play')
  }, entry)
  await page.waitForTimeout(900)

  if (entry.kind === 'stall') {
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
      timeout: 60000,
    })
    await page.evaluate((entry) => {
      const play = window.__SAKE_GAME__.scene.getScene('play')
      try {
        play.storyIntro?.destroy?.()
      } catch {
        /* */
      }
      play.storyIntro = null
      play.coffeeDone = false
      play.physics?.pause?.()
      play.time.paused = false
      play.started = true
      for (const c of [...(play.children?.list ?? [])]) {
        try {
          if (c?.type !== 'Text' && c?.type !== 'Container') continue
          const d = c.depth ?? 0
          if (d >= 200 && d < 10500) c.destroy?.(true)
        } catch {
          /* */
        }
      }
      if (entry.forceGame) {
        const orig = play.stall.bind(play)
        play.stall = () => ({ ...orig(), game: entry.forceGame })
      }
      void play.runCoffeeStall()
    }, entry)
    await page.waitForTimeout(700)
  }
}

async function runFace(browser, face) {
  const phone = face === 'phone'
  const context = await browser.newContext(
    phone
      ? {
          ...devices['Pixel 7'],
          viewport: { width: 844, height: 390 },
          deviceScaleFactor: 3,
          hasTouch: true,
          isMobile: true,
        }
      : {
          viewport: { width: 1280, height: 720 },
          deviceScaleFactor: 1,
          hasTouch: false,
          isMobile: false,
        },
  )
  const page = await context.newPage()
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitBoot(page)

  const rows = []
  for (const game of GAMES) {
    const entry = ENTRY[game.id]
    if (!entry) {
      rows.push({ id: game.id, face, status: 'SKIP' })
      continue
    }
    try {
      await enterTutorial(page, entry)
      await page.waitForTimeout(500)
      if (entry.auto) {
        const p = await shot(page, `auto-${game.id}__${face}`)
        rows.push({ id: game.id, face, status: 'AUTO', shot: p })
        push(rows[rows.length - 1])
        continue
      }
      for (let i = 0; i < 25; i++) {
        if (await findText(page, '開始')) break
        await page.waitForTimeout(120)
      }
      // Wait a beat so flag demo cycles into a raised-flag pose
      if (game.id === 'stall-flag') await page.waitForTimeout(900)
      const alias = face === 'phone' ? `tut-phone-${game.id}` : `tut-desktop-${game.id}`
      const p1 = await shot(page, `tut-${game.id}__${face}`)
      const p2 = await shot(page, alias)
      const layout = await probeLayout(page)
      const status = layout.hasStart && layout.opOk && layout.chipOk ? 'PASS' : 'FAIL'
      rows.push({ id: game.id, face, status, shot: p1, alias: p2, layout })
      push(rows[rows.length - 1])
    } catch (err) {
      rows.push({ id: game.id, face, status: 'FAIL', error: String(err?.message || err) })
      push(rows[rows.length - 1])
    }
  }
  await context.close()
  return rows
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] })
  const phone = await runFace(browser, 'phone')
  const desktop = await runFace(browser, 'desktop')
  await browser.close()
  const all = [...phone, ...desktop]
  const report = {
    ticket: 'controls-3p-1-accept-fix',
    base: BASE,
    games: GAMES.map((g) => g.id),
    results: all,
  }
  fs.writeFileSync(path.join(OUT, 'RESHOOT.json'), JSON.stringify(report, null, 2))
  const fail = all.filter((r) => r.status === 'FAIL')
  const md = [
    '# controls-3p-1 tutorial reshoot',
    '',
    `| id | phone | desktop |`,
    `|----|-------|---------|`,
    ...GAMES.map((g) => {
      const p = phone.find((x) => x.id === g.id)?.status ?? '?'
      const d = desktop.find((x) => x.id === g.id)?.status ?? '?'
      return `| ${g.id} | ${p} | ${d} |`
    }),
    '',
    `FAIL: ${fail.length}`,
  ].join('\n')
  fs.writeFileSync(path.join(OUT, 'RESHOOT.md'), md)
  console.log(md)
  process.exit(fail.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
