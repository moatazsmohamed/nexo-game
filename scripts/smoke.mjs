// End-to-end smoke: dist/ must already exist (`pnpm build`) and match the source.
// Only travel is accelerated; decisions, quizzes, review and unlocks use the real UI.
// Optional sandbox browser: CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium pnpm smoke
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
mkdirSync(out, { recursive: true })

let server
let browser
const guard = setTimeout(() => fail('timed out'), 300_000)

function cleanup() {
  clearTimeout(guard)
  try { server?.kill('SIGTERM') } catch {}
}
async function fail(msg) {
  console.error(`smoke: FAIL — ${msg}`)
  await browser?.close().catch(() => {})
  cleanup()
  process.exit(1)
}

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    if (server.exitCode !== null) throw new Error(`preview server exited (${server.exitCode})`)
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error('preview server did not start')
}

const screen = (page, name) => page.waitForSelector(`[data-screen="${name}"].is-active[aria-hidden="false"]`)
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` })

async function openGame(context, errors) {
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e)))
  page.on('response', r => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url()}`))
  page.on('requestfailed', r => errors.push(`request failed: ${r.url()} ${r.failure()?.errorText}`))
  await page.goto(url)
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
  await page.evaluate(async () => {
    await document.fonts.ready
    if (document.documentElement.dir !== 'rtl') throw new Error('page is not RTL')
    const family = getComputedStyle(document.querySelector('.boot-label')).fontFamily
    if (!family.includes('Noto Kufi Arabic')) throw new Error(`Unexpected game font: ${family}`)
    const mark = document.querySelector('.logo-img')
    if (!mark || !mark.complete || mark.naturalWidth < 200) throw new Error('NEXO logo image did not load')
  })
  return page
}

const state = page => page.evaluate(() => {
  const { game, save, progress } = window.__game
  const p = game.player.root.position
  return { mode: game.mode, xp: save.data.xp, answered: save.data.answered, correct: save.data.correct,
    pos: { x: p.x, y: p.y, z: p.z }, islands: save.data.islands, bossOpen: progress.bossOpen,
    theme: save.data.theme, playerName: save.data.playerName, hero: save.data.hero }
})

const flow = page => page.evaluate(() => {
  const f = window.__game.ui.flow
  return f ? { kind: f.kind, island: f.island, at: f.at, review: f.review,
    total: f.kind === 'decision' ? f.order.length : f.kind === 'quiz' ? f.qs.length : undefined } : null
})

async function openStation(page, island, kind) {
  await screen(page, 'hud')
  assert.equal((await state(page)).mode, 'playing', 'station travel must begin in playing mode')
  await page.evaluate(({ island, kind }) => {
    const { game } = window.__game
    const st = game.world.stations.find(s => s.kind === kind && s.island === island)
    if (!st) throw new Error(`missing ${kind} station on island ${island}`)
    game.player.teleport(st.pos.clone().setY(st.pos.y + 0.5).add({ x: 1.2, y: 0, z: 0 }))
  }, { island, kind })
  // Wait for simulation, not a fixed frame budget: software WebGL can run slowly.
  await page.waitForFunction(({ island, kind }) => {
    const { game } = window.__game
    return game.near?.island === island && game.near?.kind === kind
      && document.querySelector('.hud-prompt')?.classList.contains('is-active')
  }, { island, kind })
  await page.keyboard.down('KeyE')
  try {
    await screen(page, 'dialog')
  } finally {
    await page.keyboard.up('KeyE')
  }
  assert.equal((await state(page)).mode, 'dialog', 'E did not open a real station dialog')
}

async function answer(page, correct = true) {
  // Resolve anew after retry/next; never assume an option's shuffled position.
  const option = await page.evaluate(correct => {
    const options = window.__game.ui.currentOptions()
    if (!options || options.filter(o => o.correct).length !== 1) throw new Error('invalid answer options')
    const index = options.findIndex(o => o.correct === correct)
    if (index < 0) throw new Error('missing requested answer')
    return { index, text: options[index].text, feedback: options[index].feedback }
  }, correct)
  await page.click(`.opt[data-opt="${option.index}"]`)
  await page.waitForSelector(correct ? '.fb-right' : '.fb-wrong')
  assert.equal((await page.locator('.d-feedback .fb p').first().textContent()).trim(), option.feedback,
    'answer feedback does not match displayed choice')
  return option
}

async function decisions(page, island, { review = false, capture = false } = {}) {
  const start = await flow(page)
  assert.equal(start?.kind, 'decision')
  assert.equal(start.island, island)
  assert.equal(start.review, review)
  assert.ok(start.total > 0, 'empty decision flow')
  const lessons = []
  for (let at = 0; at < start.total; at += 1) {
    const current = await flow(page)
    assert.equal(current?.kind, 'decision')
    assert.equal(current.at, at, 'decision did not advance')
    assert.equal(current.total, start.total)
    const title = (await page.locator('#dialog-title').textContent()).trim()
    if (at === 0) {
      const beforeWrong = await state(page)
      await answer(page, false)
      const afterWrong = await state(page)
      assert.deepEqual(afterWrong.islands, beforeWrong.islands, 'wrong answer changed island progress')
      assert.equal(afterWrong.xp, beforeWrong.xp, 'wrong answer awarded XP')
      assert.equal(afterWrong.answered, beforeWrong.answered + (review ? 0 : 1))
      await page.click('[data-action="flow-retry"]')
      await page.waitForSelector('.opt:not([disabled])')
      assert.equal((await flow(page)).at, at, 'retry skipped a decision')
    }
    const chosen = await answer(page)
    const tip = (await page.locator('.fb-tip').textContent()).replace(/^🦉\s*/, '').trim()
    assert.ok(tip, 'decision has no practical tip')
    lessons.push({ title, tip, ...chosen })
    if (capture && at === 0) await shot(page, review ? '18-permissions-review' : '07-feedback')
    await page.click('[data-action="flow-next"]')
    await page.waitForFunction(({ at, last }) => {
      const f = window.__game.ui.flow
      return last ? f?.kind !== 'decision' : f?.kind === 'decision' && f.at === at + 1 && !f.answered
    }, { at, last: at === start.total - 1 })
  }
  if (!review) {
    assert.equal((await flow(page))?.kind, 'info', 'missing decision completion guidance')
    assert.ok((await page.locator('.d-setup').textContent()).trim(), 'empty completion guidance')
    await page.click('[data-action="flow-close"]')
  }
  await screen(page, 'hud')
  return lessons
}

async function quiz(page, island, capture) {
  const start = await flow(page)
  assert.equal(start?.kind, 'quiz', 'quiz remained locked after decisions')
  assert.equal(start.island, island)
  assert.ok(start.total > 0, 'empty quiz flow')
  await page.waitForSelector('.quiz-timer')
  if (capture) await shot(page, '08-quiz')
  for (let at = 0; at < start.total; at += 1) {
    assert.equal((await flow(page))?.at, at, 'quiz did not advance')
    await answer(page)
    await page.click('[data-action="flow-next"]')
    await page.waitForFunction(({ at, last }) => {
      const f = window.__game.ui.flow
      return last ? f?.kind !== 'quiz' : f?.kind === 'quiz' && f.at === at + 1 && !f.answered
    }, { at, last: at === start.total - 1 })
  }
  await page.waitForSelector('[data-action="bonus"]')
  assert.equal(await page.locator('.big-stars .is-on').count(), start.total, 'quiz result is not perfect')
  if (capture) await shot(page, '09-quiz-result')
  await page.click('[data-action="flow-close"]')
  await page.waitForSelector('.dialog-card[data-kind="island-done"]')
  return start.total
}

try {
  assert.ok(existsSync('dist/index.html'), 'missing dist/index.html; run pnpm build first')
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: false })
  server.on('error', err => { void fail(`preview server: ${err.message}`) })
  await waitForServer()
  const args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH
  browser = executablePath
    ? await chromium.launch({ args, executablePath })
    : await chromium.launch({ args }).catch(() => chromium.launch({ args, channel: 'chrome' }))
  const errors = []
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ar-EG' })
  const page = await openGame(ctx, errors)
  await shot(page, '01-title-story')

  for (const [i, id] of ['paper', 'neon'].entries()) {
    await page.click(`.title-worlds [data-theme-pick="${id}"]`)
    await page.waitForFunction(id => document.body.dataset.theme === id, id)
    await shot(page, `0${2 + i}-title-${id}`)
  }

  await page.click('[data-action="play"]')
  await screen(page, 'hero')
  await page.click('[data-hero="girl"]')
  await page.click('[data-action="hero-go"]')
  assert.equal(await page.locator('.nick-error').isVisible(), true, 'empty nickname was accepted')
  await page.fill('.nick-input', 'صقر نِكسو')
  await shot(page, '04-hero')
  await page.click('[data-action="hero-go"]')
  await screen(page, 'hud')
  const before = await state(page)
  assert.equal(before.xp, 0, 'desktop context is not a new save')
  assert.equal(before.bossOpen, false, 'boss is open in a new save')
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(pos => {
      const p = window.__game.game.player.root.position
      return Math.hypot(p.x - pos.x, p.z - pos.z) >= 2.5
    }, before.pos)
    await page.keyboard.press('Space')
    await page.waitForTimeout(700)
  } finally {
    await page.keyboard.up('KeyW')
  }
  const after = await state(page)
  const moved = Math.hypot(after.pos.x - before.pos.x, after.pos.z - before.pos.z)
  assert.equal(after.mode, 'playing')
  assert.ok(moved >= 2, `player barely moved (${moved.toFixed(2)} m)`)
  await shot(page, '05-hud')
  console.log(`smoke: moved ${moved.toFixed(1)} m`)

  const islands = await page.evaluate(() => [...new Set(window.__game.game.world.stations
    .filter(s => s.kind === 'decision').map(s => s.island))].sort((a, b) => a - b))
  assert.equal(islands.length, 9, 'expected nine islands including Permission Port; rebuild dist if stale')
  let permissionsCounts
  for (const island of islands) {
    const initial = await state(page)
    assert.equal(initial.bossOpen, false, 'boss unlocked before final island completion')
    assert.equal(await page.evaluate(i => window.__game.progress.unlocked(i), island), true)
    // Even the final port's quiz must be locked until all its real decisions are saved.
    await openStation(page, island, 'quiz')
    assert.equal((await flow(page))?.kind, 'info', 'quiz accepted an unfinished island')
    assert.ok((await page.locator('.d-setup').textContent()).trim(), 'quiz lock has no explanation')
    await page.click('[data-action="flow-close"]')
    await openStation(page, island, 'decision')
    if (island === 0) await shot(page, '06-decision')
    if (island === islands.at(-1)) await shot(page, 'permission-port')
    const lessons = await decisions(page, island, { capture: island === 0 })
    const mid = await state(page)
    const changedIds = Object.keys(mid.islands).filter(id =>
      mid.islands[id].decisions.length > (initial.islands[id]?.decisions.length ?? 0))
    assert.equal(changedIds.length, 1, 'decision flow did not save exactly one island')
    const id = changedIds[0]
    assert.equal(mid.islands[id].decisions.length, lessons.length, `${id}: not all decisions saved`)
    assert.equal(new Set(mid.islands[id].decisions).size, lessons.length, `${id}: duplicate decision ids`)
    assert.equal(mid.islands[id].done, false, `${id}: completed before quiz`)
    assert.equal(mid.islands[id].quizBest, -1, `${id}: quiz progress changed during decisions`)
    assert.equal(mid.answered - initial.answered, lessons.length + 1, `${id}: incorrect answer accounting`)
    assert.equal(mid.correct - initial.correct, lessons.length, `${id}: incorrect correct-answer accounting`)
    assert.ok(mid.xp > initial.xp, `${id}: no decision XP`)
    assert.equal(mid.bossOpen, false, 'boss opened before final quiz')

    if (island === islands.at(-1)) {
      assert.equal(id, 'permissions', 'ninth station is not Permission Port')
      assert.equal(lessons.length, 4, 'Permission Port must have four decisions')
      // Reopening a completed mailbox is review, not a second source of XP or statistics.
      await openStation(page, island, 'decision')
      const reviewBefore = await state(page)
      const reviewed = await decisions(page, island, { review: true, capture: true })
      const reviewAfter = await state(page)
      assert.equal(reviewed.length, lessons.length)
      for (const key of ['xp', 'answered', 'correct', 'islands']) {
        assert.deepEqual(reviewAfter[key], reviewBefore[key], `review changed ${key}`)
      }
    }

    await openStation(page, island, 'quiz')
    const quizTotal = await quiz(page, island, island === 0)
    const done = await state(page)
    assert.equal(done.islands[id].quizBest, quizTotal, `${id}: quiz best not saved`)
    assert.equal(done.islands[id].done, true, `${id}: island not completed`)
    assert.equal(done.correct - mid.correct, quizTotal, `${id}: quiz correct count not saved`)
    assert.equal(done.answered - mid.answered, quizTotal, `${id}: quiz answer count not saved`)
    assert.ok(done.xp > mid.xp, `${id}: no quiz/completion XP`)
    const recap = await page.locator('.learn-list li').allTextContents()
    assert.equal(recap.length, lessons.length, `${id}: incomplete recap`)
    assert.ok(recap.every(text => text.trim()), `${id}: empty recap lesson`)
    if (id === 'permissions') {
      assert.equal(quizTotal, 5, 'Permission Port must have five quiz questions')
      for (const [i, lesson] of lessons.entries()) {
        assert.ok([lesson.tip, lesson.text, lesson.feedback].some(text => text && recap[i].includes(text)),
          `Permission Port recap ${i + 1} needs an actionable tip/answer, not only a title`)
      }
      assert.equal(done.bossOpen, true, 'completing Permission Port did not unlock boss')
      permissionsCounts = { decisions: lessons.length, quiz: quizTotal, island }
      await shot(page, 'permission-port')
    } else {
      assert.equal(done.bossOpen, false, `${id}: boss unlocked without Permission Port`)
      assert.equal(await page.evaluate(i => window.__game.progress.unlocked(i + 1), island), true,
        `${id}: next island not unlocked`)
    }
    if (island === 0) await shot(page, '10-island-done')
    await page.click('[data-action="flow-close"]')
    await screen(page, 'hud')
    console.log(`smoke: ${id} — ${lessons.length} decisions, ${quizTotal} quiz answers saved`)
  }
  assert.ok(permissionsCounts, 'Permission Port was not exercised')
  await openStation(page, -1, 'boss')
  assert.equal((await flow(page))?.kind, 'boss-intro', 'unlocked boss station is not accessible')
  await page.waitForSelector('[data-action="boss-go"]')
  await page.click('[data-action="flow-close"]')
  await screen(page, 'hud')

  // Map, settings and guide are navigated through exposed UI rather than forcing UI state.
  // Desktop play locks the pointer to the canvas; Escape opens pause.
  await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await page.click('[data-screen="pause"] [data-action="map"]')
  await screen(page, 'map')
  assert.ok(await page.locator('.neon-route-key').isVisible(), 'neon bridge signals missing from map')
  const nodes = page.locator('.map-list > .map-node:not(.map-boss):not(.map-challenge)')
  assert.equal(await nodes.count(), islands.length, 'map is missing islands')
  assert.equal(await nodes.nth(permissionsCounts.island).evaluate(el => el.classList.contains('is-done')), true,
    'map does not show Permission Port complete')
  assert.equal(await page.locator('.map-boss.is-open').count(), 1, 'map boss is not open')
  await shot(page, '11-map')
  await page.click('[data-screen="map"] [data-action="back"]')
  await screen(page, 'pause')
  await page.click('[data-screen="pause"] [data-action="settings"]')
  await screen(page, 'settings')
  await page.click('.fs-world [data-theme-pick="neon"]')
  await page.waitForFunction(() => document.body.dataset.theme === 'neon')
  await shot(page, '12-settings-neon')
  await page.click('[data-screen="settings"] [data-action="back"]')
  await screen(page, 'pause')
  await page.click('[data-screen="pause"] [data-action="resume"]')
  await screen(page, 'hud')
  await shot(page, '13-hud-neon')
  // Desktop play locks the pointer to the canvas; Escape opens pause.
  await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await page.click('[data-screen="pause"] [data-action="quit"]')
  await screen(page, 'title')
  await page.click('[data-screen="title"] [data-action="guide"]')
  await screen(page, 'guide')
  assert.equal(await page.locator('.guide-lessons > li').count(), islands.length, 'guide is missing island lessons')
  const rows = page.locator('.report-table tbody tr')
  assert.equal(await rows.count(), islands.length, 'guide report is missing islands')
  const cells = await rows.nth(permissionsCounts.island).locator('td').allTextContents()
  const normalized = cells.map(text => text.replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))))
  assert.equal(normalized[1].trim(), `${permissionsCounts.decisions}/${permissionsCounts.decisions}`)
  assert.equal(normalized[2].trim(), `${permissionsCounts.quiz}/${permissionsCounts.quiz}`)
  assert.ok(normalized[3].includes('★★'), 'guide does not show perfect quiz stars')
  await shot(page, '14-guide')

  const saved = await state(page)
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
  const kept = await state(page)
  for (const key of ['xp', 'answered', 'correct', 'islands', 'bossOpen', 'theme', 'hero', 'playerName']) {
    assert.deepEqual(kept[key], saved[key], `reload lost ${key}`)
  }
  assert.equal(kept.theme, 'neon')
  assert.equal(kept.islands.permissions.done, true, 'reload lost Permission Port')
  await page.click('[data-screen="title"] [data-action="play"]')
  await screen(page, 'hud')
  await openStation(page, -1, 'boss')
  assert.equal((await flow(page))?.kind, 'boss-intro', 'boss unlock lost after reload')
  await ctx.close()

  const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, locale: 'ar-EG' })
  const phonePage = await openGame(phone, errors)
  await phonePage.tap('.title-worlds [data-theme-pick="neon"]')
  await phonePage.waitForFunction(() => document.body.dataset.theme === 'neon')
  await shot(phonePage, '15-phone-title')
  assert.equal(await phonePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    true, 'mobile title overflows horizontally; inspect 15-phone-title.png')
  await phonePage.tap('[data-action="play"]')
  await screen(phonePage, 'hero')
  await phonePage.fill('.nick-input', 'نجمة')
  await phonePage.tap('[data-action="hero-go"]')
  await screen(phonePage, 'hud')
  assert.equal((await state(phonePage)).mode, 'playing', 'phone did not start playing')
  await phonePage.waitForTimeout(1200)
  await shot(phonePage, '16-phone-hud')
  await phonePage.tap('[data-action="hud-map"]')
  await screen(phonePage, 'map')
  const key = phonePage.locator('.neon-route-key')
  assert.ok(await key.isVisible(), 'mobile route key is missing')
  assert.equal(await key.locator('b').count(), 2)
  assert.ok(await key.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'route key overflows on mobile')
  await shot(phonePage, '17-neon-phone-map')
  await phone.close()

  if (errors.length) throw new Error(`console/network errors:\n  ${errors.join('\n  ')}`)
  await browser.close()
  cleanup()
  console.log(`smoke: OK — nine islands, Permission Port review/recap, boss unlock and reload; screenshots in ${out}/`)
} catch (err) {
  await fail(err?.message ?? String(err))
}
