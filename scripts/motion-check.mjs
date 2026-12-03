// Focused production animation regression. Run after pnpm build; no source or saved user data changes.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 5100 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.MOTION_SHOTS_DIR || 'shots/motion'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' })
const result = { engine: 'Chromium / software WebGL', date: new Date().toISOString(), cases: [], errors: [] }
const assert = (value, message) => { if (!value) throw new Error(message) }
let browser
let activePage
const guard = setTimeout(() => { server.kill(); process.exit(1) }, 240_000)

async function samples(page, count = 18) {
  return page.evaluate(async count => {
    const values = []
    const { game } = window.__game
    const p = game.player
    const owl = game.owl
    const node = name => p.root.getObjectByName(name)
    for (let i = 0; i < count; i += 1) {
      await new Promise(resolve => requestAnimationFrame(resolve))
      const visual = p.root.children[0]
      values.push({
        t: performance.now(), x: p.root.position.x, y: p.root.position.y, z: p.root.position.z,
        speed: p.resolvedSpeed, grounded: p.grounded, dashing: p.dashing, facing: p.facing,
        visual: visual.position.toArray(), arm: node('arm-left').rotation.x,
        knee: node('shin-left').rotation.x, thigh: node('thigh-left').rotation.x,
        wing: owl.root.getObjectByName('owl-wing-left').rotation.z,
        otherWing: owl.root.getObjectByName('owl-wing-right').rotation.z,
        tip: owl.root.getObjectByName('owl-wingtip-left').rotation.z,
        owlState: owl.root.userData.flightState,
      })
    }
    return values
  }, count)
}
function validateFrames(frames, label) {
  for (const value of frames) {
    for (const key of ['x','y','z','speed','facing','arm','knee','thigh','wing','tip']) assert(Number.isFinite(value[key]), `${label}: nonfinite ${key}`)
    assert(value.visual[0] === 0 && value.visual[2] === 0, `${label}: visual root drift`)
    assert(Math.abs(value.visual[1]) <= 0.101, `${label}: excessive vertical bob`)
    assert(Math.abs(value.wing + value.otherWing) < 1e-8, `${label}: asymmetric wings`)
  }
}
async function reset(page, flying = false, hero = 'boy') {
  await page.evaluate(({ flying, hero }) => {
    const { game, save } = window.__game
    save.update({ xp: flying ? 1000 : 0 })
    game.setHero(hero)
    game.player.teleport(game.world.spawn)
    game.player.facing = 0
    game.input.move.x = game.input.move.y = 0
    game.cam.yaw = 0
    game.mode = 'playing'
    game.snapOwl(game.world.spawn)
  }, { flying, hero })
  await page.waitForTimeout(600)
  await page.waitForFunction(() => window.__game.game.player.grounded)
  await page.evaluate(() => { window.__game.game.testMotion = { peak: 0, airborne: false, events: {}, owlEvents: {} } })
}

try {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try { if ((await fetch(url)).ok) break } catch {}
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  browser = await chromium.launch({ args: ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  for (const [name, width, height, mobile] of [['desktop',1280,720,false], ['phone',390,844,true]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, locale: 'ar-EG', deviceScaleFactor: 1 })
    await context.addInitScript(() => localStorage.setItem('nexo.save', JSON.stringify({ version: 2, muted: true, quality: 'low', companion: 'rafeeq' })))
    const page = await context.newPage()
    activePage = page
    page.on('pageerror', error => result.errors.push(String(error)))
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()) })
    await page.goto(url)
    // The 3D bundle streams in behind the title, so wait for it before touching __game.
    await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
    await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60_000 })
    await page.click('[data-action="play"]')
    await page.waitForSelector('[data-screen="hero"].is-active')
    await page.fill('.nick-input', 'اختبار الحركة')
    await page.click('[data-action="hero-go"]')
    await page.waitForSelector('[data-screen="hud"].is-active')
    // Desktop close-up uses the live rig. Phone retains its native collision-aware camera.
    await page.evaluate(mobile => {
      const { game } = window.__game
      game.tutorial = null
      game.testMotion = { peak: 0, airborne: false, events: {}, owlEvents: {} }
      const react = game.owl.react
      game.owl.react = function (event) {
        const events = game.testMotion.owlEvents
        events[event] = (events[event] || 0) + 1
        return react.call(this, event)
      }
      const step = game.player.step
      game.player.step = function (...args) {
        const result = step.apply(this, args)
        game.testMotion.peak = Math.max(game.testMotion.peak, this.resolvedSpeed)
        game.testMotion.airborne ||= !this.grounded
        return result
      }
      const onEvent = game.onPlayerEvent
      game.onPlayerEvent = function (event, position) {
        const events = this.testMotion.events
        events[event.type] = (events[event.type] || 0) + 1
        return onEvent.call(this, event, position)
      }
      if (!mobile) {
        game.cam.update = function (target) {
          const yaw = game.player.facing
          this.camera.position.set(target.x - Math.sin(yaw) * 4.2, target.y + 0.75, target.z - Math.cos(yaw) * 4.2)
          this.camera.lookAt(target.x, target.y + 0.1, target.z)
        }
      }
    }, mobile)
    await reset(page)
    const idle = await samples(page)
    validateFrames(idle, name + ' idle')
    assert(idle.every(value => value.owlState === 'perched'), 'owl should perch before level five')
    await page.screenshot({ path: `${out}/${name}-perched.png` })

    await page.keyboard.down('KeyW')
    await page.waitForTimeout(350)
    const walk = await samples(page)
    await page.keyboard.up('KeyW')
    validateFrames(walk, name + ' walk')
    assert(await page.evaluate(() => window.__game.game.testMotion.peak > 3), 'walking did not resolve physical travel')
    assert(new Set(walk.map(value => value.arm.toFixed(2))).size > 3, 'walk arms are not animated')
    await page.screenshot({ path: `${out}/${name}-walk.png` })

    await reset(page, true, 'girl')
    await page.keyboard.down('ShiftLeft')
    // Strafe across the clear front of the plaza, not toward its central pillar.
    await page.keyboard.down('KeyA')
    await page.waitForTimeout(150)
    const run = await samples(page, 12)
    await page.screenshot({ path: `${out}/${name}-run-flight.png` })
    await page.keyboard.up('KeyA')
    await page.keyboard.up('ShiftLeft')
    validateFrames(run, name + ' run')
    const runningPhysics = await page.evaluate(() => window.__game.game.testMotion)
    assert(runningPhysics.peak > 7, 'sprint did not reach run speed')
    assert(run.every(value => value.owlState === 'flying'), 'level five flight not active')
    assert(new Set(run.map(value => value.wing.toFixed(2))).size > 5, 'wings did not flap')
    assert(run.some(value => Math.abs(value.wing - value.tip) > 0.1), 'wing tips did not articulate')

    await reset(page, true, 'girl')
    await page.keyboard.down('Space')
    const jump = await samples(page, 12)
    await page.screenshot({ path: `${out}/${name}-jump.png` })
    await page.keyboard.up('Space')
    await page.waitForTimeout(900)
    const land = await samples(page, 8)
    validateFrames(jump.concat(land), name + ' jump/land')
    const jumpingPhysics = await page.evaluate(() => window.__game.game.testMotion)
    assert(jumpingPhysics.events.jump > 0 && jumpingPhysics.airborne, 'jump never became airborne in physics')
    assert(jumpingPhysics.owlEvents.jump > 0, 'jump reaction never reached the live owl')
    assert(land.some(value => value.grounded), 'player did not land')

    await reset(page, true)
    await page.keyboard.down('KeyD')
    await page.waitForTimeout(100)
    await page.keyboard.down('KeyF')
    const dash = await samples(page, 6)
    await page.keyboard.up('KeyF')
    await page.keyboard.up('KeyD')
    validateFrames(dash, name + ' turn/dash')
    // A 160ms dash can start and hit a wall between software-WebGL render frames.
    assert(await page.evaluate(() => window.__game.game.testMotion.events.dash > 0), 'dash input did not reach the physics simulation')

    const recovery = await page.evaluate(() => {
      const { game } = window.__game
      game.input.move.x = game.input.move.y = 0
      game.testMotion.owlEvents = {}
      game.player.safe.set(0, -100, 9)
      game.player.teleport(game.world.spawn.clone().setY(-100))
      for (let i = 0; i < 6; i += 1) game.step(1 / 60)
      return { position: game.player.position.toArray(), safe: game.player.safe.toArray(), reactions: game.testMotion.owlEvents }
    })
    assert(recovery.position[1] > -18 && recovery.safe[1] > -18, 'rescue reused an invalid recovery point')
    assert(recovery.reactions.fall === 1, 'rescue did not emit exactly one fall reaction')

    // A slow software-GPU sample can carry the dash off an edge. Test paused gait on solid
    // ground; a frozen airborne arm pose is not running in place.
    await reset(page, true)
    await page.keyboard.down('KeyA')
    await page.waitForTimeout(180)
    await page.keyboard.up('KeyA')
    await page.evaluate(() => window.__game.game.pause())
    await page.waitForTimeout(900)
    const stopped = await samples(page, 8)
    assert(Math.abs(stopped.at(-1).arm) < 0.05, 'paused hero kept running in place')

    await reset(page, true)
    // Use the normal pause action so pointer lock is released before clicking a menu.
    await page.keyboard.press('Escape')
    await page.waitForSelector('[data-screen="pause"].is-active')
    await page.click('[data-screen="pause"] [data-action="settings"]')
    if (!(await page.evaluate(() => window.__game.save.data.reducedMotion))) {
      await page.click('[data-screen="settings"] .toggle[data-setting="reducedMotion"]')
    }
    await page.waitForFunction(() => window.__game.game.reducedMotion && window.__game.save.data.reducedMotion)
    await page.evaluate(() => { window.__game.ui.show('hud'); window.__game.game.resume() })
    await page.waitForTimeout(800)
    assert(await page.evaluate(() => window.__game.game.reducedMotion), 'saved reduced-motion setting was not applied')
    const quiet = await samples(page, 12)
    validateFrames(quiet, name + ' reduced motion')
    // Exponential landing recovery can leave a sub-pixel floating-point residue, not a new bob.
    assert(quiet.every(value => Math.abs(value.visual[1]) < 1e-5), 'reduced motion still bobs')
    assert(Math.max(...quiet.map(value => value.wing)) - Math.min(...quiet.map(value => value.wing)) < 0.001, 'reduced-motion flapping is not quiet')
    await page.screenshot({ path: `${out}/${name}-reduced-motion.png` })

    await page.evaluate(() => { window.__game.input.unlockPointer(); window.__game.game.pause(); window.__game.ui.push('companions') })
    await page.waitForFunction(() => document.querySelectorAll('[data-companion] img[src^="data:image/png"]').length === 12, null, { timeout: 30_000 })
    const portraits = await page.evaluate(async () => {
      const images = [...document.querySelectorAll('[data-companion] img')]
      await Promise.all(images.map(image => image.decode()))
      return images.map(image => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 160
        const context = canvas.getContext('2d')
        context.drawImage(image, 0, 0, 160, 160)
        const data = context.getImageData(0, 0, 160, 160).data
        let visible = 0
        let edge = 0
        for (let pixel = 0; pixel < 160 * 160; pixel += 1) {
          if (data[pixel * 4 + 3] <= 8) continue
          visible += 1
          const x = pixel % 160
          const y = Math.floor(pixel / 160)
          if (x < 2 || x > 157 || y < 2 || y > 157) edge += 1
        }
        return { id: image.closest('[data-companion]').dataset.companion, visible, edge }
      })
    })
    assert(portraits.every(portrait => portrait.visible > 500 && portrait.edge === 0), 'a companion portrait is blank or clipped')
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${out}/${name}-companions.png` })
    const all = { idle, walk, run, jump, land, dash, stopped, quiet }
    result.cases.push({ name, viewport: [width, height], portraits, runningPhysics, jumpingPhysics, recovery, ...all })
    await context.close()
    console.log(`motion-check: ${name} OK — idle, perch, walk, run, turn/dash, jump/land, flight, pause, reduced motion, 12 portraits`)
  }
  assert(result.errors.length === 0, result.errors.join('\n'))
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  console.log(`motion-check: OK — evidence in ${out}/`)
} catch (error) {
  result.failure = String(error)
  if (activePage && !activePage.isClosed()) {
    await activePage.screenshot({ path: `${out}/failure.png` }).catch(() => {})
    result.debug = await activePage.evaluate(() => {
      const button = document.querySelector('[data-setting="reducedMotion"]')
      const box = button?.getBoundingClientRect()
      return {
        mode: window.__game?.game.mode,
        motion: window.__game?.game.testMotion,
        player: window.__game ? {
          position: window.__game.game.player.position.toArray(),
          safe: window.__game.game.player.safe.toArray(),
          grounded: window.__game.game.player.grounded,
          arm: window.__game.game.player.root.getObjectByName('arm-left').rotation.x,
        } : null,
        locked: document.pointerLockElement?.id,
        reducedMotion: window.__game?.game.reducedMotion,
        savedReducedMotion: window.__game?.save.data.reducedMotion,
        button: box?.toJSON(),
        hit: box ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.outerHTML.slice(0, 300) : null,
      }
    }).catch(() => null)
  }
  writeFileSync(`${out}/results.json`, JSON.stringify(result, null, 2) + '\n')
  console.error(error)
  process.exitCode = 1
} finally {
  clearTimeout(guard)
  await browser?.close()
  server.kill()
}
