// End-to-end smoke: dist/ must already exist (`pnpm build`) and match the source.
// Only travel is accelerated; decisions, quizzes, review and unlocks use the real UI.
// Optional sandbox browser: CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium pnpm smoke
// Focused optional activity coverage: SMOKE_SCOPE=themes pnpm smoke (no nine-island replay).
// Touch-only coverage: SMOKE_SCOPE=phone pnpm smoke.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
const themesOnly = process.env.SMOKE_SCOPE === 'themes'
const phoneOnly = process.env.SMOKE_SCOPE === 'phone'
mkdirSync(out, { recursive: true })

let server
let browser
const guard = setTimeout(() => fail('timed out'), 540_000)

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
  // Fresh saves now default to the street district; this harness owns the classic campaign.
  await page.click("[data-screen='title'] [data-adventure-mode='classic']")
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
    theme: save.data.theme, playerName: save.data.playerName, hero: save.data.hero,
    signalLights: save.data.signalLights, badges: save.data.badges, bonus: save.data.bonus,
    bossDone: save.data.bossDone, challengeBest: save.data.challengeBest, leaderboard: save.data.leaderboard,
    deskCases: save.data.deskCases,
    storyLanternDone: save.data.storyLanternDone, paperPostDone: save.data.paperPostDone,
    activityInvariant: Object.fromEntries(Object.entries(save.data).filter(([key]) => key !== 'playSeconds')),
    deskInvariant: Object.fromEntries(Object.entries(save.data)
      .filter(([key]) => key !== 'deskCases' && key !== 'playSeconds')) }
})

const flow = page => page.evaluate(() => {
  const f = window.__game.ui.flow
  return f ? { kind: f.kind, island: f.island, at: f.at, review: f.review,
    total: f.kind === 'decision' ? f.order.length : f.kind === 'quiz' ? f.qs.length : undefined } : null
})

const activate = (page, selector, touch = false) => touch ? page.tap(selector) : page.click(selector)

async function playing(page) {
  await screen(page, 'hud')
  await page.waitForFunction(() => window.__game.game.mode === 'playing')
}

function unchangedProgress(before, after, label) {
  // playSeconds naturally advances while playing; it is not a scored station statistic.
  for (const key of ['xp', 'answered', 'correct', 'islands', 'bossOpen', 'badges', 'bonus',
    'bossDone', 'challengeBest', 'leaderboard']) {
    assert.deepEqual(after[key], before[key], `${label} changed ${key}`)
  }
}

async function dialogFits(page, label) {
  await screen(page, 'dialog')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    `${label}: document overflows horizontally`)
  const card = page.locator('.dialog-card')
  assert.ok(await card.evaluate(el => {
    const r = el.getBoundingClientRect()
    return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1
      && el.scrollWidth <= el.clientWidth + 1
  }), `${label}: dialog is clipped or overflows horizontally`)
  // Scrollable dialogs are intentional. Verify every control can be reached by a real pointer.
  const controls = page.locator('[data-screen="dialog"] button:visible:not([disabled])')
  assert.ok(await controls.count(), `${label}: no visible dialog controls`)
  for (let i = 0; i < await controls.count(); i += 1) {
    const control = controls.nth(i)
    await control.scrollIntoViewIfNeeded()
    assert.ok(await control.evaluate(el => {
      const r = el.getBoundingClientRect()
      const x = r.left + r.width / 2, y = r.top + r.height / 2
      const hit = document.elementFromPoint(x, y)
      return r.width > 0 && r.height > 0 && x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight
        && !!hit && (el === hit || el.contains(hit))
    }), `${label}: control ${i + 1} is clipped or covered`)
  }
}

async function nearStation(page, island, kind) {
  await playing(page)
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
}

async function openStation(page, island, kind, { touch = false } = {}) {
  await nearStation(page, island, kind)
  if (touch) {
    await page.tap('[data-touch="interact"]')
    await screen(page, 'dialog')
  } else {
    await page.keyboard.down('KeyE')
    try {
      await screen(page, 'dialog')
    } finally {
      await page.keyboard.up('KeyE')
    }
  }
  assert.equal((await state(page)).mode, 'dialog', 'E did not open a real station dialog')
}

async function answer(page, correct = true, { touch = false } = {}) {
  // Resolve anew after retry/next; never assume an option's shuffled position.
  const option = await page.evaluate(correct => {
    const options = window.__game.ui.currentOptions()
    if (!options || options.filter(o => o.correct).length !== 1) throw new Error('invalid answer options')
    const index = options.findIndex(o => o.correct === correct)
    if (index < 0) throw new Error('missing requested answer')
    return { index, text: options[index].text, feedback: options[index].feedback }
  }, correct)
  await activate(page, `.opt[data-opt="${option.index}"]`, touch)
  await page.waitForSelector(correct ? '.fb-right' : '.fb-wrong')
  assert.equal((await page.locator('.d-feedback .fb p').first().textContent()).trim(), option.feedback,
    'answer feedback does not match displayed choice')
  return option
}

async function gameTheme(page, theme, { touch = false } = {}) {
  await playing(page)
  // Desktop play may lock the pointer; touch uses the visible HUD control instead.
  if (touch) await page.tap('[data-screen="hud"] [data-action="pause"]')
  else await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await activate(page, '[data-screen="pause"] [data-action="settings"]', touch)
  await screen(page, 'settings')
  await activate(page, `.fs-world [data-theme-pick="${theme}"]`, touch)
  await page.waitForFunction(theme => document.body.dataset.theme === theme
    && window.__game.save.data.theme === theme, theme)
  await activate(page, '[data-screen="settings"] [data-action="back"]', touch)
  await screen(page, 'pause')
  await activate(page, '[data-screen="pause"] [data-action="resume"]', touch)
  await playing(page)
}

async function noSignalOutsideNeon(page) {
  const pos = await page.evaluate(() => {
    const st = window.__game.game.world.stations.find(s => s.kind === 'signal' && s.island === -1)
    if (!st) throw new Error('missing signal station at Neon hub; rebuild dist if stale')
    return { x: st.pos.x + 1.2, y: st.pos.y + 0.5, z: st.pos.z }
  })
  const initial = await state(page)
  assert.equal(initial.signalLights, 0, 'new save already has energized signals')
  for (const theme of ['story', 'paper']) {
    await gameTheme(page, theme)
    const tick = await page.evaluate(pos => {
      const { game } = window.__game
      game.player.teleport(game.player.root.position.clone().set(pos.x, pos.y, pos.z))
      return game.simTime
    }, pos)
    await page.waitForFunction(tick => window.__game.game.simTime > tick + 0.15, tick)
    assert.equal(await page.locator('.hud-prompt.is-active').count(), 0,
      `${theme}: inactive signal station shows an interaction prompt`)
    assert.equal(await page.evaluate(() => window.__game.game.near?.kind === 'signal'), false,
      `${theme}: signal station remains interactable`)
    assert.equal(await page.evaluate(() => window.__game.game.world.stations
      .find(s => s.kind === 'signal' && s.island === -1)?.mesh.visible), false,
    `${theme}: signal station remains visible`)
    await page.keyboard.down('KeyE')
    try {
      const pressedAt = await page.evaluate(() => window.__game.game.simTime)
      await page.waitForFunction(tick => window.__game.game.simTime > tick + 0.15, pressedAt)
    } finally {
      await page.keyboard.up('KeyE')
    }
    await playing(page)
    assert.equal(await page.locator('[data-screen="dialog"].is-active').count(), 0,
      `${theme}: E opened a station dialog`)
    unchangedProgress(initial, await state(page), `${theme} signal interaction`)
    assert.equal((await state(page)).signalLights, 0, `${theme}: signal progress changed`)
  }
  await gameTheme(page, 'neon')
}

async function signalQuestion(page, at, replay = false) {
  await screen(page, 'dialog')
  await page.waitForFunction(({ at, replay }) => {
    const f = window.__game.ui.flow
    return f?.kind === 'signal' && f.at === at && f.replay === replay && !f.answered
  }, { at, replay })
  await page.waitForSelector('.opt:not([disabled])')
  assert.equal(await page.locator('.quiz-timer').count(), 0, 'optional signals must be untimed')
  assert.ok((await page.locator('.signal-round-title').textContent()).trim(), 'empty signal title')
  assert.ok((await page.locator('.d-setup').textContent()).trim(), 'empty transmission')
}

async function signalLights(page, count) {
  await page.waitForFunction(count => {
    const { game, save } = window.__game
    const st = game.world.stations.find(s => s.kind === 'signal' && s.island === -1)
    let lit = 0
    st?.mesh.traverse(o => { if (o.userData.signalIndicator && o.userData.signalLit) lit += 1 })
    return save.data.signalLights === count && st?.mesh.userData.signalLights === count && lit === count
  }, count)
  assert.equal(await page.locator('.signal-lamps [data-lit="true"]').count(), count,
    'dialog lights disagree with saved/scene lights')
  assert.equal(await page.locator('.signal-lamps li').count(), 3, 'station must show three lamps')
}

async function signalIntro(page, count, { touch = false } = {}) {
  await openStation(page, -1, 'signal', { touch })
  assert.equal((await flow(page))?.kind, 'signal-intro', 'walk-up station did not show introduction')
  assert.equal((await page.locator('#dialog-title').textContent()).trim(), 'محطة الإشارات')
  assert.ok((await page.locator('.signal-intro').textContent()).trim(), 'empty station introduction')
  assert.equal(await page.locator('.quiz-timer').count(), 0, 'intro contains a timer')
  await signalLights(page, count)
  const action = count === 3 ? 'signal-replay' : count ? 'signal-resume' : 'signal-start'
  await page.waitForSelector(`[data-action="${action}"]`)
  await page.waitForSelector('[data-action="lens-open"]')
  const desk = page.locator('[data-action="desk-open"]')
  if (count === 3) {
    assert.equal((await state(page)).theme, 'neon', 'desk unlock requires Neon')
    assert.equal(await desk.count(), 1, 'three lamps must unlock the verification desk')
    assert.ok(await desk.isVisible() && await desk.isEnabled(), 'unlocked desk is not usable')
  } else {
    assert.ok(await desk.count() === 0 || await desk.isDisabled(),
      `${count} lamps must not unlock the verification desk`)
  }
  return action
}

async function exitSignal(page, touch = false) {
  await activate(page, '[data-action="signal-exit"]', touch)
  // endFlow may first show a queued dialog; do not take a HUD/state snapshot after just clicking.
  await playing(page)
  await page.waitForFunction(() => window.__game.ui.flow === null)
}

async function privacyLens(page, { touch = false, capture = false } = {}) {
  const baseline = await state(page)
  const originalURL = page.url()
  const sharingRequests = []
  const track = request => {
    if (!['GET', 'HEAD'].includes(request.method()) || new URL(request.url()).origin !== new URL(url).origin) {
      sharingRequests.push(`${request.method()} ${request.url()}`)
    }
  }
  const spots = ['address', 'school', 'star', 'skyline']
  let privateDetails = []
  const click = action => activate(page, `[data-action="${action}"]`, touch)
  const toggle = spot => activate(page, `button[data-lens-spot="${spot}"]`, touch)
  const editor = async (covered = []) => {
    await page.waitForSelector('.dialog-card[data-kind="lens-edit"]')
    const buttons = await page.locator('.dialog-card [data-lens-spot]').evaluateAll(els =>
      els.map(el => ({ tag: el.tagName, spot: el.dataset.lensSpot, pressed: el.getAttribute('aria-pressed') })))
    assert.equal(buttons.length, 4, 'lens needs four native toggles')
    assert.deepEqual(buttons.map(b => b.spot).sort(), [...spots].sort())
    for (const b of buttons) {
      assert.equal(b.tag, 'BUTTON', 'lens toggle is not a native button')
      assert.equal(b.pressed, String(covered.includes(b.spot)), `wrong editor mask: ${b.spot}`)
    }
    assert.equal(await page.locator('[data-lens-preview]').count(), 0, 'editor leaked a preview')
  }
  const blocked = async covered => {
    await click('lens-check')
    await page.waitForFunction(() => !!document.querySelector('.lens-status')?.textContent.trim())
    await editor(covered)
  }
  const preview = async covered => {
    await click('lens-check')
    await page.waitForSelector('.dialog-card[data-kind="lens-preview"] [data-lens-preview]')
    assert.equal(await page.locator('.dialog-card [data-lens-spot]').count(), 0,
      'preview still offers masking toggles')
    const masks = await page.locator('.dialog-card[data-kind="lens-preview"] [data-spot-id]').evaluateAll(els =>
      els.map(el => ({ spot: el.dataset.spotId, covered: el.dataset.covered })))
    assert.equal(masks.length, 4, 'preview needs all four spots')
    assert.deepEqual(masks.map(m => m.spot).sort(), [...spots].sort())
    for (const m of masks) assert.equal(m.covered, String(covered.includes(m.spot)), `wrong preview mask: ${m.spot}`)
    const photoMarkup = await page.locator('.lens-photo').evaluate(el => el.outerHTML)
    for (const detail of privateDetails) assert.ok(!photoMarkup.includes(detail),
      'masked fictional private detail remains in preview text or accessible markup')
    assert.equal(await page.locator('.dialog-card a[href], .dialog-card form').count(), 0,
      'practice preview must not offer real sharing')
  }
  page.on('request', track)
  try {
    await signalIntro(page, baseline.signalLights, { touch })
    await click('lens-open')
    await editor()
    privateDetails = await page.locator('[data-lens-spot="address"] .lens-spot-detail, [data-lens-spot="school"] .lens-spot-detail').allTextContents()
    assert.equal(privateDetails.length, 2, 'fresh photo needs fictional address and school details')
    privateDetails = privateDetails.map(text => text.trim())
    assert.ok(privateDetails.every(Boolean), 'fresh private details are empty')
    if (!touch) {
      await blocked([])
      await toggle('school')
      await blocked(['school']) // Address is still private.
      await toggle('school')
      await toggle('address')
      await blocked(['address']) // School is still private.
      await toggle('star') // A safe item may also be masked.
      await editor(['address', 'star'])
      await page.locator('button[data-lens-spot="school"]').focus()
      await page.keyboard.press('Space')
      await editor(['address', 'school', 'star'])
      await page.keyboard.press('Space')
      await editor(['address', 'star']) // Keyboard repeat must not alter the other masks.
      if (capture) {
        await page.locator('[data-action="lens-check"]').focus()
        const photo = page.locator('.lens-photo')
        if (await photo.count()) await photo.scrollIntoViewIfNeeded()
        await shot(page, 'privacy-lens')
      }
    } else await toggle('address')
    await toggle('school')
    const covered = touch ? ['address', 'school'] : ['address', 'school', 'star']
    await preview(covered)
    if (!touch) {
      await click('lens-edit')
      await editor(covered)
      await toggle('star')
      await toggle('skyline')
      await preview(['address', 'school', 'skyline'])
      await click('lens-again')
      await editor() // Fresh practice, not the previous masks.
      await toggle('school') // The opposite masking order also succeeds.
      await toggle('address')
      await preview(['address', 'school'])
    }
    await click('lens-back')
    await page.waitForSelector('.dialog-card[data-kind="signal-intro"] [data-action="lens-open"]')
    await signalLights(page, baseline.signalLights)
    await exitSignal(page, touch)
    if (!touch) {
      await signalIntro(page, baseline.signalLights)
      await click('lens-open')
      await page.keyboard.press('Escape')
      await playing(page)
    }
    const after = await state(page)
    unchangedProgress(baseline, after, 'optional Privacy Lens')
    assert.equal(after.signalLights, baseline.signalLights, 'Privacy Lens changed real signal lights')
    assert.equal(after.deskCases, baseline.deskCases, 'Privacy Lens changed verification cases')
    assert.equal(page.url(), originalURL, 'practice preview navigated away')
    assert.deepEqual(sharingRequests, [], 'practice lens made sharing/external requests')
  } finally {
    page.off('request', track)
  }
  console.log(`smoke: Privacy Lens — ${touch ? 'touch' : 'desktop'}, private masks, safe preview and no scored progress`)
}

async function verificationDesk(page, { touch = false, capture = false } = {}) {
  const baseline = await state(page)
  assert.equal(baseline.theme, 'neon', 'verification desk requires Neon')
  assert.equal(baseline.signalLights, 3, 'verification desk requires three real lamps')
  assert.equal(baseline.deskCases, 0, 'desk journey requires a fresh optional desk')
  const click = action => activate(page, `[data-action="${action}"]`, touch)
  const source = id => activate(page, `[data-desk-source="${id}"]`, touch)
  const caseCard = page.locator('.dialog-card[data-kind="desk-case"]')
  const verdicts = ['desk-confirmed', 'desk-unverified'] // Library, then parade.
  const claims = []
  const wrongFeedback = []
  const unchanged = async label => {
    const after = await state(page)
    unchangedProgress(baseline, after, label)
    assert.equal(after.signalLights, 3, `${label}: changed signal lamps`)
    assert.deepEqual(after.deskInvariant, baseline.deskInvariant,
      `${label}: changed save data outside deskCases/playSeconds`)
  }
  const persisted = async count => {
    await page.waitForFunction(count => {
      const raw = localStorage.getItem('nexo.save')
      return window.__game.save.data.deskCases === count && raw && JSON.parse(raw).deskCases === count
    }, count)
    await unchanged(`desk progress ${count}`)
  }
  const currentCase = async at => {
    await page.waitForSelector('.dialog-card[data-kind="desk-case"]')
    await page.waitForFunction(at => {
      const f = window.__game.ui.flow
      return f?.kind === 'desk-case' && f.at === at
    }, at)
    assert.equal(await caseCard.locator('.quiz-timer').count(), 0, 'desk cases must be untimed')
    const claim = (await caseCard.locator('.desk-claim').textContent()).trim()
    assert.ok(claim.length > 20, 'desk needs a real, legible claim rather than a placeholder')
    assert.match(claim, at === 0 ? /library|مكتبة/i : /parade|موكب/i,
      'verification cases must be library then parade')
    if (claims[at]) assert.equal(claim, claims[at], 'desk resume/replay changed the case order')
    else claims[at] = claim
    const controls = await caseCard.locator('[data-desk-source]').evaluateAll(els =>
      els.map(el => ({ id: el.dataset.deskSource, tag: el.tagName })))
    assert.deepEqual(controls.map(c => c.id).sort(), ['a', 'b', 'c'], 'desk needs three distinct sources')
    assert.ok(controls.every(c => c.tag === 'BUTTON'), 'desk sources must be native controls')
    if (touch) await dialogFits(page, `touch verification case ${at + 1}`)
    return claim
  }
  const gated = async (at, count, label) => {
    for (const action of verdicts) {
      const button = page.locator(`[data-action="${action}"]`)
      assert.equal(await button.count(), 1, `${label}: missing verdict control`)
      if (await button.isEnabled()) await click(action) // Enabled controls must reject, never bypass the gate.
      assert.equal((await flow(page))?.kind, 'desk-case', `${label}: bypassed source-read gate`)
      assert.equal((await flow(page))?.at, at, `${label}: advanced without three distinct sources`)
      const next = page.locator('[data-action="desk-next"]')
      assert.ok(await next.count() === 0 || !await next.isVisible() || await next.isDisabled(),
        `${label}: Next usable before reading`)
      await persisted(count)
    }
  }
  const readSources = async (at, count) => {
    await gated(at, count, 'zero sources')
    assert.equal(await caseCard.locator('.desk-source[data-read="true"]').count(), 0,
      'new/replayed case must start with unread sources')
    await source('a')
    await page.waitForSelector('#desk-evidence-a:visible')
    await source('a') // Repeat/collapse is not a second distinct source; remembered reads must survive it.
    assert.equal(await caseCard.locator('.desk-source[data-read="true"]').count(), 1,
      'repeated source counted twice or collapse forgot its read state')
    await gated(at, count, 'repeated source A')
    await source('b')
    await page.waitForSelector('#desk-evidence-b:visible')
    assert.equal(await caseCard.locator('.desk-source[data-read="true"]').count(), 2)
    await gated(at, count, 'only sources A and B')
    await source('c')
    await page.waitForSelector('#desk-evidence-c:visible')
    assert.equal(await caseCard.locator('.desk-source[data-read="true"]').count(), 3)
    // Reopen collapsed evidence for actual reading and the screenshot, without resetting the read set.
    for (const id of ['a', 'b', 'c']) {
      const button = page.locator(`[data-desk-source="${id}"]`)
      if (await button.getAttribute('aria-expanded') === 'false') await source(id)
    }
    for (const action of verdicts) assert.ok(await page.locator(`[data-action="${action}"]`).isEnabled(),
      'three distinct sources did not enable verdicts (a collapsed read may have been forgotten)')
    const evidence = caseCard.locator('.desk-evidence:visible')
    assert.equal(await evidence.count(), 3, 'all three source details should remain readable when expanded')
    for (const text of await evidence.allTextContents()) assert.ok(text.trim().length > 20,
      'source detail is empty or placeholder text')
  }
  const wrong = async (at, count) => {
    await click(verdicts[1 - at])
    await page.waitForSelector('.desk-status[data-state="retry"]')
    await page.waitForFunction(() => !!document.querySelector('.desk-status p')?.textContent.trim())
    const feedback = (await caseCard.locator('.desk-status').textContent()).trim()
    assert.ok(feedback.length > 30, 'wrong desk verdict needs contextual explanation')
    assert.notEqual(feedback, claims[at], 'wrong verdict merely repeats the claim')
    wrongFeedback[at] = feedback
    assert.equal((await flow(page))?.kind, 'desk-case', 'wrong verdict left the case')
    assert.equal((await flow(page))?.at, at, 'wrong verdict advanced the case')
    const next = page.locator('[data-action="desk-next"]')
    assert.ok(await next.count() === 0 || !await next.isVisible() || await next.isDisabled(),
      'wrong verdict unlocked Next')
    await persisted(count)
  }
  const correct = async (at, count) => {
    await click(verdicts[at])
    await page.waitForSelector('[data-action="desk-next"]:not([disabled])')
    assert.equal((await flow(page))?.at, at, 'correct verdict advanced before Next')
    await persisted(count) // Both memory and local storage must commit before Next or exit.
  }
  const enter = async at => {
    await signalIntro(page, 3, { touch })
    await click('desk-open')
    await currentCase(at)
  }
  await enter(0)
  await click('desk-back')
  await page.waitForSelector('.dialog-card[data-kind="signal-intro"] [data-action="desk-open"]')
  await persisted(0)
  await click('desk-open')
  await currentCase(0)
  await readSources(0, 0)
  await wrong(0, 0)
  if (capture) {
    const viewport = page.viewportSize()
    try {
      // A taller real desktop viewport makes the claim, all sources and contextual feedback legible.
      await page.setViewportSize({ width: 1280, height: 1600 })
      const contentHeight = await caseCard.evaluate(el => el.scrollHeight)
      if (contentHeight > 1500) await page.setViewportSize({ width: 1280, height: contentHeight + 160 })
      await caseCard.evaluate(el => { el.scrollTop = 0 })
      const evidence = caseCard.locator('.desk-claim, .desk-evidence, .desk-status')
      assert.equal(await evidence.count(), 5, 'verification screenshot needs claim, three details and feedback')
      for (let i = 0; i < await evidence.count(); i += 1) {
        assert.ok(await evidence.nth(i).evaluate(el => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight
            && r.left >= 0 && r.right <= innerWidth && parseFloat(getComputedStyle(el).fontSize) >= 12
        }), 'verification screenshot would clip or hide claim/source/feedback')
      }
      await shot(page, 'verification-desk')
    } finally {
      await page.setViewportSize(viewport)
    }
  }
  await correct(0, 1)
  await exitSignal(page, touch) // Leave before Next; saved completion must resume the second case.
  await enter(1)
  await exitSignal(page, touch)
  if (!touch) {
    await page.reload()
    await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
    await page.waitForFunction(() => document.body.dataset.theme === 'neon'
      && window.__game.save.data.theme === 'neon')
    await persisted(1)
    await activate(page, '[data-screen="title"] [data-action="play"]', touch)
    await playing(page)
    await enter(1)
  } else await enter(1)
  await readSources(1, 1)
  await wrong(1, 1)
  assert.notEqual(claims[0], claims[1], 'library and parade must have distinct claims')
  assert.notEqual(wrongFeedback[0], wrongFeedback[1], 'wrong feedback must be case-specific')
  await correct(1, 2)
  await click('desk-next') // Last case's Next/Done must open the result, not award campaign progress.
  await page.waitForSelector('.dialog-card[data-kind="desk-result"]')
  assert.equal((await flow(page))?.kind, 'desk-result')
  await persisted(2)
  if (touch) await dialogFits(page, 'touch verification result')
  await click('desk-again')
  for (let at = 0; at < 2; at += 1) {
    await currentCase(at)
    await readSources(at, 2)
    if (at === 0) await wrong(at, 2)
    await correct(at, 2)
    await click('desk-next')
  }
  await page.waitForSelector('.dialog-card[data-kind="desk-result"]')
  await persisted(2)
  await click('desk-back')
  await page.waitForSelector('.dialog-card[data-kind="signal-intro"] [data-action="desk-open"]')
  await click('desk-open')
  await currentCase(0) // A completed desk reopens as fresh practice, retaining its saved two cases.
  await gated(0, 2, 'completed desk reopening')
  await exitSignal(page, touch)
  await persisted(2)
  console.log(`smoke: Verification Desk — ${touch ? 'touch' : 'desktop'}, distinct source gates, contextual retry, exit/resume${touch ? '' : '/reload'}, persisted cases and no-score replay`)
}

async function signalJourney(page, { touch = false, capture = false, narrow = false } = {}) {
  const baseline = await state(page)
  assert.equal(baseline.theme, 'neon', 'signal journey requires saved Neon theme')
  assert.equal(baseline.signalLights, 0, 'signal journey requires a fresh station')
  let action = await signalIntro(page, 0, { touch })
  if (narrow) await dialogFits(page, 'phone signal intro 844×390')
  await activate(page, `[data-action="${action}"]`, touch)
  await signalQuestion(page, 0)
  if (narrow) {
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport)
      await dialogFits(page, `signal question ${viewport.width}×${viewport.height}`)
    }
    await page.setViewportSize({ width: 844, height: 390 })
  }
  await answer(page, false, { touch })
  await signalLights(page, 0)
  unchangedProgress(baseline, await state(page), 'wrong signal reply')
  if (narrow) await dialogFits(page, 'phone wrong signal feedback')
  await activate(page, '[data-action="signal-retry"]', touch)
  await signalQuestion(page, 0)
  assert.equal(await page.locator('.fb-wrong').count(), 0, 'retry kept stale feedback')
  await answer(page, true, { touch })
  await signalLights(page, 1)
  unchangedProgress(baseline, await state(page), 'correct signal reply')
  if (capture) {
    await page.locator('.dialog-card').evaluate(el => { el.scrollTop = 0 })
    await shot(page, 'signal-station')
  }
  await activate(page, '[data-action="signal-next"]', touch)
  await signalQuestion(page, 1)
  await exitSignal(page, touch)
  assert.equal((await state(page)).signalLights, 1, 'mid-run exit lost energized light')
  action = await signalIntro(page, 1, { touch })
  assert.equal(action, 'signal-resume', 'partial run has no resume control')
  await activate(page, `[data-action="${action}"]`, touch)
  await signalQuestion(page, 1)
  await exitSignal(page, touch)

  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
  // Recheck both persisted selection and actual applied theme after every station reload.
  await page.waitForFunction(() => document.body.dataset.theme === 'neon'
    && window.__game.save.data.theme === 'neon')
  assert.equal((await state(page)).signalLights, 1, 'reload lost partial signal progress')
  unchangedProgress(baseline, await state(page), 'partial signal reload')
  await activate(page, '[data-screen="title"] [data-action="play"]', touch)
  await playing(page)
  action = await signalIntro(page, 1, { touch })
  await activate(page, `[data-action="${action}"]`, touch)
  for (let at = 1; at < 3; at += 1) {
    await signalQuestion(page, at)
    await answer(page, true, { touch })
    await signalLights(page, at + 1)
    unchangedProgress(baseline, await state(page), `signal ${at + 1}`)
    await activate(page, '[data-action="signal-next"]', touch)
  }
  await page.waitForSelector('.dialog-card[data-kind="signal-result"]')
  assert.equal((await flow(page))?.kind, 'signal-result', 'three replies did not complete station')
  await signalLights(page, 3)
  await page.waitForSelector('[data-action="desk-open"]:not([disabled])')
  if (narrow) await dialogFits(page, 'phone signal completion')
  await exitSignal(page, touch)
  action = await signalIntro(page, 3, { touch })
  assert.equal(action, 'signal-replay', 'completed station has no replay control')
  const replayBefore = await state(page)
  await activate(page, `[data-action="${action}"]`, touch)
  for (let at = 0; at < 3; at += 1) {
    await signalQuestion(page, at, true)
    if (at === 0) {
      await answer(page, false, { touch })
      await signalLights(page, 3)
      unchangedProgress(replayBefore, await state(page), 'wrong replay reply')
      await activate(page, '[data-action="signal-retry"]', touch)
      await signalQuestion(page, at, true)
    }
    await answer(page, true, { touch })
    await signalLights(page, 3)
    unchangedProgress(replayBefore, await state(page), `signal replay ${at + 1}`)
    await activate(page, '[data-action="signal-next"]', touch)
  }
  await page.waitForSelector('.dialog-card[data-kind="signal-result"]')
  await exitSignal(page, touch)
  unchangedProgress(baseline, await state(page), 'completed station and replay')
  assert.equal((await state(page)).signalLights, 3, 'replay lost completed signal progress')
  assert.equal((await state(page)).deskCases, baseline.deskCases, 'signal journey changed verification cases')
  console.log(`smoke: signal station — ${touch ? 'touch' : 'E'}, retry, exit/resume/reload, three lights and no-score replay`)
}

const themeActivities = {
  story: { kind: 'storybook', flag: 'storyLanternDone', title: 'فانوس الحكايات' },
  paper: { kind: 'paperpost', flag: 'paperPostDone', title: 'بريد الورق' },
}

async function activityMap(page, theme, touch) {
  if (touch) await page.tap('[data-action="hud-map"]')
  else {
    await page.keyboard.press('Escape')
    await screen(page, 'pause')
    await page.click('[data-screen="pause"] [data-action="map"]')
  }
  await screen(page, 'map')
  const hint = page.locator(`[data-map-activity="${themeActivities[theme].kind}"]`)
  assert.equal(await hint.count(), 1, `${theme}: missing activity map hint`)
  assert.ok(await hint.isVisible() && (await hint.textContent()).trim(), `${theme}: empty/hidden map hint`)
  await activate(page, '[data-screen="map"] [data-action="back"]', touch)
  // The HUD map button pauses the simulation before opening the map, just like Escape → Map.
  await screen(page, 'pause')
  await activate(page, '[data-screen="pause"] [data-action="resume"]', touch)
  await playing(page)
}

async function activityVisibility(page, theme) {
  const stations = await page.evaluate(() => {
    const { world } = window.__game.game
    const signal = world.stations.find(s => s.kind === 'signal' && s.island === -1)
    return ['storybook', 'paperpost'].map(kind => {
      const matches = world.stations.filter(s => s.kind === kind)
      if (matches.length !== 1) throw new Error(`expected one ${kind} station; rebuild dist if stale`)
      const s = matches[0]
      return { kind, island: s.island, x: s.pos.x, y: s.pos.y, z: s.pos.z,
        right: s.pos.x > world.spawn.x, kioskDistance: signal ? s.pos.distanceTo(signal.pos) : 0,
        visible: s.mesh.visible }
    })
  })
  for (const s of stations) {
    assert.equal(s.island, -1, `${s.kind}: activity is not at the hub`)
    assert.ok(s.right && s.kioskDistance > 2, `${s.kind}: station must be RIGHT of spawn, not at Neon kiosk`)
    const active = themeActivities[theme]?.kind === s.kind
    assert.equal(s.visible, active, `${theme}: wrong ${s.kind} visibility`)
    if (active) continue
    const tick = await page.evaluate(s => {
      const { game } = window.__game
      game.player.teleport(game.player.root.position.clone().set(s.x + 1.2, s.y + 0.5, s.z))
      return game.simTime
    }, s)
    await page.waitForFunction(tick => window.__game.game.simTime > tick + 0.15, tick)
    assert.notEqual(await page.evaluate(() => window.__game.game.near?.kind), s.kind,
      `${theme}: inactive ${s.kind} still offers a station prompt`)
    // Story/Paper may share the right-hand spot; Neon must have no prompt there at all.
    if (theme === 'neon') assert.equal(await page.locator('.hud-prompt.is-active').count(), 0,
      `Neon: inactive ${s.kind} location still has a prompt`)
  }
}

async function activityShot(page, name, touch) {
  const viewport = page.viewportSize()
  try {
    await page.setViewportSize({ width: touch ? 390 : 1280, height: touch ? 1000 : 960 })
    const card = page.locator('.dialog-card')
    const height = await card.evaluate(el => el.scrollHeight)
    if (height > (touch ? 880 : 840)) await page.setViewportSize({ width: touch ? 390 : 1280, height: height + 160 })
    await card.evaluate(el => { el.scrollTop = 0 })
    await dialogFits(page, `${name} screenshot`)
    await card.evaluate(el => { el.scrollTop = 0 })
    if (name === 'story-lantern') await shot(page, 'story-lantern')
    else await shot(page, 'paper-post')
  } finally {
    await page.setViewportSize(viewport)
  }
}

async function themeActivity(page, theme, { touch = false, capture = false } = {}) {
  const { kind, flag, title } = themeActivities[theme]
  await gameTheme(page, theme, { touch })
  await activityVisibility(page, theme)
  await activityMap(page, theme, touch)
  const baseline = await state(page)
  assert.equal(baseline[flag], false, `${theme}: activity needs a fresh boolean completion flag`)
  const click = selector => activate(page, selector, touch)
  const persisted = async done => {
    await page.waitForFunction(({ flag, done }) => {
      const { save, game } = window.__game
      const raw = localStorage.getItem('nexo.save')
      const st = game.world.stations.find(s => s.kind === (flag === 'storyLanternDone' ? 'storybook' : 'paperpost'))
      return save.data[flag] === done && !!raw && JSON.parse(raw)[flag] === done
        && st?.mesh.userData.completed === done && st.mesh.visible
    }, { flag, done })
    const after = await state(page)
    assert.deepEqual(after.activityInvariant, { ...baseline.activityInvariant, [flag]: done },
      `${theme}: changed save fields outside ${flag}/playSeconds (including lamps, desk, islands or XP)`)
    const disk = await page.evaluate(() => Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('nexo.save')))
      .filter(([key]) => key !== 'playSeconds')))
    assert.deepEqual(disk, after.activityInvariant, `${theme}: draft leaked to storage or save was not committed`)
  }
  const enter = async () => {
    await openStation(page, -1, kind, { touch })
    await page.waitForSelector(`.dialog-card[data-kind="${kind}"]`)
    assert.equal((await page.locator('#dialog-title').textContent()).trim(), title)
    await page.waitForSelector('[data-activity-exit]')
    assert.equal(await page.locator('.quiz-timer').count(), 0, `${theme}: optional activity must be untimed`)
    if (touch) await dialogFits(page, `touch ${kind}`)
  }
  const exit = async () => {
    await click('[data-activity-exit]')
    await playing(page)
    await page.waitForFunction(() => window.__game.ui.flow === null)
  }
  const feedback = async selector => {
    await page.waitForFunction(selector => !!document.querySelector(selector)?.textContent.trim(), selector)
    const text = (await page.locator(selector).textContent()).trim()
    assert.ok(text.length > 12, `${theme}: missing explanatory feedback`)
    return text
  }
  await enter()
  if (theme === 'story') {
    const choose = value => click(`[data-story-choice="${value}"]`)
    for (const value of ['listen', 'guide']) {
      const button = page.locator(`[data-story-choice="${value}"]`)
      assert.ok(await button.isVisible() && await button.isEnabled(), `missing Story ${value} branch`)
    }
    // A native focused control is keyboard-operated; opening still uses the real E key.
    if (!touch) {
      await page.locator('[data-story-choice="listen"]').focus()
      await page.keyboard.press('Enter')
    } else await choose('listen')
    await page.waitForSelector('[data-story-choice="retry"]')
    const listen = (await page.locator('.dialog-card').textContent()).trim()
    await choose('retry')
    const listenFeedback = await feedback('[data-story-status]')
    await choose('retry')
    assert.equal(await feedback('[data-story-status]'), listenFeedback, 'repeated retry changed branch/feedback')
    await page.waitForSelector('[data-story-choice="safe"]')
    assert.equal(await page.locator('[data-story-complete]').count(), 0, 'retry wrongly completed Story')
    await persisted(false)
    await exit() // An unfinished branch is local draft, not resumable saved completion.
    await persisted(false)
    await enter()
    await page.waitForSelector('[data-story-choice="listen"]')
    assert.equal(await page.locator('[data-story-status]').innerText(), '', 'Story exit retained draft feedback')
    await choose('guide')
    await page.waitForSelector('[data-story-choice="retry"]')
    const guide = (await page.locator('.dialog-card').textContent()).trim()
    assert.notEqual(guide, listen, 'Story listen and guide render identical branch content/feedback')
    await choose('retry')
    assert.notEqual(await feedback('[data-story-status]'), listenFeedback, 'Story branch feedback is identical')
    assert.equal(await page.locator('[data-story-complete]').count(), 0, 'guide retry wrongly completed Story')
    await persisted(false)
    if (capture) await activityShot(page, 'story-lantern', touch)
    await choose('safe')
    await page.waitForSelector('[data-story-complete]')
    await persisted(true)
    await exit()
    await enter()
    await choose('listen')
    await page.waitForSelector('[data-story-choice="safe"]')
    await choose('safe')
    await page.waitForSelector('[data-story-complete]')
  } else {
    const card = at => page.waitForSelector(`[data-post-card="${at}"]`)
    const stamp = value => click(`[data-post-stamp="${value}"]`)
    const order = ['me', 'team', 'all']
    const claims = [], wrongFeedback = []
    await card(0)
    await stamp('all')
    await feedback('[data-post-status]')
    await card(0) // Wrong recipient cannot advance.
    await persisted(false)
    await stamp('me')
    await page.waitForSelector('[data-post-next]:not([disabled])')
    await persisted(false)
    await exit() // Even a correctly stamped first card must not persist an unfinished draft.
    await persisted(false)
    await enter()
    for (let at = 0; at < 3; at += 1) {
      await card(at)
      if (at === 0) {
        assert.equal(await page.locator('[data-post-next]').count(), 0, 'Paper exit retained a sealed draft/Next')
        assert.equal(await page.locator('[data-post-stamp]:disabled').count(), 0, 'Paper fresh draft has sealed stamps')
      }
      claims.push((await page.locator(`[data-post-card="${at}"]`).textContent()).trim())
      const buttons = await page.locator('[data-post-stamp]').evaluateAll(els => els.map(el => ({ value: el.dataset.postStamp, tag: el.tagName })))
      assert.deepEqual(buttons.map(b => b.value).sort(), [...order].sort(), 'Paper needs three recipient choices')
      assert.ok(buttons.every(b => b.tag === 'BUTTON'), 'Paper stamps are not native buttons')
      await stamp(['team', 'me', 'team'][at]) // Also test that a smaller audience can miss the stated purpose.
      wrongFeedback.push(await feedback('[data-post-status]'))
      await card(at)
      await persisted(false)
      if (capture && at === 1) await activityShot(page, 'paper-post', touch)
      await stamp(order[at])
      if (at < 2) {
        await page.waitForSelector('[data-post-next]:not([disabled])')
        await persisted(false)
        await click('[data-post-next]')
      } else if (!await page.locator('[data-post-complete]').count()) {
        // The final correct stamp may complete immediately or present an explicit Done/Next.
        await page.waitForSelector('[data-post-next]:not([disabled])')
        await click('[data-post-next]')
      }
    }
    assert.equal(new Set(claims).size, 3, 'Paper cards are not distinct')
    assert.equal(new Set(wrongFeedback).size, 3, 'Paper wrong-recipient feedback is not card-specific')
    await page.waitForSelector('[data-post-complete]')
    await persisted(true)
    await exit()
    await enter()
    for (let at = 0; at < 3; at += 1) {
      await card(at)
      await stamp(order[at])
      if (at < 2 || !await page.locator('[data-post-complete]').count()) {
        await page.waitForSelector('[data-post-next]:not([disabled])')
        await click('[data-post-next]')
      }
    }
    await page.waitForSelector('[data-post-complete]')
  }
  await persisted(true) // Replaying never adds XP, lamps, cases, island progress or another reward.
  await exit()
  const completed = await state(page)
  await gameTheme(page, 'neon', { touch })
  await activityVisibility(page, 'neon')
  const neon = await state(page)
  assert.deepEqual(neon.activityInvariant, { ...completed.activityInvariant, theme: 'neon' },
    `${theme}: switching back to Neon changed current activities`)
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
  await page.waitForFunction(() => document.body.dataset.theme === 'neon' && window.__game.save.data.theme === 'neon')
  assert.deepEqual((await state(page)).activityInvariant, neon.activityInvariant, `${theme}: reload lost activity flags/progress`)
  await activate(page, '[data-screen="title"] [data-action="play"]', touch)
  await playing(page)
  await activityVisibility(page, 'neon')
  console.log(`smoke: ${title} — ${touch ? 'touch' : 'E/keyboard'}, branch/stamp feedback, unsaved exit, isolated completion/replay, map and Neon reload`)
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
  if (!phoneOnly) {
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
  assert.equal(before.storyLanternDone, false, 'fresh save needs boolean storyLanternDone=false')
  assert.equal(before.paperPostDone, false, 'fresh save needs boolean paperPostDone=false')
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

  if (!themesOnly) {
    await noSignalOutsideNeon(page)
    await signalJourney(page, { capture: true })
    await privacyLens(page, { capture: true })
    await verificationDesk(page, { capture: true })
  }
  await themeActivity(page, 'story', { capture: true })
  await themeActivity(page, 'paper')

  if (!themesOnly) {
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
  for (const key of ['xp', 'answered', 'correct', 'islands', 'bossOpen', 'theme', 'hero', 'playerName', 'signalLights', 'deskCases', 'storyLanternDone', 'paperPostDone']) {
    assert.deepEqual(kept[key], saved[key], `reload lost ${key}`)
  }
  assert.equal(kept.theme, 'neon')
  await page.waitForFunction(() => document.body.dataset.theme === 'neon')
  assert.equal(kept.signalLights, 3, 'later campaign reload lost completed station')
  assert.equal(kept.deskCases, 2, 'later campaign reload lost completed verification desk')
  assert.equal(kept.islands.permissions.done, true, 'reload lost Permission Port')
  await page.click('[data-screen="title"] [data-action="play"]')
  await screen(page, 'hud')
  await openStation(page, -1, 'boss')
  assert.equal((await flow(page))?.kind, 'boss-intro', 'boss unlock lost after reload')
  }
  await ctx.close()
  }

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
  assert.equal((await state(phonePage)).storyLanternDone, false, 'fresh phone Story flag is not false')
  assert.equal((await state(phonePage)).paperPostDone, false, 'fresh phone Paper flag is not false')
  await themeActivity(phonePage, 'paper', { touch: true, capture: true })
  if (!themesOnly) {
  await privacyLens(phonePage, { touch: true })
  await signalJourney(phonePage, { touch: true, narrow: true })
  await verificationDesk(phonePage, { touch: true })
  await phonePage.tap('[data-action="hud-map"]')
  await screen(phonePage, 'map')
  const key = phonePage.locator('.neon-route-key')
  assert.ok(await key.isVisible(), 'mobile route key is missing')
  assert.equal(await key.locator('b').count(), 2)
  assert.ok(await key.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'route key overflows on mobile')
  await shot(phonePage, '17-neon-phone-map')
  }
  await phone.close()

  if (errors.length) throw new Error(`console/network errors:\n  ${errors.join('\n  ')}`)
  await browser.close()
  cleanup()
  if (phoneOnly) console.log('smoke: OK — touch: Paper Post, Privacy Lens, Signal Station, Verification Desk and Neon map')
  else console.log(`smoke: OK — ${themesOnly ? 'focused themes' : 'nine islands, Permission Port review/recap, boss unlock/reload, Signal Station desktop/touch/replay, Privacy Lens, Verification Desk read gates/resume/replay and narrow dialogs'}; Story Lantern keyboard and Paper Post desktop/touch, isolated flags/replay, unsaved drafts, theme map hints and Neon reload; screenshots in ${out}/`)
} catch (err) {
  await fail(err?.stack ?? String(err))
}
