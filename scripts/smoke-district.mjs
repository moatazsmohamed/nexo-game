// Build dist first. Only travel is accelerated; every mission uses native player controls.
// CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium; SHOTS_DIR selects a fresh screenshot directory.
// SMOKE_SCOPE=tram runs only tram/persistence/legacy stages; default includes all venue boards.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../', import.meta.url))
const port = 5500 + Math.floor(Math.random() * 700)
const url = `http://127.0.0.1:${port}/`
const shots = resolve(process.env.SHOTS_DIR ?? 'shots-district')
const stops = ['notice', 'timetable', 'conductor', 'sign', 'workshop', 'library', 'crossing', 'studio', 'garden', 'clinic', 'club', 'keyshop']
const errors = []
let server, browser
const guard = setTimeout(() => {
  console.error('smoke-district: FAIL — timed out')
  server?.kill('SIGTERM')
  void browser?.close().finally(() => process.exit(1))
  if (!browser) process.exit(1)
}, 540_000)
const screen = (page, id) => page.waitForSelector(`[data-screen="${id}"].is-active[aria-hidden="false"]`)
const control = (screen, action) => `[data-screen="${screen}"] [data-action="${action}"]`
const save = page => page.evaluate(() => ({ memory: window.__game.save.data, disk: JSON.parse(localStorage.getItem('nexo.save')) }))
const campaign = data => Object.fromEntries(Object.entries(data).filter(([key]) => !['district', 'adventureMode', 'playSeconds', 'theme'].includes(key)))
const click = (page, selector, touch = false) => touch ? page.tap(selector) : page.click(selector)
const capture = (page, name) => page.screenshot({ path: resolve(shots, `${name}.png`) })

async function waitForServer() {
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null) throw new Error(`preview exited (${server.exitCode})`)
    try { if ((await fetch(url)).ok) return } catch {}
    await new Promise(r => setTimeout(r, 200))
  }
  throw new Error('preview did not start')
}
async function open(context) {
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push(String(e)))
  page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`) })
  page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`${r.url()}: ${r.failure()?.errorText}`) })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await screen(page, 'title')
  await page.waitForFunction(() => !!window.__game?.game?.player)
  return page
}
async function playing(page) {
  await screen(page, 'hud')
  await page.waitForFunction(() => window.__game.game.mode === 'playing')
}
async function native(page, selector) {
  const button = page.locator(selector)
  assert.equal(await button.count(), 1, `missing unique control ${selector}`)
  assert.equal(await button.evaluate(el => el.tagName), 'BUTTON', `${selector}: not a native button`)
  await button.scrollIntoViewIfNeeded()
  assert.ok(await button.isVisible(), `${selector}: hidden`)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow')
}
async function keyboard(page, selector, key = 'Enter') {
  await native(page, selector)
  await page.locator(selector).focus()
  await page.keyboard.press(key)
}
async function near(page, stop) {
  await playing(page)
  await page.evaluate(stop => {
    const { game } = window.__game
    const station = game.world.stations.find(s => s.kind === 'district' && s.stop === stop)
    if (!station) throw new Error(`missing district station ${stop}; rebuild dist if stale`)
    game.player.teleport(station.pos.clone().setY(station.pos.y + 0.5).add({ x: 1.2, y: 0, z: 0 }))
  }, stop)
  await page.waitForFunction(stop => window.__game.game.near?.kind === 'district'
    && window.__game.game.near?.stop === stop
    && document.querySelector('.hud-prompt')?.classList.contains('is-active'), stop)
}
async function station(page, stop, touch = false) {
  await near(page, stop)
  if (touch) await page.tap('[data-touch="interact"]')
  else {
    await page.keyboard.down('KeyE')
    try { await screen(page, 'dialog') } finally { await page.keyboard.up('KeyE') }
  }
  await screen(page, 'dialog')
  assert.equal(await page.evaluate(() => window.__game.game.mode), 'dialog', `${stop}: real interaction did not open dialog`)
}
async function exit(page, touch = false) {
  await native(page, '[data-district-exit]')
  await click(page, '[data-district-exit]', touch)
  await playing(page)
}
async function persisted(page, clues, tram) {
  await page.waitForFunction(({ clues, tram }) => {
    const memory = window.__game.save.data.district
    const raw = localStorage.getItem('nexo.save')
    const disk = raw && JSON.parse(raw).district
    return memory?.clues === clues && memory.tram === tram && disk?.clues === clues && disk.tram === tram
  }, { clues, tram })
}
async function isolated(page, baseline, label) {
  assert.deepEqual(campaign((await save(page)).memory), campaign(baseline), `${label}: changed classic save fields`)
}
async function settings(page, touch = false) {
  if (touch) await page.tap(control('hud', 'pause'))
  else await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await click(page, control('pause', 'settings'), touch)
  await screen(page, 'settings')
}
async function theme(page, id, touch = false) {
  await settings(page, touch)
  await click(page, `.fs-world [data-theme-pick="${id}"]`, touch)
  await page.waitForFunction(id => document.body.dataset.theme === id && window.__game.save.data.theme === id, id)
  await click(page, control('settings', 'back'), touch)
  await screen(page, 'pause')
  await click(page, control('pause', 'resume'), touch)
  await playing(page)
}
async function quit(page, touch = false) {
  if (touch) await page.tap(control('hud', 'pause'))
  else await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await click(page, control('pause', 'quit'), touch)
  await screen(page, 'title')
}
async function mode(page, id, touch = false) {
  await quit(page, touch)
  const selector = `[data-screen='title'] [data-adventure-mode='${id}']`
  await native(page, selector)
  await click(page, selector, touch)
  assert.equal((await save(page)).memory.adventureMode, id)
  await click(page, control('title', 'play'), touch)
  await playing(page)
}
async function layout(page) {
  const world = await page.evaluate(() => {
    const { world, player } = window.__game.game
    return { spawn: world.districtSpawn.toArray(), player: player.body.translation(),
      stations: world.stations.filter(s => s.kind === 'district').map(s => ({ stop: s.stop, kind: s.kind, pos: s.pos.toArray(), visible: s.mesh.visible })) }
  })
  assert.equal(world.stations.length, 12, 'district must have exactly twelve stations')
  assert.deepEqual(world.stations.map(s => s.stop).sort(), [...stops].sort(), 'wrong district stop IDs')
  assert.ok(world.stations.every(s => s.kind === 'district' && s.visible), 'district stations must be visible')
  for (const s of world.stations) assert.ok(Math.abs(s.pos[1] - world.stations[0].pos[1]) < 0.01, `${s.stop}: not on continuous district floor`)
  for (let i = 0; i < world.stations.length; i += 1) for (let j = i + 1; j < world.stations.length; j += 1) {
    const a = world.stations[i], b = world.stations[j]
    assert.ok(Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) > 5, `${a.stop}/${b.stop}: not physically distinct locations`)
  }
  assert.ok(Math.hypot(world.player.x - world.spawn[0], world.player.z - world.spawn[2]) < 2, 'first hero did not spawn in district')
}
async function walk(page) {
  // Real WASD movement, measured from the physics body rather than render interpolation.
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
    const start = await page.evaluate(() => window.__game.game.player.body.translation())
    await page.keyboard.down(code)
    try {
      await page.waitForFunction(pos => {
        const p = window.__game.game.player.body.translation()
        return Math.hypot(p.x - pos.x, p.z - pos.z) > 0.45
      }, start)
    } finally { await page.keyboard.up(code) }
  }
  console.log('smoke-district: real W/A/S/D movement on district floor')
}
async function repair(page, platform, touch = false) {
  await native(page, `[data-platform="${platform}"]`)
  await click(page, `[data-platform="${platform}"]`, touch)
  await native(page, '[data-install]')
  const install = page.locator('[data-install]')
  // Disabled installation is an acceptable early gate; enabled controls must reject the attempt.
  if (await install.isEnabled()) {
    if (touch) await page.tap('[data-install]')
    else await keyboard(page, '[data-install]', 'Space')
  }
}
async function tramJourney(page, baseline, touch = false, captureShots = false) {
  await station(page, 'sign', touch)
  await repair(page, 2, touch)
  await persisted(page, 0, false)
  await isolated(page, baseline, 'early installation')
  await exit(page, touch)
  let clues = 0
  for (const [stop, bit] of [['notice', 1], ['timetable', 2], ['conductor', 4]]) {
    await station(page, stop, touch)
    await native(page, `[data-inspect="${stop}"]`)
    if (touch) await page.tap(`[data-inspect="${stop}"]`)
    else await keyboard(page, `[data-inspect="${stop}"]`, stop === 'timetable' ? 'Space' : 'Enter')
    clues |= bit
    await persisted(page, clues, false)
    // Re-reading one source must not count as another source or complete the tram.
    await click(page, `[data-inspect="${stop}"]`, touch)
    await persisted(page, clues, false)
    await isolated(page, baseline, `${stop} inspection`)
    await exit(page, touch)
    if (clues !== 7) {
      await station(page, 'sign', touch)
      await repair(page, 2, touch)
      await persisted(page, clues, false)
      await exit(page, touch)
    }
  }
  await station(page, 'sign', touch)
  assert.equal(await page.locator('[data-clue][data-collected="true"]').count(), 3, 'repair board does not show all three evidence flags')
  await repair(page, 1, touch)
  await persisted(page, 7, false)
  await page.waitForSelector('[data-district-status][data-state="retry"]')
  await isolated(page, baseline, 'wrong platform with all evidence')
  await repair(page, 2, touch)
  await persisted(page, 7, true)
  await page.waitForSelector('[data-district-complete="sign"]')
  if (captureShots) await capture(page, 'district-repaired-sign')
  await exit(page, touch)
  await station(page, 'sign', touch)
  await page.waitForSelector('[data-district-complete="sign"]')
  assert.equal(await page.locator('[data-install]').count(), 0, 'completed tram offers a duplicate installation')
  await persisted(page, 7, true)
  await isolated(page, baseline, 'tram repair and replay')
  await exit(page, touch)
  console.log(`smoke-district: ${touch ? 'touch' : 'E/keyboard'} — three separated sources, repeated reads, zero/partial evidence gates, wrong platform and platform-2 repair`)
}

// Venue and district-map stages are defined below, using their checked-in view contracts.
async function districtMap(page, touch = false, captureShots = false) {
  if (touch) await page.tap(control('hud', 'hud-map'))
  else {
    await page.keyboard.press('Escape')
    await screen(page, 'pause')
    await page.click(control('pause', 'map'))
  }
  await screen(page, 'map')
  assert.equal(await page.locator('[data-screen="map"][data-current-adventure="district"]').count(), 1)
  const nodes = page.locator('.district-map [data-district-stop]')
  assert.equal(await nodes.count(), 12, 'district map must list all twelve locations')
  assert.deepEqual((await nodes.evaluateAll(els => els.map(el => el.dataset.districtStop))).sort(), [...stops].sort())
  const data = (await save(page)).memory.district
  for (const stop of stops) {
    const bit = { notice: 1, timetable: 2, conductor: 4 }[stop]
    const done = bit ? !!(data.clues & bit) : stop === 'sign' ? data.tram : data[stop]
    const node = page.locator(`.district-map [data-district-stop="${stop}"]`)
    assert.equal(await node.evaluate(el => el.classList.contains('is-done')), done, `${stop}: map completion disagrees with save`)
    assert.ok((await node.locator('b').textContent()).trim(), `${stop}: empty map label`)
  }
  if (captureShots) await capture(page, 'district-repaired-map')
  await click(page, control('map', 'back'), touch)
  await screen(page, 'pause')
  await click(page, control('pause', 'resume'), touch)
  await playing(page)
}
async function venueFlag(page, stop, expected, baseline) {
  await page.waitForFunction(({ stop, expected }) => {
    const raw = localStorage.getItem('nexo.save')
    return window.__game.save.data.district[stop] === expected
      && raw && JSON.parse(raw).district[stop] === expected
  }, { stop, expected })
  const data = (await save(page)).memory
  await isolated(page, baseline, stop)
  for (const key of Object.keys(data.district)) {
    if (key !== stop) assert.deepEqual(data.district[key], baseline.district[key], `${stop}: changed unrelated district field ${key}`)
  }
}
async function retry(page, selector, stop, baseline, touch = false) {
  await native(page, selector)
  await click(page, selector, touch)
  await page.waitForSelector('[data-district-status][data-state="retry"]')
  assert.ok((await page.locator('[data-district-status]').textContent()).trim().length > 15, `${stop}: missing contextual retry`)
  await venueFlag(page, stop, false, baseline)
}
async function complete(page, stop, baseline, touch = false) {
  await page.waitForSelector(`[data-district-complete="${stop}"]`)
  await venueFlag(page, stop, true, baseline)
  await exit(page, touch)
  await station(page, stop, touch)
  await page.waitForSelector(`[data-district-complete="${stop}"]`)
  await venueFlag(page, stop, true, baseline)
  await exit(page, touch)
}
async function primaryVenues(page, touch = false) {
  let baseline = (await save(page)).memory
  await station(page, 'workshop', touch)
  await page.waitForSelector('[data-workshop-stage="0"]')
  await retry(page, '[data-workshop-test]', 'workshop', baseline, touch)
  await retry(page, '[data-workshop-part="public"]', 'workshop', baseline, touch)
  await click(page, '[data-workshop-part="privacy"]', touch)
  await page.waitForSelector('[data-workshop-stage="1"]')
  await exit(page, touch)
  await station(page, 'workshop', touch)
  await page.waitForSelector('[data-workshop-stage="0"]') // Unfinished circuit drafts are not saves.
  await click(page, '[data-workshop-part="privacy"]', touch)
  await retry(page, '[data-workshop-part="forward"]', 'workshop', baseline, touch)
  await click(page, '[data-workshop-part="adult"]', touch)
  await venueFlag(page, 'workshop', false, baseline) // Assembled alone is not tested/completed.
  await click(page, '[data-workshop-test]', touch)
  await complete(page, 'workshop', baseline, touch)
  baseline = (await save(page)).memory
  await station(page, 'library', touch)
  await native(page, '[data-library-enter]')
  await click(page, '[data-library-enter]', touch)
  await page.waitForSelector('[data-library-stage="0"]')
  await retry(page, '[data-library-bind]', 'library', baseline, touch)
  await retry(page, '[data-page="forward"]', 'library', baseline, touch)
  await click(page, '[data-page="comfort"]', touch)
  await page.waitForSelector('[data-library-stage="1"]')
  await exit(page, touch)
  await station(page, 'library', touch)
  await click(page, '[data-library-enter]', touch)
  await page.waitForSelector('[data-library-stage="0"]')
  await retry(page, '[data-page="adult"]', 'library', baseline, touch)
  await click(page, '[data-page="comfort"]', touch)
  await click(page, '[data-page="adult"]', touch)
  await venueFlag(page, 'library', false, baseline)
  await click(page, '[data-library-bind]', touch)
  await complete(page, 'library', baseline, touch)
  console.log('smoke-district: workshop and library — board, early/wrong retry, unsaved exit/re-entry, assembly/binding, persisted outcomes')
}
async function crossing(page, id, touch = false) {
  const baseline = (await save(page)).memory
  assert.equal(baseline.theme, id)
  assert.equal(baseline.district.crossing, false, 'crossing theme stage needs a fresh crossing')
  await station(page, 'crossing', touch)
  await page.waitForSelector(`[data-crossing-board="${id}"]`)
  await retry(page, '[data-crossing-test]', 'crossing', baseline, touch)
  if (id === 'story') {
    await retry(page, '[data-crossing-page="rush"]', 'crossing', baseline, touch)
    await keyboard(page, '[data-crossing-page="wait"]')
    await retry(page, '[data-crossing-test]', 'crossing', baseline, touch)
    await keyboard(page, '[data-crossing-page="look"]', 'Space')
  } else if (id === 'neon') {
    await click(page, '[data-junction="1"]', touch)
    await retry(page, '[data-crossing-test]', 'crossing', baseline, touch)
    for (let n = 0; n < 3; n += 1) await click(page, '[data-junction="2"]', touch)
    assert.equal(await page.locator('[data-route-connected="true"]').count(), 2, 'Neon wires do not meet')
  } else {
    await retry(page, '[data-paper-align="1"]', 'crossing', baseline, touch)
    for (const n of [1, 2]) {
      await click(page, `[data-paper-unfold="${n}"]`, touch)
      await click(page, `[data-paper-align="${n}"]`, touch)
      if (n === 1) await retry(page, '[data-crossing-test]', 'crossing', baseline, touch)
    }
    assert.equal(await page.locator('[data-crossing-panel][data-unfolded="true"][data-aligned="true"]').count(), 2)
  }
  await venueFlag(page, 'crossing', false, baseline)
  await click(page, '[data-crossing-test]', touch)
  await complete(page, 'crossing', baseline, touch)
  console.log(`smoke-district: ${id} crossing — ${touch ? 'touch' : 'keyboard/pointer'}, board, incomplete/wrong retry, two-stage solve and persistence`)
}
async function freshStart(page, themeId = 'story', touch = false) {
  assert.equal((await save(page)).memory.adventureMode, 'district', 'fresh boot does not default to district')
  assert.equal(await page.locator("[data-screen='title'] [data-adventure-mode='district']").getAttribute('aria-pressed'), 'true')
  await click(page, control('title', 'settings'), touch)
  await screen(page, 'settings')
  await click(page, '[data-setting="quality"] [data-value="low"]', touch)
  if ((await save(page)).memory.autoQuality) await click(page, '[data-setting="autoQuality"]', touch)
  await click(page, control('settings', 'back'), touch)
  await screen(page, 'title')
  await click(page, `.title-worlds [data-theme-pick="${themeId}"]`, touch)
  await click(page, control('title', 'play'), touch)
  await screen(page, 'hero')
  await native(page, '[data-hero="boy"]')
  await click(page, '[data-hero="boy"]', touch)
  await page.fill('.nick-input', touch ? 'نجم الحارة' : 'صديق الحارة')
  await click(page, control('hero', 'hero-go'), touch)
  await playing(page)
  assert.equal((await save(page)).memory.hero, 'boy', 'first hero selection lost')
  assert.equal(await page.evaluate(() => {
    let id
    window.__game.game.player.root.traverse(node => { if (node.name === 'player-avatar') id = node.userData.hero })
    return id
  }), 'boy', 'actual world avatar is not first hero')
  await layout(page)
}
async function legacyStage(fixture) {
  const legacy = { ...fixture, version: 2, locale: 'en', started: true, hero: 'girl', theme: 'paper',
    playerName: 'Older explorer', tutorialDone: true, xp: 125, badges: ['first'], correct: 2, answered: 3,
    playSeconds: 42, islands: { mail: { shields: [0], letters: [1], decisions: ['old-letter'], quizBest: 2, done: true } },
    bonus: ['mail'], leaderboard: [{ name: 'Older player', score: 3, seconds: 15, at: 123 }] }
  delete legacy.adventureMode
  delete legacy.district
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' })
  await context.addInitScript(data => {
    if (!localStorage.getItem('nexo.save')) localStorage.setItem('nexo.save', JSON.stringify(data))
  }, legacy)
  const page = await open(context)
  const loaded = (await save(page)).memory
  assert.equal(loaded.adventureMode, 'classic', 'started version-2 save without mode did not stay classic')
  for (const key of ['xp', 'hero', 'badges', 'correct', 'answered', 'islands', 'bonus', 'leaderboard', 'playerName']) {
    assert.deepEqual(loaded[key], legacy[key], `legacy parser lost ${key}`)
  }
  await keyboard(page, control('title', 'play'))
  await playing(page)
  const classicStart = await page.evaluate(() => {
    const { game } = window.__game
    const p = game.player.body.translation(), s = game.world.spawn
    return Math.hypot(p.x - s.x, p.z - s.z)
  })
  assert.ok(classicStart < 2, 'classic save did not resume at classic spawn')
  await mode(page, 'district')
  await layout(page)
  if (process.env.SMOKE_SCOPE !== 'tram') await crossing(page, 'paper')
  await isolated(page, loaded, 'legacy district excursion')
  const district = (await save(page)).memory.district
  await mode(page, 'classic')
  await isolated(page, loaded, 'switch back to classic')
  assert.deepEqual((await save(page)).memory.district, district, 'switch back discarded independent district progress')
  await quit(page)
  await page.reload()
  await screen(page, 'title')
  assert.equal((await save(page)).memory.adventureMode, 'classic', 'classic mode lost on reload')
  await isolated(page, loaded, 'legacy reload after both modes')
  assert.deepEqual((await save(page)).memory.district, district)
  await context.close()
  console.log('smoke-district: old started v2 defaults classic; XP/hero/islands/settings retained through district excursion, switch back and reload')
}
async function streetVenues(page, places, touch = false) {
  const selector = id => `[data-street-pick="${id}"]`
  const choose = async id => {
    await native(page, selector(id))
    if (!touch && ['crop', 'permission-contacts', 'word-moonmango'].includes(id)) await keyboard(page, selector(id), 'Space')
    else await click(page, selector(id), touch)
  }
  const solve = async place => {
    const actions = {
      studio: ['crop', 'cover-name'],
      garden: ['token-screen', 'slot-1', 'token-break', 'slot-2', 'token-sleep', 'slot-3'],
      clinic: ['permission-contacts', 'permission-location', 'test-lamp'],
      club: ['compare-badge', 'invite-adult', 'channel-group'],
      keyshop: ['word-moonmango', 'word-cloudpiano', 'word-rivercomet'],
    }[place]
    for (const id of actions) await choose(id)
    await choose('check')
    await page.waitForSelector(`[data-street-success="${place}"]:visible`)
  }
  for (const place of places) {
    const baseline = (await save(page)).memory
    assert.equal(baseline.district[place], false, `${place}: venue stage needs fresh completion`)
    await station(page, place, touch)
    await page.waitForSelector(`[data-street-place="${place}"] .street-board`)
    const initialFeedback = (await page.locator('[data-street-status]').textContent()).trim()
    await choose('check')
    assert.notEqual((await page.locator('[data-street-status]').textContent()).trim(), initialFeedback, `${place}: incomplete board gives no retry`)
    assert.equal(await page.locator('[data-street-success]:visible').count(), 0, `${place}: early check completed board`)
    await venueFlag(page, place, false, baseline)
    const wrongActions = {
      studio: ['cover-artwork'],
      garden: ['token-sleep', 'slot-1', 'token-break', 'slot-2', 'token-screen', 'slot-3'],
      clinic: ['permission-contacts', 'permission-location', 'permission-light', 'test-lamp'],
      club: ['compare-badge', 'invite-secret', 'channel-private'],
      keyshop: ['word-name', 'word-moonmango', 'word-moonmango'],
    }[place]
    for (const id of wrongActions) await choose(id)
    await choose('check')
    assert.equal(await page.locator('[data-street-success]:visible').count(), 0, `${place}: wrong board completed`)
    assert.ok((await page.locator('[data-street-status]').textContent()).trim().length > 20, `${place}: wrong board lacks contextual feedback`)
    await venueFlag(page, place, false, baseline)
    await exit(page, touch)
    await station(page, place, touch) // Draft changes must not survive leaving the street board.
    await choose('check')
    await venueFlag(page, place, false, baseline)
    await solve(place)
    await venueFlag(page, place, true, baseline)
    const completed = (await save(page)).memory.district
    await choose('reset')
    await solve(place)
    assert.deepEqual((await save(page)).memory.district, completed, `${place}: completed practice awarded duplicate/unrelated progress`)
    await isolated(page, baseline, `${place} practice replay`)
    await exit(page, touch)
    console.log(`smoke-district: ${place} — ${touch ? 'touch' : 'native keyboard/pointer'}, board, incomplete/wrong feedback, draft exit, solve, saved flag and practice reset/replay`)
  }
}

try {
  assert.ok(existsSync(resolve(root, 'dist/index.html')), 'missing dist/index.html; run pnpm build first')
  mkdirSync(shots, { recursive: true })
  server = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'],
    { cwd: root, stdio: 'ignore', detached: false })
  let serverError
  server.on('error', e => { serverError = e })
  await waitForServer()
  if (serverError) throw serverError
  const args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  browser = process.env.CHROMIUM_EXECUTABLE_PATH
    ? await chromium.launch({ args, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH })
    : await chromium.launch({ args }).catch(() => chromium.launch({ args, channel: 'chrome' }))

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ar-EG' })
  const page = await open(desktop)
  await freshStart(page)
  const baseline = (await save(page)).memory
  assert.equal(baseline.district.clues, 0)
  assert.equal(baseline.district.tram, false)
  await walk(page)
  await capture(page, 'district-street')
  await tramJourney(page, baseline, false, true)
  if (process.env.SMOKE_SCOPE !== 'tram') {
    await primaryVenues(page)
    await crossing(page, 'story')
    await streetVenues(page, ['studio', 'garden', 'clinic', 'club', 'keyshop'])
  }
  await districtMap(page, false, true)
  const finished = (await save(page)).memory
  await quit(page)
  await page.reload()
  await screen(page, 'title')
  const kept = (await save(page)).memory
  assert.equal(kept.adventureMode, 'district', 'reload lost district selection')
  assert.deepEqual(kept.district, finished.district, 'reload lost tram or venue progress')
  await isolated(page, finished, 'district reload')
  await page.click(control('title', 'play'))
  await playing(page)
  await station(page, 'sign')
  await page.waitForSelector('[data-district-complete="sign"]')
  await exit(page)
  // Appearance switches retain the street and its already repaired outcome.
  for (const id of ['neon', 'paper', 'story']) {
    await theme(page, id)
    await near(page, 'sign')
    assert.deepEqual((await save(page)).memory.district, finished.district, `${id}: theme lost district progress`)
    await isolated(page, finished, `${id} appearance switch`)
  }
  await desktop.close()
  console.log('smoke-district: street/map screenshots, completed missions reload and three live theme alternatives')

  const phone = await browser.newContext({ viewport: { width: 390, height: 740 }, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, locale: 'ar-EG' })
  const mobile = await open(phone)
  await freshStart(mobile, 'neon', true)
  await tramJourney(mobile, (await save(mobile)).memory, true)
  if (process.env.SMOKE_SCOPE !== 'tram') {
    await crossing(mobile, 'neon', true)
    await streetVenues(mobile, ['garden', 'clinic', 'club'], true)
  }
  await mobile.setViewportSize({ width: 740, height: 390 })
  await districtMap(mobile, true)
  const touchFinished = (await save(mobile)).memory
  await quit(mobile, true)
  await mobile.reload()
  await screen(mobile, 'title')
  assert.deepEqual((await save(mobile)).memory.district, touchFinished.district, 'touch reload lost progress')
  await isolated(mobile, touchFinished, 'touch reload')
  await phone.close()

  await legacyStage(finished)
  assert.deepEqual(errors, [], 'browser errors or missing assets')
  console.log(`smoke-district: OK — ${process.env.SMOKE_SCOPE === 'tram' ? 'focused tram' : 'all nine missions, workshop/library and five extra venue boards, all three crossing mechanics'}; fresh district/first hero/WASD; E, native keyboard and touch; three-source gates/platform-2 repair; save isolation/reload; legacy classic switching; screenshots in ${shots}`)
} catch (error) {
  console.error(`smoke-district: FAIL — ${error.stack ?? error}`)
  if (errors.length) console.error('Browser diagnostics:', errors)
  process.exitCode = 1
} finally {
  clearTimeout(guard)
  await browser?.close().catch(() => {})
  server?.kill('SIGTERM')
}
