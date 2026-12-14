// Production-only responsive + offline + touch regression suite. Run after pnpm build.
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { chromium } from 'playwright'

const root = resolve('dist')
const output = resolve(process.env.MOBILE_SHOTS_DIR || 'shots/mobile')
mkdirSync(output, { recursive: true })
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }
const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  let relative = pathname.replace(/^\/nexo\//, '/').replace(/^\//, '')
  if (!relative || pathname === '/nexo/') relative = 'index.html'
  const file = resolve(root, relative)
  if (!file.startsWith(root + '/') || !existsSync(file)) { res.writeHead(404); res.end('Not found'); return }
  res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`
const args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const browser = await chromium.launch({ args })
const results = { engine: 'Chromium', startedAt: new Date().toISOString(), cases: [], offline: {}, touch: {}, errors: [] }
const sizes = process.env.MOBILE_SIZES ? JSON.parse(process.env.MOBILE_SIZES) : [[320,568],[360,640],[375,667],[390,844],[430,932],[568,320],[667,375],[844,390],[768,1024],[1024,768],[1280,800],[1366,768],[1920,1080],[2560,1440]]
const assert = (condition, message) => { if (!condition) throw new Error(message) }
const watch = page => {
  page.on('pageerror', error => results.errors.push(String(error)))
  page.on('console', message => { if (message.type() === 'error') results.errors.push(message.text()) })
}
async function title(page, url) {
  await page.goto(url)
  // The 3D bundle streams in behind the title, so wait for it before touching __game.
  await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60000 })
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' })
}
async function screen(page, name) {
  await page.evaluate(name => window.__game.ui.show(name), name)
  await page.waitForTimeout(320)
}
async function dimensions(page, name) {
  return page.evaluate(name => {
    const section = document.querySelector(`[data-screen="${name}"]`)
    const container = section.querySelector('.modal') || section
    const width = window.visualViewport?.width || innerWidth
    const issues = []
    if (container.scrollWidth > container.clientWidth + 3) issues.push(`horizontal overflow ${container.scrollWidth}/${container.clientWidth}`)
    for (const el of section.querySelectorAll('button, input')) {
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden' || el.closest('[hidden],.is-hidden')) continue
      const r = el.getBoundingClientRect()
      if (r.width && (r.left < -4 || r.right > width + 4)) issues.push(`${el.dataset.action || el.className}: x ${r.left.toFixed(1)}..${r.right.toFixed(1)}/${width}`)
      if (r.width && (r.width < 35 || r.height < 35)) issues.push(`${el.dataset.action || el.className}: small target ${r.width}x${r.height}`)
    }
    return issues
  }, name)
}
try {
  for (const locale of ['ar', 'en']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: locale === 'ar' ? 'ar-EG' : 'en-GB' })
    await context.addInitScript(locale => localStorage.setItem('nexo.save', JSON.stringify({ version: 2, locale, muted: true, quality: 'low', fontScale: 1.3, companion: 'rafeeq' })), locale)
    const page = await context.newPage(); watch(page)
    await title(page, origin + '/')
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const item = { locale, width, height, textScale: 1.3, screens: {}, hudOverlap: [] }
      for (const name of ['title','hero','companions','settings','map','guide','heroes','app']) {
        await screen(page, name)
        if (name === 'companions') await page.waitForFunction(() => document.querySelectorAll('.companion-card img').length === 12)
        const issues = await dimensions(page, name)
        item.screens[name] = issues
        if (issues.length) console.log(`layout issues ${locale} ${width}x${height} ${name}: ${issues.join('; ')}`)
        if (locale === 'ar' && ((width === 390 && ['title','companions','app'].includes(name)) || (width === 1366 && name === 'companions'))) await page.screenshot({ path: `${output}/${locale}-${width}x${height}-${name}.png` })
      }
      await page.evaluate(() => { window.__game.save.update({ playerName: 'اختبار', started: true }); window.__game.ui['actions'].play() })
      await page.waitForTimeout(350)
      item.hudOverlap = await page.evaluate(() => {
        const boxes = ['.hud-top-left','.hud-top-right','.hud-top-center'].map(selector => [selector, document.querySelector(selector).getBoundingClientRect()])
        const overlaps = []
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const [a, r] = boxes[i], [b, s] = boxes[j]
          if (Math.min(r.right,s.right)-Math.max(r.left,s.left)>2 && Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>2) overlaps.push(`${a}/${b} (${r.bottom.toFixed(0)} vs ${s.top.toFixed(0)}; font ${getComputedStyle(document.documentElement).getPropertyValue('--fs')})`)
        }
        return overlaps
      })
      if (item.hudOverlap.length) console.log(`HUD overlap ${locale} ${width}x${height}: ${item.hudOverlap}`)
      if (locale === 'ar' && [390,844,1366].includes(width)) await page.screenshot({ path: `${output}/${locale}-${width}x${height}-hud.png` })
      await page.evaluate(() => { window.__game.game.pause(); window.__game.ui.openStation(window.__game.game.world.stations.find(s => s.kind === 'decision' && s.island === 0)) })
      await page.waitForTimeout(350)
      item.screens.dialog = await dimensions(page, 'dialog')
      await page.evaluate(() => { window.__game.game.toTitle(); window.__game.ui.show('title') })
      results.cases.push(item)
      console.log(`responsive: ${locale} ${width}x${height} checked`)
    }
    await context.close()
  }

  // A fresh context: do not open companions until AFTER disconnecting, to exercise lazy chunks.
  const offline = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await offline.addInitScript(() => {
    if (!localStorage.getItem('nexo.save')) localStorage.setItem('nexo.save', JSON.stringify({ version: 2, quality: 'low', muted: true }))
  })
  const page = await offline.newPage(); watch(page)
  await title(page, origin + '/nexo/')
  await page.waitForFunction(() => document.documentElement.dataset.pwaState === 'ready', { timeout: 60000 })
  results.offline.precached = await page.evaluate(async () => ({ caches: await caches.keys(), count: (await (await caches.open((await caches.keys()).find(n=>n.startsWith('nexo-precache-')))).keys()).length }))
  await page.click('[data-screen="title"] [data-action="play"]')
  await page.fill('.screen-hero .nick-input', 'صقر نكسو')
  await page.click('[data-action="hero-go"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  await page.evaluate(() => window.__game.progress.addXp(25, 'test'))
  await page.click('[data-action="pause"]')
  await page.click('[data-screen="pause"] [data-action="quit"]')
  const savedXp = await page.evaluate(() => window.__game.save.data.xp)
  await offline.setOffline(true)
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 60000 })
  for (const theme of ['ocean', 'robots']) {
    const boot = await page.evaluate(() => performance.timeOrigin)
    await page.click(`.title-worlds [data-theme-pick="${theme}"]`)
    await page.waitForFunction(({ theme, boot }) => performance.timeOrigin !== boot && document.querySelector('[data-screen="title"].is-active') && window.__game?.save.data.theme === theme, { theme, boot }, { timeout: 60000 })
    assert(await page.evaluate(theme => window.__game.save.data.theme === theme, theme), `${theme} world unavailable offline`)
  }
  results.offline.worlds = ['ocean', 'robots']
  results.offline.world = 'robots'
  await page.click('[data-screen="title"] [data-action="companions"]')
  await page.waitForFunction(() => document.querySelectorAll('.companion-card img').length === 12, { timeout: 30000 })
  for (const id of ['robot','bahri','ward','shams']) {
    await page.click(`[data-companion="${id}"]`)
      assert(await page.evaluate(id => window.__game.save.data.companion === id, id), `companion ${id} not saved`)
  }
  await page.click('[data-screen="companions"] [data-action="back"]')
  await page.click('[data-screen="title"] [data-action="play"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  assert(await page.evaluate(() => window.__game.game.mode === 'playing'), 'offline game did not start')
  await page.screenshot({ path: `${output}/offline-mobile-game.png` })
  results.offline.reloaded = true
  results.offline.lazyCompanions = 12
  assert(await page.evaluate(xp => window.__game.save.data.xp === xp, savedXp), 'offline XP lost')

  // Real touch input via Chromium DevTools, not synthetic DOM events.
  const cdp = await offline.newCDPSession(page)
  const pos = () => page.evaluate(() => { const p = window.__game.game.playerPosition; return { x: p.x, y: p.y, z: p.z } })
  const before = await pos()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 82, y: 736, id: 1 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 82, y: 690, id: 1 }] })
  await page.waitForTimeout(1000)
  const after = await pos()
  assert(Math.hypot(after.x-before.x, after.z-before.z) > 0.8, 'touch stick did not move the player')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const buttons = await page.evaluate(() => [...document.querySelectorAll('[data-touch]')].map(el => { const r=el.getBoundingClientRect(); return { action:el.dataset.touch,x:r.x+r.width/2,y:r.y+r.height/2 } }))
  const jump = buttons.find(b => b.action === 'jump')
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:jump.x,y:jump.y,id:2 }] })
  // held() is sampled by Input.update on the next rendered frame, not synchronously on pointerdown.
  await page.waitForFunction(() => window.__game.input.held('jump'), null, { timeout: 5000 })
  results.touch.jumpHeld = await page.evaluate(() => window.__game.input.held('jump'))
  assert(results.touch.jumpHeld, 'jump touch button not held')
  await page.setViewportSize({ width:844,height:390 })
  await page.waitForTimeout(200)
  assert(await page.evaluate(() => !window.__game.input.held('jump') && window.__game.input.move.x === 0 && window.__game.input.move.y === 0), 'rotation left stale touch input')
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd',touchPoints:[] })
  results.touch.movedMetres = Math.hypot(after.x-before.x,after.z-before.z)
  results.touch.rotationClearsInput = true
  await page.reload()
  await page.waitForSelector('[data-screen="title"].is-active', { timeout:60000 })
  assert(await page.evaluate(() => window.__game.save.data.companion === 'shams'), 'companion not retained after offline reload')
  assert(await page.evaluate(() => window.__game.save.data.theme === 'robots'), 'new robot world not retained offline')
  results.offline.choicePersisted = true
  await page.goto(origin + '/nexo/offline-route')
  await page.waitForSelector('[data-screen="title"].is-active', { timeout:60000 })
  results.offline.navigationFallback = true
  await offline.setOffline(false)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.__game.ui.show('companions'))
  const beforeScroll = await page.locator('.screen-companions .modal').evaluate(el => (el.scrollTop = 0))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 690, id: 4 }] })
  for (const y of [640, 580, 510, 440, 370]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y, id: 4 }] })
    await page.waitForTimeout(40)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(200)
  const afterScroll = await page.locator('.screen-companions .modal').evaluate(el => el.scrollTop)
  assert(afterScroll > beforeScroll + 60, 'native touch scrolling did not move the companions modal')
  results.touch.nativeScrollPixels = afterScroll - beforeScroll
  await offline.close()
  const issues = results.cases.flatMap(c => [...Object.entries(c.screens).flatMap(([s,issues])=>issues.map(i=>`${c.locale} ${c.width}x${c.height} ${s}: ${i}`)), ...c.hudOverlap.map(i=>`${c.locale} ${c.width}x${c.height} HUD: ${i}`)])
  results.finishedAt = new Date().toISOString()
  results.layoutIssueCount = issues.length
  results.passed = issues.length === 0 && results.errors.length === 0
  writeFileSync(`${output}/results.json`, JSON.stringify(results,null,2)+'\n')
  assert(!issues.length, `Layout issues:\n${issues.join('\n')}`)
  assert(!results.errors.length, `Browser errors:\n${results.errors.join('\n')}`)
  console.log(`mobile-check: OK — ${results.cases.length} viewport/locale cases, offline reopen, 12 lazy portraits, persisted companion and real touch input`)
} catch (error) {
  results.failure = error.stack || String(error)
  results.passed = false
  writeFileSync(`${output}/results.json`, JSON.stringify(results,null,2)+'\n')
  console.error(error)
  process.exitCode = 1
} finally {
  await browser.close()
  await new Promise(r=>server.close(r))
}
