import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium } from 'playwright'
import ts from 'typescript'
import { existsSync, readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/ui/streetView.ts', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles/street.css', import.meta.url), 'utf8')
const script = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replace('export function mountStreetView', 'function mountStreetView')
const solutions = {
  studio: ['crop', 'cover-name'],
  garden: ['token-screen', 'slot-1', 'token-break', 'slot-2', 'token-sleep', 'slot-3'],
  clinic: ['permission-contacts', 'permission-location', 'test-lamp'],
  club: ['compare-badge', 'invite-adult', 'channel-group'],
  keyshop: ['word-moonmango', 'word-cloudpiano', 'word-rivercomet'],
}
let browser
const pick = (page, id) => page.locator(`[data-street-pick="${id}"]`)
async function mount(page, stop, locale = 'en', solved = false) {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.setContent(`<html><head><style>body{margin:0;padding:10px;box-sizing:border-box}${css}</style></head><body><div id="host" data-calls="0" data-exits="0"></div></body></html>`)
  await page.addScriptTag({ content: `(() => { ${script}
    const host = document.getElementById('host');
    const state = { clues: 0, tram: false, workshop: false, library: false, crossing: false, studio: false, garden: false, clinic: false, club: false, keyshop: false, ['${stop}']: ${solved} };
    window.streetCleanup = mountStreetView(host, {
      stop: '${stop}', locale: '${locale}', theme: 'story', state,
      apply: action => { host.dataset.calls = String(+host.dataset.calls + 1); host.dataset.action = JSON.stringify(action); return { ...state, [action.place]: true }; },
      exit: () => { host.dataset.exits = String(+host.dataset.exits + 1); },
      narrate: (text, force) => { host.dataset.spoken = text; host.dataset.force = String(!!force); }
    });
  })();` })
}
async function sequence(page, ids) { for (const id of ids) await pick(page, id).click() }

describe.skipIf(!existsSync('/usr/bin/chromium'))('Street boards isolated DOM contract', () => {
  beforeAll(async () => { browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] }) })
  afterAll(async () => { await browser?.close() })
  for (const locale of ['en', 'ar']) for (const [stop, ids] of Object.entries(solutions)) {
    it(`${locale}: ${stop} requires assembly and check, fits 320px, and supports keyboard/replay`, async () => {
      const page = await browser.newPage()
      try {
        await mount(page, stop, locale)
        expect(await page.locator('.street-view').getAttribute('dir')).toBe(locale === 'ar' ? 'rtl' : 'ltr')
        await pick(page, 'check').click()
        expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
        expect(await page.locator('[data-street-success]').count()).toBe(0)
        expect(await page.locator('[data-street-status]').innerText()).not.toBe('')
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        const sizes = await page.locator('button').evaluateAll(nodes => nodes.map(n => ({ width: n.getBoundingClientRect().width, height: n.getBoundingClientRect().height })))
        for (const size of sizes) { expect(size.width).toBeGreaterThanOrEqual(44); expect(size.height).toBeGreaterThanOrEqual(44) }
        for (const id of ids) {
          await pick(page, id).focus()
          await page.keyboard.press('Enter')
        }
        expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
        await pick(page, 'check').click()
        expect(await page.locator('[data-street-success]').getAttribute('data-street-success')).toBe(stop)
        expect(JSON.parse(await page.locator('#host').getAttribute('data-action'))).toEqual({ type: 'finish', place: stop })
        await pick(page, 'check').click()
        expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
        await pick(page, 'reset').click()
        expect(await page.locator('[data-street-success]').count()).toBe(0)
        await sequence(page, ids)
        await pick(page, 'check').click()
        expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
        await page.locator('[data-district-exit]').click()
        expect(await page.locator('#host').getAttribute('data-exits')).toBe('1')
      } finally { await page.close() }
    })
  }
  it('studio: artwork must stay visible; covers remove the actual detail from text and accessible names', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'studio')
      await sequence(page, ['cover-number', 'cover-name', 'cover-artwork', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      expect(await pick(page, 'cover-name').innerText()).not.toContain('Salma')
      expect(await pick(page, 'cover-number').innerText()).not.toContain('24')
      await sequence(page, ['cover-artwork', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
    } finally { await page.close() }
  })
  it('garden: a misplaced bedtime retries; moving an existing token swaps slots', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'garden')
      await sequence(page, ['token-sleep', 'slot-1', 'token-break', 'slot-2', 'token-screen', 'slot-3', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['token-sleep', 'slot-3', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
    } finally { await page.close() }
  })
  it('clinic: useful light stays on, and tests must follow the last permission change', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'clinic')
      await sequence(page, ['test-lamp', 'permission-contacts', 'permission-location', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['permission-light', 'test-lamp', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['permission-light', 'test-lamp', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
    } finally { await page.close() }
  })
  it('club: comparison, trusted-adult routing and known channel are each required', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'club')
      await sequence(page, ['invite-adult', 'channel-group', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['compare-badge', 'invite-secret', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['invite-adult', 'channel-private', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['channel-group', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
    } finally { await page.close() }
  })
  it('keyshop: rejects names and repeated words; removals allow repair', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'keyshop')
      await sequence(page, ['word-name', 'word-moonmango', 'word-moonmango', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['word-slot-1', 'word-cloudpiano', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await sequence(page, ['word-slot-1', 'word-rivercomet', 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('1')
    } finally { await page.close() }
  })
  it('solved visits remain playable; narration forces current context; cleanup disables detached controls', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'studio', 'ar', true)
      expect(await page.locator('.street-saved').isVisible()).toBe(true)
      expect(await page.locator('[data-street-success]').count()).toBe(0)
      await pick(page, 'listen').click()
      expect(await page.locator('#host').getAttribute('data-force')).toBe('true')
      await sequence(page, [...solutions.studio, 'check'])
      expect(await page.locator('#host').getAttribute('data-calls')).toBe('0')
      await page.evaluate(() => { const exit = document.querySelector('[data-district-exit]'); window.streetCleanup(); window.streetCleanup(); exit.click() })
      expect(await page.locator('.street-view').count()).toBe(0)
      expect(await page.locator('#host').getAttribute('data-exits')).toBe('0')
    } finally { await page.close() }
  })
})
