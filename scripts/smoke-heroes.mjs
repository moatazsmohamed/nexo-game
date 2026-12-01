// Focused real-UI E2E; build dist first. Run: node scripts/smoke-heroes.mjs
// CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium uses the installed sandbox browser.
// SHOTS_DIR=/absolute/path optionally writes heroes-roster.png and heroes-world.png.
// No dev server, account login, campaign replay, or changes to the application's save API.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../', import.meta.url))
const port = 4800 + Math.floor(Math.random() * 700)
const url = `http://127.0.0.1:${port}/`
const heroes = ['boy', 'girl', 'farida', 'younes', 'salma']
const names = {
  ar: { boy: 'البطل', girl: 'البطلة', farida: 'فريدة', younes: 'يونس', salma: 'سلمى' },
  en: { boy: 'Hero', girl: 'Heroine', farida: 'Farida', younes: 'Younes', salma: 'Salma' },
}
const shots = process.env.SHOTS_DIR ? resolve(process.env.SHOTS_DIR) : null
const errors = []
let server
let browser
const guard = setTimeout(() => {
  console.error('smoke-heroes: FAIL — timed out')
  server?.kill('SIGTERM')
  void browser?.close().finally(() => process.exit(1))
  if (!browser) process.exit(1)
}, 240_000)

const screen = (page, id) => page.waitForSelector(`[data-screen="${id}"].is-active[aria-hidden="false"]`)
const control = (id, action) => `[data-screen="${id}"] [data-action="${action}"]`
const activate = (page, selector, touch = false) => touch ? page.tap(selector) : page.click(selector)
const invariant = data => Object.fromEntries(Object.entries(data).filter(([key]) => !['hero', 'playSeconds'].includes(key)))
const readSave = page => page.evaluate(() => ({ memory: window.__game.save.data, disk: JSON.parse(localStorage.getItem('nexo.save')) }))

async function waitForServer() {
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null) throw new Error(`preview exited (${server.exitCode})`)
    try { if ((await fetch(url)).ok) return } catch {}
    await new Promise(r => setTimeout(r, 200))
  }
  throw new Error('preview server did not start')
}

async function ready(page, locale) {
  await screen(page, 'title')
  await page.waitForFunction(() => !!window.__game?.game?.player)
  await page.evaluate(async () => { await document.fonts.ready })
  assert.deepEqual(await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir })),
    { lang: locale, dir: locale === 'ar' ? 'rtl' : 'ltr' }, 'incorrect document language/direction')
}

async function open(context, locale) {
  const page = await context.newPage()
  page.setDefaultTimeout(12_000)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`) })
  page.on('requestfailed', r => {
    // Language switching intentionally aborts requests from the document it replaces.
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`${r.url()}: ${r.failure()?.errorText}`)
  })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await ready(page, locale)
  return page
}

async function fits(page, selector, label) {
  const el = page.locator(selector)
  await el.scrollIntoViewIfNeeded()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: document horizontal overflow`)
  assert.ok(await el.evaluate(el => {
    const r = el.getBoundingClientRect()
    const x = Math.max(0, r.left) + Math.min(r.width, innerWidth - Math.max(0, r.left)) / 2
    const y = Math.max(0, r.top) + Math.min(r.height, innerHeight - Math.max(0, r.top)) / 2
    const hit = document.elementFromPoint(x, y)
    return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1
      && el.scrollWidth <= el.clientWidth + 1 && !!hit && (hit === el || el.contains(hit))
  }), `${label}: control clipped or covered after scrolling`)
}

async function roster(page, attr, locale, theme) {
  const selector = `[${attr}]`
  assert.equal(await page.locator(selector).count(), 5, `${locale}/${theme}: expected five ${attr} cards (rebuild dist if stale)`)
  assert.deepEqual((await page.locator(selector).evaluateAll((els, attr) => els.map(el => el.getAttribute(attr)), attr)).sort(),
    [...heroes].sort(), `${locale}/${theme}: incorrect hero IDs`)
  await page.waitForFunction(({ attr, theme }) => [...document.querySelectorAll(`[${attr}]`)].every(el => {
    const img = el.querySelector('img')
    return img?.complete && img.naturalWidth > 0 && img.getAttribute('src')?.endsWith(`portrait-${el.getAttribute(attr)}-${theme}.webp`)
  }), { attr, theme })
  for (const id of heroes) {
    const card = page.locator(`[${attr}="${id}"]`)
    assert.equal((await card.locator('b').first().textContent()).trim(), names[locale][id], `${locale}: incorrect ${id} name`)
    assert.equal(await card.evaluate(el => el.tagName), 'BUTTON', `${id}: not a native keyboard button`)
    assert.ok(['true', 'false'].includes(await card.getAttribute('aria-pressed')), `${id}: missing selection state`)
    await fits(page, `[${attr}="${id}"]`, `${locale}/${theme}/${id}`)
  }
  assert.equal(await page.locator(`${selector}[aria-pressed="true"]`).count(), 1, 'roster must have exactly one selected hero')
}

// Native Tab must reach every hero without visiting an inert/hidden background screen.
async function keyboardRoster(page, attr) {
  const first = page.locator(`[${attr}]`).first()
  await first.focus()
  const visited = new Set()
  for (let i = 0; i < 70 && visited.size < 5; i += 1) {
    const active = await page.evaluate(attr => {
      const el = document.activeElement
      return { id: el?.getAttribute(attr), exposed: !!el?.closest('[data-screen].is-active[aria-hidden="false"]') }
    }, attr)
    assert.ok(active.exposed, 'Tab escaped to an inactive screen')
    if (active.id) visited.add(active.id)
    await page.keyboard.press('Tab')
  }
  assert.deepEqual([...visited].sort(), [...heroes].sort(), 'Tab cannot reach all hero cards')
  // Roster left/right and up/down navigation should keep focus on real roster buttons.
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) {
    await first.focus()
    await first.scrollIntoViewIfNeeded()
    const before = await first.getAttribute(attr)
    await page.keyboard.press(key)
    const after = await page.evaluate(attr => document.activeElement?.getAttribute(attr), attr)
    assert.ok(after && after !== before && heroes.includes(after), `${key}: did not navigate the roster`)
    await fits(page, `[${attr}="${after}"]`, `${key} focused card`)
  }
}

async function theme(page, id, touch = false) {
  await activate(page, `[data-screen="settings"] [data-theme-pick="${id}"]`, touch)
  await page.waitForFunction(id => document.body.dataset.theme === id && window.__game.save.data.theme === id, id)
}

async function physics(page) {
  return page.evaluate(() => {
    const p = window.__game.game.player
    return {
      mode: window.__game.game.mode,
      root: p.root.uuid, position: p.root.position.toArray(),
      body: p.body.handle, collider: p.collider.handle,
      translation: p.body.translation(), next: p.body.nextTranslation(), rotation: p.body.rotation(),
      linvel: p.body.linvel(), velocity: p.velocity.toArray(), facing: p.facing,
      grounded: p.grounded, dashing: p.dashing, safe: p.safe.toArray(),
      capsule: { radius: p.collider.radius(), halfHeight: p.collider.halfHeight(), friction: p.collider.friction(),
        restitution: p.collider.restitution(), sensor: p.collider.isSensor(), groups: p.collider.collisionGroups() },
    }
  })
}

async function avatar(page, id) {
  const visual = await page.evaluate(() => {
    const root = window.__game.game.player.root
    const matches = []
    root.traverse(node => { if (node.name === 'player-avatar') matches.push(node) })
    const model = matches[0]
    let meshes = 0
    model?.traverse(node => { if (node.isMesh && node.geometry && node.material) meshes += 1 })
    return { count: matches.length, hero: model?.userData.hero, meshes }
  })
  assert.equal(visual.count, 1, 'expected one named player-avatar under player.root')
  assert.equal(visual.hero, id, 'saved choice did not update the actual 3D avatar')
  assert.ok(visual.meshes > 0, '3D avatar has no renderable meshes')
  assert.equal((await readSave(page)).memory.hero, id)
}

async function switchHero(page, id, touch = false) {
  const before = await readSave(page)
  const bodyBefore = await physics(page)
  assert.equal(bodyBefore.mode, 'paused', 'hero changes must be tested while paused')
  await fits(page, `[data-settings-hero="${id}"]`, `${id} settings selection`)
  if (touch) await page.tap(`[data-settings-hero="${id}"]`)
  else {
    await page.locator(`[data-settings-hero="${id}"]`).focus()
    await page.keyboard.press('Space')
  }
  await page.waitForFunction(id => window.__game.save.data.hero === id, id)
  await avatar(page, id)
  const after = await readSave(page)
  assert.equal(after.disk.hero, id, 'hero was not persisted immediately')
  assert.deepEqual(invariant(after.memory), invariant(before.memory), `${id}: changed save fields beyond hero/playSeconds`)
  assert.deepEqual(invariant(after.disk), invariant(before.disk), `${id}: changed stored progress/settings`)
  assert.deepEqual(after.disk, after.memory, `${id}: stored and in-memory save disagree`)
  const bodyAfter = await physics(page)
  // Render interpolation can move the root by one sub-frame while physics is paused.
  const { position: oldPosition, ...oldBody } = bodyBefore
  const { position: newPosition, ...newBody } = bodyAfter
  assert.deepEqual(newBody, oldBody, `${id}: changed physics, capsule, controller state or root identity`)
  assert.ok(newPosition.every((v, i) => Math.abs(v - oldPosition[i]) < 0.035), `${id}: moved the player root while paused`)
  assert.equal(await page.locator(`[data-settings-hero="${id}"]`).getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('[data-settings-hero][aria-pressed="true"]').count(), 1)
  // Idempotent reselection must not mutate progress or add duplicate avatar groups.
  await activate(page, `[data-settings-hero="${id}"]`, touch)
  await avatar(page, id)
  assert.deepEqual(invariant((await readSave(page)).memory), invariant(before.memory))
}

async function pausedSettings(page, touch = false) {
  // During mouse-look the canvas owns the pointer; desktop players pause with Escape.
  if (touch) await page.tap(control('hud', 'pause'))
  else await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await activate(page, control('pause', 'settings'), touch)
  await screen(page, 'settings')
  await page.waitForFunction(() => window.__game.game.mode === 'paused')
}

async function language(page, locale, touch = false) {
  await Promise.all([
    page.waitForEvent('load'),
    activate(page, `[data-setting="locale"] [data-value="${locale}"]`, touch),
  ])
  await ready(page, locale)
}

try {
  assert.ok(existsSync(resolve(root, 'dist/index.html')), 'missing dist/index.html; run pnpm build first')
  if (shots) mkdirSync(shots, { recursive: true })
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
  const page = await open(desktop, 'ar')
  await page.click("[data-screen='title'] [data-adventure-mode='classic']")
  // Keep software-rendered smoke deterministic; preferences are changed through real Settings.
  await page.click(control('title', 'settings'))
  await screen(page, 'settings')
  await page.click('[data-setting="quality"] [data-value="low"]')
  if ((await readSave(page)).memory.autoQuality) await page.click('[data-setting="autoQuality"]')
  await page.click(control('settings', 'back'))
  for (const id of ['story', 'neon', 'paper']) {
    await screen(page, 'title')
    await page.click(`.title-worlds [data-theme-pick="${id}"]`)
    await page.click(control('title', 'play'))
    await screen(page, 'hero')
    await roster(page, 'data-hero', 'ar', id)
    await keyboardRoster(page, 'data-hero')
    await page.click(control('hero', 'back'))
  }
  await page.click('.title-worlds [data-theme-pick="story"]')
  await page.click(control('title', 'play'))
  await screen(page, 'hero')
  await page.locator('[data-hero="farida"]').focus()
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('[data-hero="farida"]').getAttribute('aria-pressed'), 'true')
  await page.locator(control('hero', 'hero-go')).focus()
  await page.keyboard.press('Enter')
  assert.ok(await page.locator('.nick-error').isVisible(), 'empty nickname accepted')
  await page.fill('.nick-input', 'فريدة نكسو')
  assert.ok(await page.locator('.nick-error').isHidden(), 'a corrected nickname still shows an error')
  if (shots) {
    await page.mouse.move(8, 8)
    await page.locator('.nick-input').blur()
    await page.screenshot({ path: resolve(shots, 'heroes-roster.png') })
  }
  await page.locator('.nick-input').focus()
  await page.keyboard.press('Enter')
  await screen(page, 'hud')
  await page.waitForFunction(() => window.__game.game.mode === 'playing')
  await avatar(page, 'farida')
  assert.equal((await readSave(page)).memory.playerName, 'فريدة نكسو')
  const start = await physics(page)
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(pos => {
      const p = window.__game.game.player.body.translation()
      return Math.hypot(p.x - pos.x, p.z - pos.z) > 1.2
    }, start.translation)
  } finally { await page.keyboard.up('KeyW') }
  await page.waitForTimeout(200)
  if (shots) await page.screenshot({ path: resolve(shots, 'heroes-world.png') })
  await page.keyboard.press('Escape')
  await screen(page, 'pause')
  await page.click(control('pause', 'settings'))
  await screen(page, 'settings')
  await roster(page, 'data-settings-hero', 'ar', 'story')
  await keyboardRoster(page, 'data-settings-hero')
  await switchHero(page, 'younes')
  const beforeLanguage = (await readSave(page)).memory
  await language(page, 'en')
  const english = (await readSave(page)).memory
  assert.equal(english.hero, 'younes', 'latest hero lost on language reload')
  assert.deepEqual({ ...invariant(english), locale: 'ar' }, invariant(beforeLanguage), 'language reload changed progress/settings')
  await page.click(control('title', 'play'))
  await screen(page, 'hud')
  await avatar(page, 'younes')
  await pausedSettings(page)
  for (const id of ['story', 'neon', 'paper']) {
    await theme(page, id)
    await roster(page, 'data-settings-hero', 'en', id)
  }
  const baseSave = (await readSave(page)).memory
  const mobileState = await desktop.storageState()
  await desktop.close()
  console.log('smoke-heroes: AR new-player roster (three themes), keyboard Farida/start/movement, paused Younes and EN reload')

  const phone = await browser.newContext({ storageState: mobileState, viewport: { width: 390, height: 740 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB' })
  const mobile = await open(phone, 'en')
  await mobile.tap(control('title', 'play'))
  await screen(mobile, 'hud')
  await avatar(mobile, 'younes')
  await pausedSettings(mobile, true)
  await roster(mobile, 'data-settings-hero', 'en', 'paper')
  await switchHero(mobile, 'salma', true)
  await mobile.setViewportSize({ width: 740, height: 390 })
  await roster(mobile, 'data-settings-hero', 'en', 'paper')
  await mobile.tap(control('settings', 'back'))
  await screen(mobile, 'pause')
  await mobile.tap(control('pause', 'resume'))
  await screen(mobile, 'hud')
  await avatar(mobile, 'salma')
  await pausedSettings(mobile, true)
  const beforeArabic = (await readSave(mobile)).memory
  await language(mobile, 'ar', true)
  assert.equal((await readSave(mobile)).memory.hero, 'salma', 'touch hero lost on Arabic reload')
  assert.deepEqual({ ...invariant((await readSave(mobile)).memory), locale: 'en' }, invariant(beforeArabic))
  await mobile.tap(control('title', 'play'))
  await screen(mobile, 'hud')
  await avatar(mobile, 'salma')
  await pausedSettings(mobile, true)
  await mobile.setViewportSize({ width: 360, height: 640 })
  await roster(mobile, 'data-settings-hero', 'ar', 'paper')
  const latest = (await readSave(mobile)).memory
  await mobile.reload()
  await ready(mobile, 'ar')
  assert.deepEqual(invariant((await readSave(mobile)).memory), invariant(latest), 'ordinary reload changed saved data')
  assert.equal((await readSave(mobile)).memory.hero, 'salma', 'ordinary reload lost Salma')
  await mobile.tap(control('title', 'play'))
  await screen(mobile, 'hud')
  await avatar(mobile, 'salma')
  await phone.close()
  console.log('smoke-heroes: EN/AR touch Salma, paused save/physics isolation, portrait/landscape/narrow controls and persistent reload')

  // Isolated fixtures represent pre-roster version-2 saves. Only fixture setup writes storage;
  // every actual selection, language change and resume above is a normal player action.
  for (const [id, locale] of [['boy', 'en'], ['girl', 'ar']]) {
    const legacy = { ...baseSave, hero: id, locale, playerName: `Legacy ${id}`, theme: 'story',
      xp: 125, badges: ['first'], correct: 2, answered: 3, playSeconds: 42, tutorialDone: true,
      islands: { mail: { shields: [0], letters: [1], decisions: ['old-letter'], quizBest: 2, done: true } },
      bonus: ['mail'], leaderboard: [{ name: 'Older player', score: 3, seconds: 15, at: 123 }] }
    delete legacy.storyLanternDone
    delete legacy.paperPostDone
    delete legacy.deskCases
    delete legacy.adventureMode
    delete legacy.district
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: locale === 'en' ? 'en-GB' : 'ar-EG' })
    await context.addInitScript(data => {
      if (!localStorage.getItem('nexo.save')) localStorage.setItem('nexo.save', JSON.stringify(data))
    }, legacy)
    const old = await open(context, locale)
    const loaded = (await readSave(old)).memory
    assert.equal(loaded.adventureMode, 'classic', `legacy ${id}: missing mode did not preserve classic`)
    for (const key of ['hero', 'xp', 'badges', 'islands', 'correct', 'answered', 'bonus', 'leaderboard', 'playerName']) {
      assert.deepEqual(loaded[key], legacy[key], `legacy ${id}: lost ${key}`)
    }
    await old.locator(control('title', 'play')).focus()
    await old.keyboard.press('Enter')
    await screen(old, 'hud')
    await avatar(old, id)
    await old.keyboard.press('Escape')
    await screen(old, 'pause')
    await old.click(control('pause', 'settings'))
    await screen(old, 'settings')
    await roster(old, 'data-settings-hero', locale, 'story')
    // Persist parser defaults through the UI before comparing an old sparse disk record
    // against a full SaveData record; schema normalization is not a hero-side effect.
    await theme(old, 'story')
    await switchHero(old, 'farida')
    await old.reload()
    await ready(old, locale)
    assert.equal((await readSave(old)).memory.hero, 'farida', `legacy ${id}: new selection did not survive reload`)
    assert.deepEqual((await readSave(old)).memory.islands, legacy.islands)
    if (locale === 'en') {
      // A fresh EN form is reached by an isolated new-player fixture, not a reset of real progress.
      await context.close()
      const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' })
      await fresh.addInitScript(() => {
        if (!localStorage.getItem('nexo.save')) localStorage.setItem('nexo.save', JSON.stringify({ version: 2, locale: 'en', quality: 'low', autoQuality: false }))
      })
      const form = await open(fresh, 'en')
      await form.click("[data-screen='title'] [data-adventure-mode='classic']")
      for (const themeId of ['story', 'neon', 'paper']) {
        await form.click(`.title-worlds [data-theme-pick="${themeId}"]`)
        await form.click(control('title', 'play'))
        await screen(form, 'hero')
        await roster(form, 'data-hero', 'en', themeId)
        await keyboardRoster(form, 'data-hero')
        await form.click(control('hero', 'back'))
        await screen(form, 'title')
      }
      await fresh.close()
    } else await context.close()
  }
  assert.deepEqual(errors, [], 'browser errors or missing assets')
  console.log(`smoke-heroes: OK — all five localized heroes in all three themes; real keyboard/touch flows; stable physics/progress; old boy/girl saves${shots ? `; screenshots in ${shots}` : ''}`)
} catch (error) {
  console.error(`smoke-heroes: FAIL — ${error.stack ?? error}`)
  if (errors.length) console.error('Browser diagnostics:', errors)
  process.exitCode = 1
} finally {
  clearTimeout(guard)
  await browser?.close().catch(() => {})
  server?.kill('SIGTERM')
}
