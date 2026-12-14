// End-to-end smoke test: builds must already exist in dist/ (`npm run build`).
// Serves dist/, boots the game in headless Chromium, picks a hero, walks, answers a decision
// and quiz through the real UI, switches all current world maps, and fails on any console error.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
mkdirSync(out, { recursive: true })

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: false })
let browser
const guard = setTimeout(() => fail('timed out'), 150_000)

function cleanup() {
  clearTimeout(guard)
  try { server.kill('SIGTERM') } catch {}
}
async function fail(msg) {
  console.error(`smoke: FAIL — ${msg}`)
  await browser?.close().catch(() => {})
  cleanup()
  process.exit(1)
}

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error('preview server did not start')
}

async function openGame(context, errors) {
  const page = await context.newPage()
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e)))
  page.on('response', r => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url()}`))
  await page.goto(url)
  // The 3D bundle streams in behind the title, so wait for it before touching __game.
  await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
  await page.evaluate(async () => {
    await document.fonts.ready
    if (document.documentElement.dir !== 'rtl') throw new Error('page is not RTL')
    const family = getComputedStyle(document.querySelector('.boot-label')).fontFamily
    if (!family.includes('Noto Kufi Arabic')) throw new Error(`Unexpected game font: ${family}`)
    const mark = document.querySelector('.logo-img')
    if (!mark || !mark.complete || mark.naturalWidth < 200) throw new Error('NEXO logo image did not load')
  })
  await page.waitForTimeout(900)
  return page
}

const state = page => page.evaluate(() => {
  const { game, save } = window.__game
  const p = game['player'].root.position
  return { mode: game.mode, xp: save.data.xp, pos: { x: p.x, y: p.y, z: p.z }, island: save.data.islands.mail }
})

try {
  await waitForServer()
  const args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, channel: 'chrome' }))
  const errors = []

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ar-EG' })
  const page = await openGame(ctx, errors)
  await page.screenshot({ path: `${out}/01-title-story.png` })

  // Exercise every current world; finish on story for the gameplay checks below.
  const worlds = await page.locator('.title-worlds [data-theme-pick]').evaluateAll(nodes => nodes.map(node => node.dataset.themePick).filter(id => id !== 'story'))
  for (const [i, id] of [...worlds, 'story'].entries()) {
    const boot = await page.evaluate(() => performance.timeOrigin)
    await page.click(`.title-worlds [data-theme-pick="${id}"]`)
    await page.waitForFunction(({ id, boot }) => performance.timeOrigin !== boot && document.querySelector('[data-screen="title"].is-active') && document.body.dataset.theme === id && window.__game?.save.data.theme === id, { id, boot }, { timeout: 60_000 })
    if ((await page.evaluate(() => document.body.dataset.theme)) !== id) throw new Error(`theme ${id} not applied`)
    if (id !== 'story') await page.screenshot({ path: `${out}/0${2 + i}-title-${id}.png` })
  }

  // Hero select: empty nickname is refused, then a nickname starts the game.
  await page.click('[data-action="play"]')
  await page.waitForSelector('[data-screen="hero"].is-active')
  await page.click('[data-hero="girl"]')
  await page.click('[data-action="hero-go"]')
  if (await page.isHidden('.nick-error')) throw new Error('empty nickname was accepted')
  await page.fill('.nick-input', 'صقر نِكسو')
  await page.screenshot({ path: `${out}/04-hero.png` })
  await page.click('[data-action="hero-go"]')
  await page.waitForSelector('[data-screen="hud"].is-active')

  const before = await state(page)
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(900)
  await page.keyboard.press('Space')
  await page.waitForTimeout(700)
  await page.keyboard.up('KeyW')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/05-hud.png` })
  const after = await state(page)
  const moved = Math.hypot(after.pos.x - before.pos.x, after.pos.z - before.pos.z)
  if (after.mode !== 'playing') throw new Error(`expected playing, got ${after.mode}`)
  if (moved < 2) throw new Error(`player barely moved (${moved.toFixed(2)} m)`)
  console.log(`smoke: moved ${moved.toFixed(1)} m`)

  // Walk (teleport) to the first island's decision mailbox and open it with E.
  await page.evaluate(() => {
    const { game } = window.__game
    const st = game.world.stations.find(s => s.kind === 'decision' && s.island === 0)
    game['player'].teleport(st.pos.clone().setY(st.pos.y + 0.5).add({ x: 1.2, y: 0, z: 0 }))
    for (let i = 0; i < 30; i += 1) game.step(1 / 60)
  })
  await page.waitForTimeout(300)
  await page.keyboard.press('KeyE')
  await page.waitForSelector('[data-screen="dialog"].is-active', { timeout: 5000 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/06-decision.png` })

  // Answer each decision: wrong first (feedback + retry), then the right one.
  const decisionCount = await page.evaluate(() => window.__game.ui['flow'].order.length)
  for (let d = 0; d < decisionCount; d += 1) {
    const correctIndex = await page.evaluate(() => {
      const ui = window.__game.ui
      return ui['currentOptions']().findIndex(o => o.correct)
    })
    const wrongIndex = correctIndex === 0 ? 1 : 0
    if (d === 0) {
      await page.click(`.opt[data-opt="${wrongIndex}"]`)
      await page.waitForSelector('.fb-wrong')
      await page.click('[data-action="flow-retry"]')
    }
    await page.click(`.opt[data-opt="${correctIndex}"]`)
    await page.waitForSelector('.fb-right')
    if (d === 0) await page.screenshot({ path: `${out}/07-feedback.png` })
    await page.click('[data-action="flow-next"]')
    await page.waitForTimeout(200)
  }
  // Info card → back to HUD
  await page.click('[data-action="flow-close"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  const mid = await state(page)
  if (mid.island?.decisions.length !== decisionCount) throw new Error(`decisions not saved: ${JSON.stringify(mid.island)}`)

  // Quiz gate: answer all 5 correctly.
  await page.evaluate(() => {
    const { game, ui } = window.__game
    const st = game.world.stations.find(s => s.kind === 'quiz' && s.island === 0)
    game.mode = 'dialog'
    ui.openStation(st)
  })
  await page.waitForSelector('.quiz-timer')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${out}/08-quiz.png` })
  const quizCount = await page.evaluate(() => window.__game.ui['flow'].qs.length)
  for (let qi = 0; qi < quizCount; qi += 1) {
    const k = await page.evaluate(() => window.__game.ui['currentOptions']().findIndex(o => o.correct))
    await page.click(`.opt[data-opt="${k}"]`, { timeout: 4000 })
    await page.click('[data-action="flow-next"]')
    await page.waitForTimeout(700)
  }
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/09-quiz-result.png` })
  await page.click('[data-action="flow-close"]')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/10-island-done.png` })
  const done = await state(page)
  if (!done.island?.done) throw new Error('island not completed')
  if (!(await page.evaluate(() => window.__game.progress.unlocked(1)))) throw new Error('next island not unlocked')
  if (done.xp <= before.xp) throw new Error('no XP gained')
  await page.click('[data-action="flow-close"]').catch(() => {})
  await page.waitForTimeout(300)

  // Map, guide and settings render.
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-screen="pause"].is-active')
  await page.click('[data-screen="pause"] [data-action="map"]')
  await page.waitForSelector('[data-screen="map"].is-active')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/11-map.png` })
  await page.keyboard.press('Escape')
  await page.click('[data-screen="pause"] [data-action="settings"]')
  await page.waitForSelector('[data-screen="settings"].is-active')
  await page.click('.fs-world [data-theme-pick="neon"]')
  // A different world now owns a different physical map: the owner's layout feature reloads.
  await page.waitForFunction(() => document.querySelector('[data-screen="title"].is-active') && window.__game?.save.data.theme === 'neon', null, { timeout: 60_000 })
  await page.screenshot({ path: `${out}/12-neon-reloaded.png` })
  await page.click('[data-screen="title"] [data-action="play"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/13-hud-neon.png` })
  await page.evaluate(() => window.__game.ui.push('guide'))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/14-guide.png` })

  // Reload keeps progress.
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 40_000 })
  const kept = await page.evaluate(() => window.__game.save.data.islands.mail?.done && window.__game.save.data.theme)
  if (kept !== 'neon') throw new Error('progress or theme not persisted')
  await ctx.close()

  const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-EG' })
  const phonePage = await openGame(phone, errors)
  await phonePage.screenshot({ path: `${out}/15-phone-title.png` })
  await phonePage.tap('[data-action="play"]')
  await phonePage.waitForSelector('[data-screen="hero"].is-active')
  await phonePage.fill('.nick-input', 'نجمة')
  await phonePage.tap('[data-action="hero-go"]')
  await phonePage.waitForSelector('[data-screen="hud"].is-active')
  await phonePage.waitForTimeout(1200)
  await phonePage.screenshot({ path: `${out}/16-phone-hud.png` })
  await phone.close()

  if (errors.length) throw new Error(`console errors:\n  ${errors.join('\n  ')}`)
  await browser.close()
  cleanup()
  console.log(`smoke: OK — screenshots in ${out}/`)
} catch (err) {
  await fail(err?.message ?? String(err))
}
