// Focused production journey regression. Run after pnpm build; isolated local browser saves only.
// Real DOM mouse/touch actions select map tracking and trigger dash. Test-only transport seeds a
// valid progress fixture; the first desktop case also walks a bridge using real keyboard input
// and physics while a camera-yaw bot follows the actual routed target. No human/device claim.
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import ts from 'typescript'
import { chromium } from 'playwright'

const content = ts.transpileModule(readFileSync('src/game/content.en.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { ISLANDS } = await import(`data:text/javascript;base64,${Buffer.from(content).toString('base64')}`)
const fixtures = ISLANDS.map(({ id, x, z, top, r, decisions }) => ({ id, x, z, top, r, decisions: decisions.map(d => d.id) }))
const root = resolve('dist')
const out = resolve(process.env.JOURNEY_SHOTS_DIR || 'shots/journey')
mkdirSync(out, { recursive: true })
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }
const server = createServer((req, res) => {
  const relative = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\//, '') || 'index.html'
  const file = resolve(root, relative)
  if (!file.startsWith(root + '/') || !existsSync(file)) { res.writeHead(404); res.end('Not found'); return }
  res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(file))
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const url = `http://127.0.0.1:${server.address().port}/`
const result = { date: new Date().toISOString(), engine: 'Chromium / software WebGL, emulated phone', cases: [], errors: [] }
const assert = (value, message) => { if (!value) throw new Error(message) }
const sizes = process.env.JOURNEY_SIZES ? JSON.parse(process.env.JOURNEY_SIZES) : [[1280, 720], [320, 568], [844, 390]]
const definitions = ['ar', 'en'].flatMap(lang => sizes.map(([width, height]) => ({ lang, width, height, mobile: width < 1100 })))
let browser
let page
const guard = setTimeout(() => { console.error('Journey timeout'); server.close(); process.exit(1) }, 300_000)
async function activate(selector, mobile) {
  const locator = page.locator(selector)
  if (mobile) await locator.tap()
  else await locator.click()
}
async function openMap(mobile) {
  if (mobile) await activate('[data-screen="hud"] [data-action="hud-map"]', true)
  else {
    await page.keyboard.press('Escape')
    await page.waitForSelector('[data-screen="pause"].is-active')
    await activate('[data-screen="pause"] [data-action="map"]', false)
  }
  await page.waitForSelector('[data-screen="map"].is-active')
  // Pause is latched by the render loop; let interpolation finish before state comparisons.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}
async function resumeMap(mobile) {
  await activate('[data-screen="map"] [data-action="back"]', mobile)
  await page.waitForSelector('[data-screen="pause"].is-active')
  await activate('[data-screen="pause"] [data-action="resume"]', mobile)
  await page.waitForSelector('[data-screen="hud"].is-active')
}
async function layout() {
  return page.evaluate(() => {
    const visible = selector => {
      const element = document.querySelector(selector)
      const rect = element.getBoundingClientRect()
      return !element.closest('.is-hidden') && getComputedStyle(element).display !== 'none' && rect.width && rect.height ? { element, rect, selector } : null
    }
    const groups = ['.hud-top-left', '.hud-top-right', '.hud-top-center'].map(visible).filter(Boolean)
    const issues = []
    for (const { rect, selector } of groups) if (rect.left < -2 || rect.right > innerWidth + 2 || rect.top < -2 || rect.bottom > innerHeight + 2) issues.push(`${selector} outside viewport`)
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i].rect, b = groups[j].rect
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) issues.push(`${groups[i].selector}/${groups[j].selector} overlap`)
    }
    const card = visible('.journey-card')
    if (card && card.element.scrollWidth > card.element.clientWidth + 2) issues.push('journey card horizontal overflow')
    if (document.documentElement.scrollWidth > innerWidth + 2) issues.push('page horizontal overflow')
    return issues
  })
}
try {
  browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  for (const definition of definitions) {
    const { lang, width, height, mobile } = definition
    const name = `${lang}-${width}x${height}`
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, locale: lang === 'ar' ? 'ar-EG' : 'en-GB', deviceScaleFactor: 1 })
    await context.addInitScript(lang => {
      if (!localStorage.getItem('nexo.save')) localStorage.setItem('nexo.save', JSON.stringify({ version: 2, locale: lang, muted: true, quality: 'low', fontScale: 1.3, started: true, playerName: 'Journey Test', tutorialDone: true, hints: false }))
    }, lang)
    page = await context.newPage()
    page.on('pageerror', error => result.errors.push(String(error)))
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()) })
    await page.goto(url)
    // The 3D bundle streams in behind the title, so wait for it before touching __game.
    await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
    await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
    await activate('[data-screen="title"] [data-action="play"]', mobile)
    await page.waitForSelector('[data-screen="hud"].is-active')
    await page.waitForFunction(() => !document.querySelector('.journey-card').classList.contains('is-hidden'))
    await page.waitForFunction(() => window.__game.game.player.grounded)
    await page.evaluate(() => document.fonts.ready)
    const item = { ...definition, textScale: 1.3, layout: await layout(), mapTracking: false, dash: {}, route: {}, offline: false }
    assert(!item.layout.length, `${name}: ${item.layout.join('; ')}`)
    await page.screenshot({ path: `${out}/${name}-hud.png` })

    await openMap(mobile)
    assert(await page.locator('[data-track-island="7"]').count() === 0, 'locked island has a tracking button')
    const before = await page.evaluate(() => ({ progress: JSON.stringify(window.__game.save.data.islands), xp: window.__game.save.data.xp, pos: window.__game.game.player.position.toArray() }))
    await activate('[data-track-island="0"]', mobile)
    assert(await page.locator('[data-track-island="0"]').getAttribute('aria-pressed') === 'true', 'map selection not marked')
    const tracking = await page.evaluate(() => ({ status: window.__game.game.journeyHud(), progress: JSON.stringify(window.__game.save.data.islands), xp: window.__game.save.data.xp, pos: window.__game.game.player.position.toArray() }))
    assert(tracking.status.trackedIsland === 0, 'map action did not reach Game')
    assert(before.progress === tracking.progress && before.xp === tracking.xp && JSON.stringify(before.pos) === JSON.stringify(tracking.pos), `tracking changed progress or teleported: ${JSON.stringify({ before, tracking })}`)
    const trackSize = await page.locator('[data-track-island="0"]').boundingBox()
    assert(trackSize.width >= 35 && trackSize.height >= 35, 'tracking tap target too small')
    await activate('[data-action="track-auto"]', mobile)
    assert(await page.evaluate(() => window.__game.game.journeyHud().trackedIsland === null), 'auto guide failed')
    await resumeMap(mobile)
    item.mapTracking = true
    await page.waitForFunction(() => window.__game.game.player.grounded)
    await page.evaluate(() => {
      const { game } = window.__game
      game.testJourneyDash = { events: 0, min: 1 }
      const step = game.player.step
      game.player.step = function (...args) {
        const value = step.apply(this, args)
        game.testJourneyDash.min = Math.min(game.testJourneyDash.min, this.dashReadiness)
        if (args[3].some(event => event.type === 'dash')) game.testJourneyDash.events++
        return value
      }
    })
    if (mobile) await activate('[data-touch="dash"]', true)
    else await page.keyboard.press('KeyF')
    await page.waitForFunction(() => window.__game.game.testJourneyDash.events > 0)
    if (mobile) await activate('[data-screen="hud"] [data-action="pause"]', true)
    else await page.keyboard.press('Escape')
    await page.waitForSelector('[data-screen="pause"].is-active')
    const frozen = await page.evaluate(() => ({ readiness: window.__game.game.player.dashReadiness, beacon: window.__game.game.beacon.root.visible }))
    await page.waitForTimeout(1000)
    const afterPause = await page.evaluate(() => ({ readiness: window.__game.game.player.dashReadiness, beacon: window.__game.game.beacon.root.visible }))
    assert(Math.abs(frozen.readiness - afterPause.readiness) < 1e-9, 'cooldown advanced during pause')
    assert(!afterPause.beacon, 'beacon visible during pause')
    await activate('[data-screen="pause"] [data-action="resume"]', mobile)
    await page.waitForFunction(() => document.querySelector('.touch-dash').dataset.state === 'ready')
    item.dash = await page.evaluate(() => ({ ...window.__game.game.testJourneyDash, readiness: window.__game.game.player.dashReadiness, freeze: true }))
    assert(item.dash.min === 0 && item.dash.readiness === 1, 'dash readiness not tied to accepted dash')

    if (name === 'ar-1280x720') {
      await page.evaluate(() => {
        const { game } = window.__game
        const start = game.world.gates[0].clone().multiplyScalar(0.94).setY(1.3)
        game.player.teleport(start)
        game.cam.reset(start)
        game.testJourneyWalk = { running: true, reached: false, distance: 0, minY: 100, kinds: [], previous: start.clone() }
        const drive = () => {
          const state = game.testJourneyWalk
          if (!state.running) return
          const pos = game.player.position
          const target = game.target(pos)
          state.minY = Math.min(state.minY, pos.y)
          state.distance += pos.distanceTo(state.previous)
          state.previous.copy(pos)
          if (target) {
            if (!state.kinds.includes(target.kind)) state.kinds.push(target.kind)
            game.cam.yaw = Math.atan2(-(target.pos.x - pos.x), -(target.pos.z - pos.z))
            if (target.kind === 'decision' && Math.hypot(target.pos.x - pos.x, target.pos.z - pos.z) < 2.5) { state.running = false; state.reached = true; return }
          }
          requestAnimationFrame(drive)
        }
        requestAnimationFrame(drive)
      })
      await page.keyboard.down('KeyW')
      try { await page.waitForFunction(() => window.__game.game.testJourneyWalk.reached, null, { timeout: 20_000 }) }
      finally { await page.keyboard.up('KeyW'); await page.evaluate(() => { window.__game.game.testJourneyWalk.running = false }) }
      item.route.walk = await page.evaluate(() => { const state = window.__game.game.testJourneyWalk; return { reached: state.reached, distance: state.distance, minY: state.minY, kinds: state.kinds } })
      assert(item.route.walk.minY > -2 && item.route.walk.kinds.includes('bridge') && item.route.walk.kinds.includes('decision'), 'guided physical bridge walk fell or skipped route stages')
      await page.screenshot({ path: `${out}/ar-bridge-arrival.png` })
    }

    // Seed a legitimate completed-island fixture; the full progression suite separately answers all stations.
    await page.evaluate(first => {
      const { game, save, progress } = window.__game
      save.update({ islands: { ...save.data.islands, [first.id]: { ...progress.island(0), done: true, decisions: first.decisions, quizBest: 0 } } })
      game.restore()
      const island = game.world.stations.find(station => station.island === 0 && station.kind === 'quiz').pos.clone()
      game.player.teleport(island)
      game.cam.reset(island)
    }, fixtures[0])
    await page.waitForTimeout(100)
    item.route.returnKind = await page.evaluate(() => window.__game.game.target(window.__game.game.player.position)?.kind)
    assert(item.route.returnKind === 'hub', 'automatic next island points across the gap instead of toward plaza')
    await openMap(mobile)
    await activate('[data-track-island="0"]', mobile)
    await resumeMap(mobile)
    await page.waitForFunction(() => window.__game.game.journeyHud().trackedIsland === 0 && document.querySelector('[data-slot="journey-quiz"]').textContent.includes(document.documentElement.lang === 'ar' ? 'خلص' : 'done'))
    const reward = await page.evaluate(() => window.__game.game.target(window.__game.game.player.position)?.kind)
    assert(reward === 'letter' || reward === 'shield', 'completed island tracking does not guide to unfound rewards')
    item.route.revisit = reward

    if (name === 'en-320x568') {
      await page.waitForFunction(() => document.documentElement.dataset.pwaState === 'ready', null, { timeout: 60_000 })
      await context.setOffline(true)
      await page.reload()
      await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
      await activate('[data-screen="title"] [data-action="play"]', true)
      await page.waitForSelector('[data-screen="hud"].is-active')
      await page.waitForFunction(() => window.__game.game.journeyHud().island === 1)
      assert(await page.evaluate(() => window.__game.game.journeyHud().trackedIsland === null), 'temporary tracking incorrectly persisted')
      await openMap(true)
      await activate('[data-track-island="0"]', true)
      await resumeMap(true)
      assert(await page.evaluate(() => window.__game.game.journeyHud().trackedIsland === 0), 'tracking unavailable offline')
      item.offline = true
      await page.screenshot({ path: `${out}/en-offline-tracking.png` })
    }
    result.cases.push(item)
    writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
    console.log(`journey ${name}: PASS`)
    await context.close()
  }
  assert(!result.errors.length, `browser errors: ${result.errors.join('; ')}`)
  console.log(`Journey: all ${definitions.length} cases PASS`)
} catch (error) {
  result.failure = String(error)
  console.error(error)
  await page?.screenshot({ path: `${out}/failure.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  clearTimeout(guard)
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
