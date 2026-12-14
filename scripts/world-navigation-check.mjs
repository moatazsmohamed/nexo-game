// Production integration check for each actual world map; local isolated test saves only.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 5400 + Math.floor(Math.random() * 400)
const url = `http://127.0.0.1:${port}/`
const out = process.env.WORLD_SHOTS_DIR || 'shots/journey-worlds'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' })
const result = { date: new Date().toISOString(), engine: 'Chromium / software WebGL', worlds: [], errors: [] }
const assert = (value, message) => { if (!value) throw new Error(message) }
let browser, page
const guard = setTimeout(() => { server.kill(); process.exit(1) }, 240_000)
try {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) break } catch {}
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  for (const theme of ['story', 'neon', 'paper', 'robots', 'ocean']) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-GB', deviceScaleFactor: 1 })
    await context.addInitScript(theme => localStorage.setItem('nexo.save', JSON.stringify({ version: 2, theme, locale: 'en', quality: 'low', muted: true, started: true, playerName: 'World Route', tutorialDone: true, hints: false })), theme)
    page = await context.newPage()
    page.on('pageerror', error => result.errors.push(String(error)))
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()) })
    await page.goto(url)
    // The 3D bundle streams in behind the title, so wait for it before touching __game.
    await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
    await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
    assert(await page.locator('.title-worlds [data-theme-pick]').count() === 5, 'world picker lost a world during merge')
    await page.click('[data-screen="title"] [data-action="play"]')
    await page.waitForSelector('[data-screen="hud"].is-active')
    await page.waitForFunction(() => window.__game.game.player.grounded)
    const checks = await page.evaluate(() => {
      const { game, save } = window.__game
      const places = game.world.islandPlaces
      const start = game.player.position.clone()
      const before = JSON.stringify(save.data.islands)
      const xp = save.data.xp
      const endpoints = index => {
        const island = places[index]
        const direction = start.clone().set(island.x, 0, island.z).normalize()
        return {
          from: direction.clone().multiplyScalar(14.4),
          to: direction.clone().multiplyScalar(Math.hypot(island.x, island.z) - island.r + 0.6).setY(island.top),
        }
      }
      const first = endpoints(0), second = endpoints(1)
      const hub = game.target(start)
      const midpoint = first.from.clone().lerp(first.to, 0.5)
      game.player.teleport(midpoint.clone().setY(midpoint.y + 1))
      const outbound = game.target(game.player.position)
      const otherCentre = start.clone().set(places[1].x, places[1].top + 1, places[1].z)
      game.player.teleport(otherCentre)
      const returning = game.target(game.player.position)
      game.player.teleport(midpoint.clone().setY(midpoint.y + 1))
      game.cam.reset(game.player.position)
      return {
        layout: game.world.layoutId, count: places.length,
        hub: hub?.pos.distanceTo(first.from) < 1e-6,
        outbound: outbound?.kind === 'bridge' && outbound.pos.distanceTo(first.to) < 1e-6,
        returning: returning?.kind === 'hub' && returning.pos.distanceTo(second.to) < 1e-6,
        untouched: before === JSON.stringify(save.data.islands) && xp === save.data.xp,
        firstGate: first.from.toArray(), firstExit: first.to.toArray(),
      }
    })
    assert(checks.count === 8 && checks.hub && checks.outbound && checks.returning && checks.untouched, `${theme}: wrong actual-map routing ${JSON.stringify(checks)}`)
    // Wait for a render after the test-only teleports, including on busy software WebGL.
    await page.waitForFunction(() => {
      const { game } = window.__game
      const target = game.target(game.playerPosition)
      return game.beacon.root.visible && target && Math.hypot(game.beacon.root.position.x - target.pos.x, game.beacon.root.position.z - target.pos.z) < 1e-6
    }, null, { timeout: 15_000 })
    const beacon = true
    await page.screenshot({ path: `${out}/${theme}-bridge.png` })
    result.worlds.push({ theme, ...checks, beacon })
    console.log(`world navigation ${theme}/${checks.layout}: PASS`)
    await context.close()
  }
  assert(!result.errors.length, result.errors.join('; '))
  console.log('World navigation: all five maps PASS')
} catch (error) {
  result.failure = String(error)
  console.error(error)
  await page?.screenshot({ path: `${out}/failure.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  clearTimeout(guard)
  await browser?.close()
  server.kill()
}
