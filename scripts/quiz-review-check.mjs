// Local production build; isolated synthetic save, no real player records.
// The quiz station is opened through the real UI method; all answers/retries use real DOM input.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const port = 4921 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.QUIZ_REVIEW_SHOTS_DIR || 'shots/quiz-review'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
const assert = (ok, message) => { if (!ok) throw Error(message) }
let browser
try {
  for (let index = 0; index < 50; index++) {
    try { if ((await fetch(url)).ok) break } catch {}
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  for (const [locale, width, height] of ['ar', 'en'].flatMap(locale => [[locale, 1280, 720], [locale, 390, 844]])) {
    const name = `${locale}-${width}x${height}`
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(String(err)))
    await context.addInitScript(locale => {
      localStorage.setItem('nexo.save', JSON.stringify({
        version: 2, locale, started: true, playerName: 'Nexo test', tutorialDone: true,
        muted: true, narration: false, quality: 'low', autoQuality: false,
        reducedMotion: true, hints: false, fontScale: 1.3,
        islands: { mail: { shields: [], letters: [], decisions: ['mail-1','mail-2','mail-3','mail-4'], quizBest: -1, done: false } },
      }))
    }, locale)
    await page.goto(url)
    await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
    await page.locator('[data-screen="title"] [data-action="play"]').click()
    await page.waitForSelector('#ui[data-active-screen="hud"] [data-screen="hud"].is-active')
    assert(await page.locator('.hud-emotes button').first().isVisible(), 'emote control missing during gameplay')
    await page.evaluate(() => {
      const { ui, game } = window.__game
      game.mode = 'dialog'
      ui.openStation(game.world.stations.find(s => s.kind === 'quiz' && s.island === 0))
    })
    await page.waitForSelector('.dialog-card[data-kind="quiz"]')
    const expected = []
    const solve = async misses => {
      const count = await page.evaluate(() => window.__game.ui.flow.qs.length)
      for (let i = 0; i < count; i++) {
        const question = await page.evaluate(() => {
          const flow = window.__game.ui.flow
          return { question: flow.qs[flow.at].q.q, options: flow.qs[flow.at].opts }
        })
        const choice = question.options.findIndex(o => o.correct === (i >= misses))
        if (i < misses) expected.push([question.question, question.options[choice].text, question.options[choice].feedback, question.options.find(o => o.correct).text, question.options.find(o => o.correct).feedback])
        await page.locator(`.opt[data-opt="${choice}"]`).click()
        await page.locator('[data-action="flow-next"]').click()
      }
    }
    await solve(2)
    await page.waitForSelector('.quiz-review')
    assert(await page.locator('.quiz-practice-prompt').isVisible(),'optional extra practice prompt absent')
    assert(await page.locator('.quiz-review-item').count() === 2, 'review should show exactly two missed questions')
    for (const [index, fields] of expected.entries()) {
      const actual = await page.locator('.quiz-review-item').nth(index).innerText()
      for (const field of fields) assert(actual.includes(field), `missing review content in ${locale}: ${field}`)
    }
    await page.waitForFunction(() => document.activeElement.id === 'dialog-title')
    const layout = await page.evaluate(() => ({
      direction: document.documentElement.dir,
      focused: document.activeElement.id,
      overflow: document.querySelector('.dialog-card').scrollWidth > document.querySelector('.dialog-card').clientWidth + 2,
      hudInert: document.querySelector('.screen-hud').inert,
      hudHidden: [...document.querySelectorAll('.screen-hud :is(.hud-top-left button, .hud-emotes button, .touch button)')].every(el => getComputedStyle(el).visibility === 'hidden' || !el.getClientRects().length),
      modalAboveHud: Number(getComputedStyle(document.querySelector('.screen-dialog')).zIndex) > Number(getComputedStyle(document.querySelector('.screen-hud')).zIndex),
      hudIsolated: getComputedStyle(document.querySelector('.screen-hud')).isolation === 'isolate',
    }))
    assert(layout.direction === (locale === 'ar' ? 'rtl' : 'ltr'), 'wrong direction')
    assert(!layout.overflow, 'dialog horizontal overflow')
    assert(layout.focused === 'dialog-title', 'review heading should receive focus')
    assert(layout.hudInert && layout.hudHidden && layout.modalAboveHud && layout.hudIsolated, 'gameplay HUD should be hidden/inert behind the dialog')
    await page.evaluate(() => document.fonts.ready)
    const fullyVisible = async locator => {
      await locator.scrollIntoViewIfNeeded()
      return locator.evaluate(el => {
        const box = el.getBoundingClientRect()
        const card = el.closest('.dialog-card').getBoundingClientRect()
        return box.top >= Math.max(0, card.top) - 1 && box.bottom <= Math.min(innerHeight, card.bottom) + 1 &&
               box.left >= Math.max(0, card.left) - 1 && box.right <= Math.min(innerWidth, card.right) + 1
      })
    }
    assert(await fullyVisible(page.locator('#dialog-title')), 'score heading clipped')
    await page.screenshot({ path: `${out}/${name}-result.png` })
    for (const answer of await page.locator('.quiz-review-correct').all()) {
      assert(await fullyVisible(answer), 'correct answer is not fully reachable by scrolling')
      const lesson = answer.locator('xpath=following-sibling::p[1]')
      assert(await fullyVisible(lesson), 'correct-answer explanation is clipped')
    }
    await page.locator('.quiz-review-correct').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/${name}-review.png` })
    const retake = page.locator('[data-action="quiz-retake"]')
    assert(await fullyVisible(retake), 'retake action not reachable by scrolling')
    await retake.click()
    await solve(0)
    assert(await page.locator('.quiz-review').count() === 0, 'review leaked into a perfect retake')
    assert(await page.locator('.quiz-practice-prompt').count()===0,'perfect quiz incorrectly shows practice prompt')
    assert(await page.locator('[data-action="bonus"]').count() === 1, 'perfect retake should retain bonus button')
    assert(!await page.evaluate(() => localStorage.getItem('nexo.save').includes('missed')), 'review must not persist')
    for (let index = 0; index < 2; index++) {
      const resume = page.locator('.screen-dialog.is-active [data-action="flow-close"]:visible').first()
      if (await resume.count()) await resume.click()
    }
    await page.waitForSelector('#ui[data-active-screen="hud"] [data-screen="hud"].is-active')
    await page.locator('.hud-emotes button').first().waitFor({ state: 'visible' })
    assert(await page.locator('.hud-emotes button').first().isVisible(), 'emote control did not return to gameplay')
    assert(!await page.locator('.screen-hud').evaluate(el => el.inert), 'HUD remained inert after dialog')
    assert(!errors.length, errors.join('; '))
    await context.close()
    console.log(`${locale} ${width}x${height}: two accurate review cards, ${layout.direction}, focus, no horizontal overflow or HUD overlap, scroll reaches correction and retake, perfect retake resets, HUD restored, no persistence`)
  }
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
