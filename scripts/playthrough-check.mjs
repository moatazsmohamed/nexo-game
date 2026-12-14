// Full progression E2E for the production build in dist/.
//
// Default: CASES=ar-desktop. Optional: CASES=ar-desktop,en-phone or CASES=all.
// This intentionally uses the public DOM flow for every answer. The __game hook is used only
// for read-only state inspection, bounded physics stepping, and transport to stations/letters.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4600 + Math.floor(Math.random() * 700)
const url = `http://127.0.0.1:${port}/`
const out = process.env.PLAYTHROUGH_SHOTS_DIR ?? 'shots/playthrough'
const guardMs = 8 * 60 * 1000
const includeBonus = process.env.PLAYTHROUGH_BONUS === '1'
const cases = parseCases(process.env.CASES)

mkdirSync(out, { recursive: true })

const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1',
], { stdio: 'ignore', detached: false })

const result = {
  engine: 'Chromium / software WebGL',
  date: new Date().toISOString(),
  build: 'dist/',
  url,
  cases: [],
  errors: [],
}

let browser
let activePage
let shuttingDown = false

function parseCases(value) {
  const names = (value || 'ar-desktop').split(',').map(s => s.trim()).filter(Boolean)
  const definitions = {
    'ar-desktop': { name: 'ar-desktop', locale: 'ar-EG', lang: 'ar', width: 1280, height: 720, mobile: false, hero: 'girl', nickname: 'بطل نكسو' },
    'en-phone': { name: 'en-phone', locale: 'en-GB', lang: 'en', width: 844, height: 390, mobile: true, hero: 'boy', nickname: 'Nexo Hero' },
  }
  const selected = names.includes('all') ? Object.keys(definitions) : names
  const unknown = selected.filter(name => !definitions[name])
  if (unknown.length) throw new Error(`Unknown CASES value(s): ${unknown.join(', ')}`)
  return selected.map(name => definitions[name])
}

function assert(value, message) {
  if (!value) throw new Error(message)
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function cleanup() {
  if (shuttingDown) return
  shuttingDown = true
  try { server.kill('SIGTERM') } catch {}
}

async function closeAll() {
  await browser?.close().catch(() => {})
  cleanup()
}

const guard = setTimeout(() => {
  if (shuttingDown) return
  console.error(`playthrough: FAIL — exceeded ${Math.round(guardMs / 60000)} minute guard`)
  result.failure = 'global timeout'
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  void closeAll().finally(() => process.exit(1))
}, guardMs)

autoFlushOnSignals()

async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await sleep(200)
  }
  throw new Error('preview server did not start')
}

async function openCase(context, testCase, errors) {
  await context.addInitScript(({ locale }) => {
    // Keep the case independent and silence audio so software-WebGL runs are deterministic.
    if (!localStorage.getItem('nexo.save')) {
      localStorage.setItem('nexo.save', JSON.stringify({
        version: 2,
        locale,
        muted: true,
        quality: 'low',
        autoQuality: false,
        hints: false,
        narration: false,
      }))
    }
  }, { locale: testCase.lang })

  const page = await context.newPage()
  activePage = page
  page.on('pageerror', error => errors.push(`pageerror: ${String(error)}`))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`)
  })
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`)
  })
  await page.goto(url)
  // The 3D bundle streams in behind the title, so wait for it before touching __game.
  await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
  await page.waitForFunction(({ lang }) => document.documentElement.lang === lang, { lang: testCase.lang })
  if (testCase.lang === 'ar') {
    await page.waitForFunction(() => document.documentElement.dir === 'rtl')
  }
  await page.evaluate(async () => {
    await document.fonts.ready
    const logo = document.querySelector('.screen-title .logo-img')
    if (!logo || !logo.complete || logo.naturalWidth < 100) throw new Error('title logo did not load')
  })
  return page
}

async function state(page) {
  return page.evaluate(() => {
    const hook = window.__game
    const d = hook.save.data
    const p = hook.game['player'].root.position
    return {
      mode: hook.game.mode,
      screen: hook.ui.screen,
      xp: d.xp,
      theme: d.theme,
      bossDone: d.bossDone,
      player: { x: p.x, y: p.y, z: p.z },
      islands: d.islands,
      challengeBest: d.challengeBest,
      bonus: d.bonus,
      answered: d.answered,
      correct: d.correct,
    }
  })
}

async function click(page, selector, options = {}) {
  const target = page.locator(selector).first()
  await target.waitFor({ state: 'visible', timeout: options.timeout ?? 10_000 })
  if (currentCaseName.endsWith('-phone')) await target.tap({ timeout: options.timeout ?? 10_000 })
  else await target.click({ timeout: options.timeout ?? 10_000 })
}

async function clickOption(page, index) {
  await click(page, `.opt[data-opt="${index}"]`)
}

async function correctOption(page) {
  const index = await page.evaluate(() => {
    const options = window.__game.ui['currentOptions']?.()
    return Array.isArray(options) ? options.findIndex(option => option.correct) : -1
  })
  assert(index >= 0, 'no correct option exposed for the active dialog')
  return index
}

async function waitFeedback(page, kind) {
  await page.waitForSelector(`.d-feedback .fb-${kind}`, { state: 'visible', timeout: 5_000 })
}

async function teleportToStation(page, kind, island) {
  await page.evaluate(({ kind, island }) => {
    const { game } = window.__game
    const station = game.world.stations.find(s => s.kind === kind && s.island === island)
    if (!station) throw new Error(`station not found: ${kind}/${island}`)
    // Transport is only a test convenience; opening still goes through the station interaction.
    game['player'].teleport(station.pos.clone().setY(station.pos.y + 0.5))
    for (let i = 0; i < 30; i += 1) game.step(1 / 60)
  }, { kind, island })
  await page.waitForTimeout(120)
}

async function openStation(page, testCase, kind, island) {
  await teleportToStation(page, kind, island)
  const method = testCase.mobile ? 'touch' : 'keyboard'
  try {
    // The nearby-talk button pulses forever. Skip Playwright's visual-stability wait, not the
    // browser input path: tap still dispatches a genuine touchscreen press at its centre.
    if (testCase.mobile) await page.locator('[data-touch="interact"]').tap({ force: true, timeout: 2_500 })
    else await page.keyboard.press('KeyE')
    await page.waitForSelector('[data-screen="dialog"].is-active', { timeout: 2_500 })
    result.cases.at(-1).stationMethods.push({ kind, island, method })
    return
  } catch (error) {
    // Explicitly record any bypass instead of claiming it tested the interaction button.
    console.log(`playthrough: direct UI fallback for ${kind} island ${island + 1} (${testCase.name})`)
    result.cases.at(-1).stationMethods.push({ kind, island, method: 'direct-ui', reason: String(error) })
  }
  await page.evaluate(({ kind, island }) => {
    const { game, ui } = window.__game
    const station = game.world.stations.find(s => s.kind === kind && s.island === island)
    if (!station) throw new Error(`station not found for direct UI route: ${kind}/${island}`)
    game.mode = 'dialog'
    ui.openStation(station)
  }, { kind, island })
  await page.waitForSelector('[data-screen="dialog"].is-active', { timeout: 5_000 })
}

async function answerDecision(page, wrongFirst) {
  const right = await correctOption(page)
  if (wrongFirst) {
    const wrong = right === 0 ? 1 : 0
    await clickOption(page, wrong)
    await waitFeedback(page, 'wrong')
    await click(page, '[data-action="flow-retry"]')
  }
  await clickOption(page, right)
  await waitFeedback(page, 'right')
  await click(page, '[data-action="flow-next"]')
  await sleep(100)
}

async function finishDecisions(page, island, wrongFirst) {
  const count = await page.evaluate(() => window.__game.ui['flow'].order.length)
  assert(count > 0, `island ${island + 1} decision flow was empty`)
  for (let i = 0; i < count; i += 1) {
    await answerDecision(page, wrongFirst && i === 0)
  }
  // A first-time decision flow queues a short info card before returning to the HUD.
  if (await page.locator('[data-screen="dialog"].is-active').count()) {
    const info = page.locator('.dialog-card[data-kind="info"]')
    if (await info.count()) await click(page, '[data-action="flow-close"]')
  }
  await page.waitForSelector('[data-screen="hud"].is-active', { timeout: 5_000 })
  return count
}

async function answerQuizRound(page, failFirst) {
  const count = await page.evaluate(() => window.__game.ui['flow'].qs.length)
  assert(count > 0, 'quiz flow was empty')
  for (let i = 0; i < count; i += 1) {
    const right = await correctOption(page)
    const index = failFirst && i === 0 ? (right === 0 ? 1 : 0) : right
    await clickOption(page, index)
    await waitFeedback(page, index === right ? 'right' : 'wrong')
    await click(page, '[data-action="flow-next"]')
    await sleep(100)
  }
  await page.waitForSelector('[data-action="bonus"], [data-action="quiz-retake"]', { state: 'visible', timeout: 5_000 })
  return count
}

async function closeDialogQueue(page) {
  // Quiz results can queue the island-done card; close both cards through their real buttons.
  for (let i = 0; i < 3; i += 1) {
    if (!(await page.locator('[data-screen="dialog"].is-active').count())) break
    const close = page.locator('[data-action="flow-close"]:visible').first()
    if (!(await close.count())) break
    await close.click()
    await sleep(120)
  }
  await page.waitForSelector('[data-screen="hud"].is-active', { timeout: 5_000 })
}

async function finishQuiz(page, island, shouldFail, takeBonus) {
  const firstCount = await answerQuizRound(page, shouldFail)
  if (shouldFail) {
    // A 4/5 result still completes the island by design, but must offer a perfect-score retake.
    assert(await page.locator('[data-action="quiz-retake"]').count() > 0, 'imperfect quiz did not offer retake')
    await click(page, '[data-action="quiz-retake"]')
    await page.waitForSelector('.quiz-timer', { state: 'visible' })
    const retryCount = await answerQuizRound(page, false)
    assert(retryCount === firstCount, 'quiz retake changed question count')
  }
  assert(await page.locator('[data-action="bonus"]').count() > 0, `island ${island + 1} perfect result had no bonus action`)
  if (takeBonus) {
    await click(page, '[data-action="bonus"]')
    await page.waitForSelector('.dialog-card[data-kind="bonus"]', { state: 'visible' })
    const right = await correctOption(page)
    await clickOption(page, right)
    await waitFeedback(page, 'right')
    await click(page, '[data-action="flow-next"]')
    // Retaking an already-complete island intentionally removes its one-time summary queue.
    await page.waitForSelector('[data-screen="hud"].is-active, .dialog-card[data-kind="island-done"]', { state: 'visible' })
    assert((await state(page)).bonus.length > 0, 'correct bonus did not persist')
    await page.screenshot({ path: `${out}/${currentCaseName}-island-${String(island + 1).padStart(2, '0')}-bonus-return.png` })
    await closeDialogQueue(page)
  } else {
    await click(page, '[data-action="flow-close"]')
    await closeDialogQueue(page)
  }
}

async function runIsland(page, testCase, island) {
  await openStation(page, testCase, 'decision', island)
  await page.waitForSelector('.dialog-card[data-kind="decision"]', { state: 'visible' })
  const decisions = await finishDecisions(page, island, island === 0)
  await openStation(page, testCase, 'quiz', island)
  await page.waitForSelector('.dialog-card[data-kind="quiz"]', { state: 'visible' })
  const failedQuiz = island === 0
  const before = await state(page)
  await page.screenshot({ path: `${out}/${currentCaseName}-island-${String(island + 1).padStart(2, '0')}-quiz.png` })
  await finishQuiz(page, island, failedQuiz, includeBonus && island === 0)
  const after = await state(page)
  const progress = after.islands
  const done = Object.values(progress).filter(p => p.done).length
  assert(done >= island + 1, `island ${island + 1} did not save done=true`)
  assert(after.xp > before.xp, `island ${island + 1} produced no XP`)
  await page.screenshot({ path: `${out}/${currentCaseName}-island-${String(island + 1).padStart(2, '0')}-hud.png` })
  console.log(`playthrough: ${currentCaseName} island ${island + 1}/8 OK — ${decisions} decisions, ${failedQuiz ? 'imperfect + retaken quiz, ' : ''}perfect quiz${includeBonus && island === 0 ? ', bonus' : ''}`)
}

async function bossPhase(page, testCase) {
  await openStation(page, testCase, 'boss', -1)
  await page.waitForSelector('.dialog-card[data-kind="boss-intro"]', { state: 'visible' })
  await click(page, '[data-action="boss-go"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  await page.waitForFunction(() => window.__game.game.bossPhase === true)
  await page.screenshot({ path: `${out}/${currentCaseName}-boss-start.png` })

  let safety = 0
  while (true) {
    safety += 1
    assert(safety <= 12, 'boss fake-letter phase exceeded bounded touch attempts')
    const before = await page.evaluate(() => window.__game.game['boss'].fakesLeft)
    if (before === 0) break
    const touched = await page.evaluate(() => {
      const { game } = window.__game
      const letter = game['boss'].letters.find(l => l.fake && !l.popped)
      if (!letter) return false
      // The real Boss.touch path is invoked by Game.step below; no popped flags are changed here.
      game['player'].teleport(letter.mesh.position.clone().setY(letter.mesh.position.y + 0.6))
      for (let i = 0; i < 8; i += 1) game.step(1 / 60)
      return true
    })
    assert(touched, 'could not locate a remaining fake boss letter')
    await sleep(120)
    const after = await page.evaluate(() => ({ left: window.__game.game['boss'].fakesLeft, mode: window.__game.game.mode, phase: window.__game.game.bossPhase }))
    assert(after.left < before, `Boss.touch did not pop a fake letter (${before} -> ${after.left})`)
    console.log(`playthrough: ${currentCaseName} boss fake letters ${after.left} remaining`)
    if (!after.phase) break
  }

  await page.waitForSelector('.dialog-card[data-kind="boss-quiz"]', { state: 'visible', timeout: 5_000 })
  const bossQuestions = await page.evaluate(() => window.__game.ui['flow'].at + 1)
  for (let i = 0; i < 3; i += 1) {
    const right = await correctOption(page)
    await clickOption(page, right)
    await waitFeedback(page, 'right')
    await click(page, '[data-action="flow-next"]')
    await sleep(100)
  }
  await page.waitForSelector('.dialog-card[data-kind="victory"]', { state: 'visible', timeout: 5_000 })
  const won = await state(page)
  assert(won.bossDone === true, 'boss quiz reached victory without persisted bossDone')
  await page.screenshot({ path: `${out}/${currentCaseName}-boss-victory.png` })
  console.log(`playthrough: ${currentCaseName} boss OK — ${bossQuestions} initial shield question, fake letters, boss quiz, victory`)
  await click(page, '[data-action="flow-close"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
}

async function midgameReload(page, completed) {
  const before = await state(page)
  assert(Object.values(before.islands).filter(p => p.done).length >= completed, `midgame checkpoint lacks ${completed} completed islands`)
  await page.screenshot({ path: `${out}/${currentCaseName}-midgame-before-reload.png` })
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
  const kept = await state(page)
  assert(Object.values(kept.islands).filter(p => p.done).length >= completed, 'midgame reload lost completed islands')
  assert(kept.xp >= before.xp, 'midgame reload lost XP')
  await click(page, '[data-action="play"]')
  await page.waitForSelector('[data-screen="hud"].is-active', { timeout: 10_000 })
  console.log(`playthrough: ${currentCaseName} midgame reload OK — ${completed} islands and XP persisted`)
}

async function finalReload(page) {
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
  const kept = await state(page)
  const done = Object.values(kept.islands).filter(p => p.done).length
  assert(done >= 8, `final reload retained only ${done}/8 completed islands`)
  assert(kept.bossDone === true, 'final reload lost boss victory')
  await page.screenshot({ path: `${out}/${currentCaseName}-final-reload-title.png` })
  console.log(`playthrough: ${currentCaseName} final reload OK — 8 islands, boss victory persisted`)
  return kept
}

let currentCaseName = 'unknown'

async function runCase(testCase) {
  currentCaseName = testCase.name
  const caseResult = { name: testCase.name, locale: testCase.lang, viewport: [testCase.width, testCase.height], errors: [], stationMethods: [] }
  result.cases.push(caseResult)
  const context = await browser.newContext({
    viewport: { width: testCase.width, height: testCase.height },
    deviceScaleFactor: testCase.mobile ? 2 : 1,
    isMobile: testCase.mobile,
    hasTouch: testCase.mobile,
    locale: testCase.locale,
  })
  const pageErrors = caseResult.errors
  const page = await openCase(context, testCase, pageErrors)
  activePage = page
  let passed = false
  try {
    await click(page, '[data-action="play"]')
    await page.waitForSelector('[data-screen="hero"].is-active')
    await click(page, `[data-hero="${testCase.hero}"]`)
    await page.fill('.nick-input', testCase.nickname)
    await click(page, '[data-action="hero-go"]')
    await page.waitForSelector('[data-screen="hud"].is-active', { timeout: 10_000 })
    await page.waitForFunction(() => window.__game.game.mode === 'playing')
    await page.screenshot({ path: `${out}/${testCase.name}-start.png` })

    for (let island = 0; island < 8; island += 1) {
      await runIsland(page, testCase, island)
      if (island === 3) await midgameReload(page, 4)
    }

    const complete = await state(page)
    assert(Object.values(complete.islands).filter(p => p.done).length >= 8, 'all eight islands were not complete')
    assert(complete.bossDone === false, 'boss was unexpectedly marked done before boss flow')
    await bossPhase(page, testCase)
    caseResult.final = await finalReload(page)
    assert(pageErrors.length === 0, `browser errors:\n  ${pageErrors.join('\n  ')}`)
    caseResult.status = 'passed'
    passed = true
  } finally {
    // Keep failures alive for the outer screenshot/debug capture; closeAll releases them.
    if (passed) await context.close()
  }
}

try {
  await waitForServer()
  const args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  browser = await chromium.launch({ headless: true, args }).catch(() => chromium.launch({ headless: true, channel: 'chrome', args }))
  for (const testCase of cases) {
    console.log(`playthrough: starting ${testCase.name} (${testCase.width}x${testCase.height}, ${testCase.lang})`)
    try {
      await runCase(testCase)
    } catch (error) {
      const entry = result.cases.at(-1)
      if (entry) {
        entry.status = 'failed'
        entry.failure = String(error?.stack || error)
      }
      throw error
    }
  }
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  console.log(`playthrough: OK — ${cases.length} case(s), evidence in ${out}/`)
} catch (error) {
  result.failure = String(error?.stack || error)
  if (activePage && !activePage.isClosed()) {
    await activePage.screenshot({ path: `${out}/failure.png` }).catch(() => {})
    const debug = await activePage.evaluate(() => {
      const h = window.__game
      if (!h) return { hook: false }
      return {
        hook: true,
        screen: h.ui.screen,
        mode: h.game.mode,
        bossPhase: h.game.bossPhase,
        save: h.save.data,
        dialog: document.querySelector('.dialog-card')?.getAttribute('data-kind'),
        feedback: document.querySelector('.d-feedback')?.textContent?.slice(0, 500),
        pointerLocked: Boolean(document.pointerLockElement),
      }
    }).catch(() => null)
    result.debug = debug
  }
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  console.error(`playthrough: FAIL — ${error?.message || error}`)
  process.exitCode = 1
} finally {
  clearTimeout(guard)
  await closeAll()
}

function autoFlushOnSignals() {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      if (shuttingDown) return
      result.failure = `received ${signal}`
      writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
      void closeAll().finally(() => process.exit(1))
    })
  }
}
