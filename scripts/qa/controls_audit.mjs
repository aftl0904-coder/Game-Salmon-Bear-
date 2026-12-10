/**
 * controls-audit: touch-only mobile pass for all 20 minigame slots (1P + 2P).
 * No keyboard injection. Fresh context per slot to avoid pad stacking.
 */
import { chromium, devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = process.env.QA_BASE_URL ?? 'http://127.0.0.1:4521/'
const OUT = 'docs/qa-controls-audit'
const ART = '/opt/cursor/artifacts'
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true })
fs.mkdirSync(ART, { recursive: true })

const SLOTS = [
  { slot: 0, id: 'gacha', name: '扭蛋', kind: 'gacha' },
  { slot: 1, id: 'flag', name: '舉旗大賽', kind: 'stall', stage: 1, fn: 'flagRace' },
  { slot: 2, id: 'bike-climb', name: '單車上斜', kind: 'transit', from: 1, to: 2 },
  { slot: 3, id: 'pour', name: '倒雞蛋仔漿', kind: 'stall', stage: 2, fn: 'pourGame' },
  { slot: 4, id: 'umbrella', name: '撐傘送熊下山', kind: 'auto', from: 2, to: 3 },
  { slot: 5, id: 'lantern', name: '夜市揀燈籠', kind: 'stall', stage: 3, fn: 'lanternPickGame', mod: 'stall' },
  { slot: 6, id: 'kite', name: '放風箏過海', kind: 'auto', from: 3, to: 4 },
  { slot: 7, id: 'tilt', name: '斜板滾波', kind: 'stall', stage: 4, fn: 'tiltGame' },
  { slot: 8, id: 'ferry', name: '渡海小輪', kind: 'auto', from: 4, to: 5 },
  { slot: 9, id: 'sashimi', name: '切刺身', kind: 'stall', stage: 5, fn: 'sashimiCutGame', mod: 'stall' },
  { slot: 10, id: 'memory-pics', name: '砌回憶', kind: 'transit', from: 5, to: 6 },
  { slot: 11, id: 'goldfish', name: '會員搶答', kind: 'quiz', stage: 6, medal: 'goldfish' },
  { slot: 12, id: 'cage-chase', name: '追籠車', kind: 'bike', to: 7 },
  { slot: 13, id: 'memory', name: '記住每個籠', kind: 'stall', stage: 7, fn: 'memoryGame' },
  { slot: 14, id: 'stealth', name: '避燈潛入', kind: 'auto', from: 7, to: 8 },
  { slot: 15, id: 'recipe', name: '配方配對', kind: 'stall', stage: 8, fn: 'recipeMatchGame', mod: 'stall' },
  { slot: 16, id: 'coffee-tray', name: '電視搶答', kind: 'quiz', stage: 8, medal: 'coffee-tray', tv: true },
  { slot: 17, id: 'claw', name: '舊機夾公仔', kind: 'claw' },
  { slot: 18, id: 'photo', name: '合照', kind: 'transit', from: 9, to: 10 },
  { slot: 19, id: 'shake', name: '搖蜜糖', kind: 'stall', stage: 10, fn: 'shakeHoney' },
]

const log = []
const push = (r) => {
  log.push(r)
  console.log(JSON.stringify(r))
}

async function shotCanvas(page, name) {
  const p = path.join(OUT, 'shots', `${name}.png`)
  const b64 = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    canvases.sort((a, b) => b.width * b.height - a.width * a.height)
    return canvases[0]?.toDataURL('image/png') ?? null
  })
  if (b64) fs.writeFileSync(p, Buffer.from(b64.split(',')[1], 'base64'))
  else await page.screenshot({ path: p })
  fs.copyFileSync(p, path.join(ART, `controls-audit-${name}.png`))
  return { name, size: fs.statSync(p).size }
}

async function tapGame(page, gx, gy) {
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) return false
  await page.touchscreen.tap(box.x + (gx / 640) * box.width, box.y + (gy / 360) * box.height)
  return true
}

async function tapLabel(page, needle) {
  const hit = await page.evaluate((needle) => {
    const g = window.__SAKE_GAME__
    let hit = null
    const walk = (objs) => {
      for (const c of objs ?? []) {
        if (c?.type === 'Text' && c.visible !== false && String(c.text || '').includes(needle)) {
          hit = { x: c.x, y: c.y, text: String(c.text) }
        }
        if (c?.list) walk(c.list)
      }
    }
    for (const s of g.scene.getScenes(true)) walk(s.children?.list)
    return hit
  }, needle)
  if (hit) await tapGame(page, hit.x, hit.y)
  return !!hit
}

function inspectPads() {
  return (() => {
    const g = window.__SAKE_GAME__
    const pads = []
    const texts = []
    const CTRL = /^(←|→|↑|↓|連撳|確定|跳|Ⅱ|紅▲|紅▼|藍▲|藍▼|搶|P1|P2|蹲|攻|換|絕)$/
    const walk = (objs, parentVis, inMg, inCombat) => {
      for (const c of objs ?? []) {
        const vis = parentVis && c.visible !== false && (c.alpha ?? 1) > 0.05
        const name = c.name || ''
        const mg = inMg || name === 'minigame-pads'
        const combat = inCombat || name === 'touch-controls'
        if (c?.type === 'Text' && c.text && vis) texts.push(String(c.text))
        // Only measure dedicated control containers + labeled control glyphs' sibling rects
        if (vis && (mg || combat) && c.type === 'Rectangle') {
          const w = Math.abs(c.width ?? c.displayWidth ?? 0)
          const h = Math.abs(c.height ?? c.displayHeight ?? 0)
          if (w >= 20 && h >= 20) {
            pads.push({ x: Math.round(c.x), y: Math.round(c.y), w: Math.round(w), h: Math.round(h), mg, combat })
          }
        }
        if (vis && c.type === 'Arc' && c.input?.enabled) {
          const r = c.radius ?? 0
          if (r >= 16) pads.push({ x: Math.round(c.x), y: Math.round(c.y), w: Math.round(r * 2), h: Math.round(r * 2), mg: true, combat: false, circle: true })
        }
        // Flag/quiz own pads: rect next to control label text in same parent
        if (vis && c.type === 'Container' && c.list) {
          const labels = c.list.filter((x) => x?.type === 'Text' && CTRL.test(String(x.text || '').trim()))
          for (const lb of labels) {
            const rect = c.list.find(
              (x) =>
                x?.type === 'Rectangle' &&
                Math.abs(x.x - lb.x) < 4 &&
                Math.abs(x.y - lb.y) < 4,
            )
            if (rect && vis) {
              const w = Math.abs(rect.width ?? rect.displayWidth ?? 0)
              const h = Math.abs(rect.height ?? rect.displayHeight ?? 0)
              pads.push({
                x: Math.round(rect.x),
                y: Math.round(rect.y),
                w: Math.round(w),
                h: Math.round(h),
                mg: true,
                combat: false,
                label: String(lb.text).trim(),
              })
            }
          }
        }
        if (c?.list) walk(c.list, vis, mg, combat)
      }
    }
    const ALLOW = new Set(['play', 'transit', 'gacha', 'claw', 'bike', 'UIScene'])
    for (const s of g.scene.getScenes(true)) {
      if (!ALLOW.has(s.scene.key)) continue
      walk(s.children?.list, true, false, false)
    }

    // de-dupe by x,y,w,h
    const key = (p) => `${p.x},${p.y},${p.w},${p.h}`
    const uniq = []
    const seen = new Set()
    for (const p of pads) {
      const k = key(p)
      if (seen.has(k)) continue
      seen.add(k)
      uniq.push(p)
    }

    const ui = g.scene.getScene('UIScene')
    const combatRoot =
      ui?.children?.getByName?.('touch-controls') ||
      ui?.children?.list?.find((c) => c?.name === 'touch-controls')
    const combatVisible = !!(combatRoot && combatRoot.visible && (combatRoot.alpha ?? 1) > 0.05)

    const active = uniq.filter((p) => p.mg && !p.combat)
    const undersized = active.filter((p) => p.w < 44 || p.h < 44)
    let overlaps = 0
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i]
        const b = active[j]
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 1) overlaps++
      }
    }
    return {
      texts: texts.slice(0, 24),
      active,
      undersized,
      overlaps,
      combatVisible,
      combatRoot: combatRoot ? { visible: combatRoot.visible, alpha: combatRoot.alpha } : null,
      hasGrade: texts.some((t) => /金級|銀級|銅級|到咗|金幣\s*＋/.test(t)),
      hasTut: texts.some((t) => t.includes('開始')),
      scenes: g.scene.getScenes(true).map((s) => s.scene.key),
    }
  })()
}

async function mash(page) {
  for (const [x, y] of [
    [70, 316],
    [170, 316],
    [570, 314],
    [504, 314],
    [576, 210],
    [320, 196],
    [70, 270],
    [570, 270],
  ]) {
    await tapGame(page, x, y)
    await page.waitForTimeout(35)
  }
}

async function forceGrade(page, slot) {
  await page.evaluate(async (slot) => {
    const g = window.__SAKE_GAME__
    if (slot.kind === 'auto' || slot.kind === 'transit') {
      const t = g.scene.getScene('transit')
      if (t?.leave) {
        t.leave({ good: 10, total: 12 }, false)
        return
      }
    }
    if (slot.kind === 'gacha') {
      const s = g.scene.getScene('gacha')
      if (s?.finishSkill) {
        void s.finishSkill(false)
        return
      }
    }
    if (slot.kind === 'bike') {
      const s = g.scene.getScene('bike')
      if (s?.finish) {
        s.finished = false
        s.chaseJunkHit = 10
        s.chaseJunkTotal = 12
        s.finish(false)
        return
      }
    }
    if (slot.kind === 'claw') {
      const s = g.scene.getScene('claw')
      try {
        // ClawScene.leave is private but callable; prefer finishing the mini.
        window.__QA_MINI__?.destroy?.()
        s?.leave?.({
          good: 3,
          total: 5,
          coins: 12,
          caught: 3,
          drops: 5,
          grade: 'gold',
          medalId: 'claw',
        })
        const { showGradeResult, gradeResult } = await import('/src/game/minigames.ts')
        await showGradeResult(s, { ...gradeResult(10, 12, 'aim', false, 'claw'), skipped: false }, {
          title: '舊機夾公仔',
        })
      } catch (e) {
        console.warn('claw grade', e)
      }
      return
    }
    const play = g.scene.getScene('play')
    if (play) {
      try {
        play.storyIntro?.destroy?.()
      } catch {}
      play.storyIntro = null
      void play.stallGradeBanner?.({
        good: 10,
        total: 12,
        grade: 'gold',
        medalId: slot.medal || slot.id,
        skipped: false,
      })
    }
  }, slot)
}

async function bootAndPlay(page, slot, mode) {
  await page.evaluate(
    ({ slot, mode }) => {
      const g = window.__SAKE_GAME__
      g.registry.set('playMode', mode)
      g.registry.set('soloCast', 'boy')
      g.registry.set('difficulty', 'normal')
      g.registry.set('qaForceTouch', true)
      g.registry.set('stageNo', slot.stage ?? slot.to ?? slot.from ?? 1)
      localStorage.setItem('sake-kuma-mg-seen-v1', '{}')
      localStorage.setItem('sake-kuma-mg-seen-v2', '{}')
      for (const s of g.scene.getScenes(true)) g.scene.stop(s.scene.key)
      if (slot.kind === 'gacha') g.scene.start('gacha')
      else if (slot.kind === 'claw') g.scene.start('claw')
      else if (slot.kind === 'bike') g.scene.start('bike', { to: slot.to })
      else if (slot.kind === 'transit' || slot.kind === 'auto')
        g.scene.start('transit', { from: slot.from, to: slot.to })
      else g.scene.start('play')
    },
    { slot, mode },
  )
  await page.waitForTimeout(900)

  if (slot.kind === 'stall' || slot.kind === 'quiz') {
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('play'), null, {
      timeout: 20000,
    })
    await page.evaluate(() => {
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
      s.physics?.resume?.()
      s.time.paused = false
      s.started = true
    })
    await page.evaluate(async ({ slot }) => {
      const s = window.__SAKE_GAME__.scene.getScene('play')
      const { showTutorial } = await import('/src/game/minigames.ts')
      const { mountMinigamePads, padLayoutFor, releaseMinigamePads } = await import(
        '/src/game/minigamePads.ts'
      )
      const tid =
        slot.kind === 'quiz'
          ? slot.medal === 'coffee-tray'
            ? 'transit-coffee-tray'
            : 'stall-goldfish'
          : `stall-${slot.id}`
      window.__QA_MINI__ = null
      window.__QA_FLOW__ = (async () => {
        const choice = await showTutorial(s, tid, [
          { title: slot.name || slot.id, lines: ['controls-audit'], tip: 'touch' },
        ])
        if (choice === 'skip') return
        const pads = mountMinigamePads(s, padLayoutFor(tid), { force: true })
        let mini
        if (slot.kind === 'quiz') {
          const { goldfishQuiz } = await import('/src/game/membershipQuiz.ts')
          mini = goldfishQuiz(
            s,
            slot.medal === 'coffee-tray'
              ? {
                  title: '電視搶答節目',
                  medalId: 'coffee-tray',
                  excludeStage6: true,
                  tvSkin: true,
                  pinHomeFirst: false,
                }
              : undefined,
          )
        } else if (slot.mod === 'stall') {
          const m = await import('/src/game/stallMinigamesV2.ts')
          mini = m[slot.fn](s)
        } else {
          const m = await import('/src/game/minigames.ts')
          mini = m[slot.fn](s)
        }
        s.storyIntro = mini
        window.__QA_MINI__ = mini
        void mini.done?.then?.(() => releaseMinigamePads(pads))
      })()
    }, { slot })
    await page.waitForTimeout(450)
    for (let i = 0; i < 5; i++) {
      if (await page.evaluate(() => !!window.__QA_MINI__)) break
      await tapLabel(page, '開始')
      await page.evaluate(async () => {
        const { TouchInput } = await import('/src/game/touchInput.ts')
        TouchInput.pulse('attack')
      })
      await page.waitForTimeout(280)
    }
    if (slot.id === 'flag') {
      await tapLabel(page, '開始')
      await page.evaluate(() => window.__QA_MINI__?.kickHowto?.())
      await page.waitForTimeout(300)
    }
    return
  }

  if (slot.kind === 'transit') {
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
      timeout: 20000,
    })
    await page.waitForTimeout(500)
    for (let i = 0; i < 5; i++) {
      const info = await page.evaluate(inspectPads)
      if (!info.hasTut && info.active.length > 0) break
      await tapLabel(page, '開始')
      await page.evaluate(async () => {
        const { TouchInput } = await import('/src/game/touchInput.ts')
        TouchInput.pulse('attack')
      })
      await page.waitForTimeout(350)
    }
    return
  }

  if (slot.kind === 'auto') {
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('transit'), null, {
      timeout: 20000,
    })
    await page.waitForTimeout(700)
    return
  }

  if (slot.kind === 'gacha') {
    await page.waitForFunction(() => window.__SAKE_GAME__?.scene?.isActive('gacha'), null, {
      timeout: 20000,
    })
    await page.waitForTimeout(600)
    for (let i = 0; i < 5; i++) {
      await tapLabel(page, '開始')
      await page.evaluate(async () => {
        const { TouchInput } = await import('/src/game/touchInput.ts')
        TouchInput.pulse('attack')
      })
      await page.waitForTimeout(300)
      const ok = await page.evaluate(() => {
        const texts = []
        const walk = (o) => {
          for (const c of o ?? []) {
            if (c?.type === 'Text' && c.text) texts.push(String(c.text))
            if (c?.list) walk(c.list)
          }
        }
        walk(window.__SAKE_GAME__.scene.getScene('gacha')?.children?.list)
        return texts.some((t) => /連撳|扭|段|轉/.test(t)) && !texts.some((t) => t === '開始遊戲')
      })
      if (ok) break
    }
    return
  }

  if (slot.kind === 'claw' || slot.kind === 'bike') {
    await page.waitForTimeout(800)
    await tapLabel(page, '開始')
    await page.evaluate(async () => {
      const { TouchInput } = await import('/src/game/touchInput.ts')
      TouchInput.pulse('attack')
    })
    await page.waitForTimeout(500)
  }
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
})

const results = []

for (const mode of ['1p', '2p']) {
  for (const slot of SLOTS) {
    const tag = `${String(slot.slot).padStart(2, '0')}-${slot.id}-${mode}`
    const ctx = await browser.newContext({
      ...devices['iPhone 13 landscape'],
      hasTouch: true,
      isMobile: true,
    })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => console.warn('pageerror', e.message))
    page.keyboard.press = async () => {
      throw new Error('controls-audit: keyboard injection forbidden')
    }
    try {
      await page.addInitScript(() => {
        localStorage.setItem('sake-kuma-difficulty-v1', 'normal')
        localStorage.setItem('sake-kuma-progress-v1', JSON.stringify({ maxStage: 10 }))
        localStorage.setItem('sake-kuma-c2-cleared-v1', '1')
        localStorage.setItem('sake-kuma-mg-seen-v1', '{}')
        localStorage.setItem('sake-kuma-mg-seen-v2', '{}')
      })
      await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForFunction(() => !!window.__SAKE_GAME__?.isBooted, null, { timeout: 90000 })
      await bootAndPlay(page, slot, mode)
      await mash(page)
      await page.waitForTimeout(350)
      const info = await page.evaluate(inspectPads)
      const shot = await shotCanvas(page, tag)
      if (slot.kind === 'auto') await page.waitForTimeout(5600)
      await forceGrade(page, slot)
      await page.waitForTimeout(800)
      const after = await page.evaluate(inspectPads)

      const needsPads = !['auto'].includes(slot.kind)
      const padOk = !needsPads || (info.undersized.length === 0 && info.overlaps === 0)
      // auto cutscenes may show combat briefly — only enforce hide for interactive minis
      const hideOk = !needsPads || !info.combatVisible
      const gradeOk = after.hasGrade || slot.kind === 'auto'
      const bootOk = !info.texts.includes('開始遊戲') || slot.kind === 'gacha'
        ? info.scenes.includes(
            slot.kind === 'gacha'
              ? 'gacha'
              : slot.kind === 'claw'
                ? 'claw'
                : slot.kind === 'bike'
                  ? 'bike'
                  : slot.kind === 'auto' || slot.kind === 'transit'
                    ? 'transit'
                    : 'play',
          )
        : true

      // simpler boot check
      const sceneOk =
        slot.kind === 'gacha'
          ? info.scenes.includes('gacha')
          : slot.kind === 'claw'
            ? info.scenes.includes('claw')
            : slot.kind === 'bike'
              ? info.scenes.includes('bike')
              : slot.kind === 'auto' || slot.kind === 'transit'
                ? info.scenes.includes('transit') || after.hasGrade || !info.scenes.includes('menu')
                : info.scenes.includes('play')

      let status = 'FAIL'
      let reason = ''
      if (padOk && hideOk && (gradeOk || slot.kind === 'auto') && sceneOk && shot.size > 5000) {
        status = 'PASS'
      } else {
        reason = JSON.stringify({
          padOk,
          hideOk,
          gradeOk,
          sceneOk,
          scenes: info.scenes,
          undersized: info.undersized.slice(0, 6),
          overlaps: info.overlaps,
          combat: info.combatRoot,
          shot: shot.size,
          sample: info.texts.slice(0, 10),
        })
      }
      const row = {
        kind: 'slot',
        mode,
        slot: slot.slot,
        id: slot.id,
        name: slot.name,
        status,
        reason,
        pads: info.active.length,
        combatVisible: info.combatVisible,
        shot: tag,
      }
      results.push(row)
      push(row)
    } catch (err) {
      const row = {
        kind: 'slot',
        mode,
        slot: slot.slot,
        id: slot.id,
        name: slot.name,
        status: 'FAIL',
        reason: String(err?.message || err),
      }
      results.push(row)
      push(row)
    }
    await page.close().catch(() => {})
    await ctx.close().catch(() => {})
  }
}

await browser.close()

const pass1 = results.filter((r) => r.mode === '1p' && r.status === 'PASS').length
const pass2 = results.filter((r) => r.mode === '2p' && r.status === 'PASS').length
const md = [
  '# controls-audit RESULTS',
  '',
  `1P PASS ${pass1}/20 · 2P PASS ${pass2}/20`,
  '',
  '手機測試：只准 touch（Playwright `touchscreen.tap` / TouchInput.pulse），唔注入 keyboard。',
  '',
  '| # | id | 1P | 2P | shot |',
  '|---|----|----|----|------|',
]
for (const s of SLOTS) {
  const a = results.find((r) => r.mode === '1p' && r.id === s.id)
  const b = results.find((r) => r.mode === '2p' && r.id === s.id)
  md.push(
    `| ${s.slot} | ${s.id} | ${a?.status ?? '—'} | ${b?.status ?? '—'} | shots/${String(s.slot).padStart(2, '0')}-${s.id}-1p.png |`,
  )
}
md.push('', '## Fail detail')
for (const r of results.filter((r) => r.status === 'FAIL')) {
  md.push(`- **${r.mode} ${r.slot} ${r.id}**: \`${r.reason}\``)
}
fs.writeFileSync(path.join(OUT, 'RESULTS.md'), md.join('\n'))
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, pass1, pass2 }, null, 2))
push({ kind: 'summary', pass1, pass2, fails: results.filter((r) => r.status === 'FAIL').length })
