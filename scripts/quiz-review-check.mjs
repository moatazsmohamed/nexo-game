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
  for (const [locale, width, height] of [['ar', 1280, 720], ['en', 390, 844]]) {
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
    await page.waitForSelector('[data-screen="hud"].is-active')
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
    }))
    assert(layout.direction === (locale === 'ar' ? 'rtl' : 'ltr'), 'wrong direction')
    assert(!layout.overflow, 'dialog horizontal overflow')
    assert(layout.focused === 'dialog-title', 'review heading should receive focus')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${out}/${locale}-result.png` })
    await page.locator('.quiz-review').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${out}/${locale}-review.png` })
    await page.locator('[data-action="quiz-retake"]').click()
    await solve(0)
    assert(await page.locator('.quiz-review').count() === 0, 'review leaked into a perfect retake')
    assert(await page.locator('[data-action="bonus"]').count() === 1, 'perfect retake should retain bonus button')
    assert(!await page.evaluate(() => localStorage.getItem('nexo.save').includes('missed')), 'review must not persist')
    assert(!errors.length, errors.join('; '))
    await context.close()
    console.log(`${locale} ${width}x${height}: two accurate review cards, ${layout.direction}, focus, no horizontal overflow, perfect retake resets, no persistence`)
  }
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
