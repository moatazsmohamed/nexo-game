import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium } from 'playwright'
import ts from 'typescript'
import { existsSync, readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/ui/districtView.ts', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles/district.css', import.meta.url), 'utf8')
const script = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replace('export function mountDistrictView', 'function mountDistrictView')
let browser
async function mount(page, stop, theme = 'story', locale = 'en', state = {}, narration = false) {
  await page.setViewportSize({ width: 360, height: 700 })
  await page.setContent(`<html><head><style>body{margin:0;padding:10px;box-sizing:border-box}.dialog-card{box-sizing:border-box;margin:auto}.dialog-body{min-width:0}${css}</style></head><body data-theme="${theme}"><div class="dialog-card" data-kind="before"><div id="host" class="dialog-body"></div></div></body></html>`)
  await page.addScriptTag({ content: `(() => { ${script}
    window.actions = []; window.exits = 0; window.reads = []; window.bubbled = 0;
    const host = document.getElementById('host');
    host.addEventListener('click', () => window.bubbled++);
    let state = { clues:0,tram:false,workshop:false,library:false,crossing:false, ...${JSON.stringify(state)} };
    window.cleanupDistrict = mountDistrictView(host, {
      stop:${JSON.stringify(stop)},theme:${JSON.stringify(theme)},locale:${JSON.stringify(locale)},state,
      apply: action => { window.actions.push(action); if(action.type==='inspect') state.clues |= {notice:1,timetable:2,conductor:4}[action.stop]; else if(action.type==='repair' && state.clues===7 && action.platform===2) state.tram=true; else if(action.type==='finish') state[action.place]=true; return state; },
      exit: () => window.exits++, ${narration ? 'narrate:(text,force)=>window.reads.push({text,force:!!force}),' : ''}
    });
  })();` })
}
const click = (page, selector) => page.locator(selector).click()
const actions = page => page.evaluate(() => window.actions)
const done = async (page, place) => {
  expect(await page.locator(`[data-district-complete="${place}"]`).count()).toBe(1)
  expect(await actions(page)).toEqual([{ type:'finish', place }])
  expect(await page.locator('[data-district-exit]').count()).toBe(1)
  expect(await page.evaluate(() => window.bubbled)).toBe(0)
}
describe.skipIf(!existsSync('/usr/bin/chromium'))('District view isolated browser contract', () => {
  beforeAll(async () => { browser = await chromium.launch({ executablePath:'/usr/bin/chromium', args:['--no-sandbox'] }) })
  afterAll(async () => { await browser?.close() })
  for (const locale of ['ar','en']) {
    for (const [stop, bit] of [['notice',1],['timetable',2],['conductor',4]]) {
      it(`${locale}: ${stop} requires intentional inspect, can revisit, and grants only bit ${bit}`, async () => {
        const page = await browser.newPage()
        try {
          await mount(page, stop, 'paper', locale)
          expect(await actions(page)).toEqual([])
          expect(await page.locator('[data-announcement]').count()).toBe(stop === 'notice' ? 2 : 0)
          await click(page, `[data-inspect="${stop}"]`)
          expect(await actions(page)).toEqual([{type:'inspect',stop}])
          expect(await page.locator('[data-clue][data-collected="true"]').count()).toBe(1)
          await click(page, `[data-inspect="${stop}"]`)
          expect((await actions(page)).length).toBe(2)
        } finally { await page.close() }
      })
    }
    it(`${locale}: sign refuses missing clues and wrong platform; selecting alone does not install`, async () => {
      const page = await browser.newPage()
      try {
        await mount(page, 'sign', 'story', locale)
        await click(page, '[data-platform="2"]'); await click(page, '[data-install]')
        expect(await actions(page)).toEqual([])
        expect(await page.locator('[data-district-status]').getAttribute('data-state')).toBe('retry')
        await mount(page, 'sign', 'story', locale, {clues:7})
        await click(page, '[data-install]')
        expect(await actions(page)).toEqual([])
        await click(page, '[data-platform="2"]')
        expect(await actions(page)).toEqual([])
        await page.locator('[data-install]').focus(); await page.keyboard.press('Enter')
        expect(await actions(page)).toEqual([{type:'repair',platform:2}])
        expect(await page.locator('[data-district-complete="sign"]').count()).toBe(1)
      } finally { await page.close() }
    })
    for (const theme of ['paper','neon','story']) {
      it(`${locale}/${theme}: workshop uses two assembly stages, retries, then explicit test`, async () => {
        const page = await browser.newPage()
        try {
          await mount(page, 'workshop', theme, locale)
          await click(page, '[data-workshop-test]'); await click(page, '[data-workshop-part="public"]')
          expect(await actions(page)).toEqual([])
          expect(await page.locator('[data-workshop-stage]').getAttribute('data-workshop-stage')).toBe('0')
          await click(page, '[data-workshop-part="privacy"]')
          await click(page, '[data-workshop-part="forward"]')
          expect(await page.locator('[data-workshop-stage]').getAttribute('data-workshop-stage')).toBe('1')
          await click(page, '[data-workshop-part="adult"]')
          expect(await actions(page)).toEqual([])
          expect(await page.locator('.district-slot[data-filled="true"]').count()).toBe(2)
          await click(page, '[data-workshop-test]'); await done(page, 'workshop')
        } finally { await page.close() }
      })
      it(`${locale}/${theme}: library enters scene, orders two caring pages, never forwards`, async () => {
        const page = await browser.newPage()
        try {
          await mount(page, 'library', theme, locale)
          expect(await page.locator('[data-page]').count()).toBe(0)
          await click(page, '[data-library-enter]'); await click(page, '[data-page="forward"]')
          await click(page, '[data-page="adult"]'); await click(page, '[data-library-bind]')
          expect(await actions(page)).toEqual([])
          await click(page, '[data-page="comfort"]'); await click(page, '[data-page="comfort"]')
          expect(await page.locator('[data-library-stage]').getAttribute('data-library-stage')).toBe('1')
          await click(page, '[data-page="adult"]')
          expect(await actions(page)).toEqual([])
          await click(page, '[data-library-bind]'); await done(page, 'library')
        } finally { await page.close() }
      })
      it(`${locale}/${theme}: crossing manipulates a theme-specific connected board before finishing`, async () => {
        const page = await browser.newPage()
        try {
          await mount(page, 'crossing', theme, locale)
          await click(page, '[data-crossing-test]'); expect(await actions(page)).toEqual([])
          expect(await page.locator('[data-crossing-board]').getAttribute('data-crossing-board')).toBe(theme)
          if (theme === 'paper') {
            await click(page, '[data-paper-align="1"]')
            expect(await page.locator('[data-crossing-panel="1"]').getAttribute('data-aligned')).toBe('false')
            for (const n of [1,2]) { await click(page, `[data-paper-unfold="${n}"]`); await click(page, `[data-paper-align="${n}"]`) }
          } else if (theme === 'neon') {
            await click(page, '[data-junction="1"]')
            for (let n=0;n<3;n++) await click(page, '[data-junction="2"]')
            expect(await page.locator('[data-route-connected="true"]').count()).toBe(2)
          } else {
            await click(page, '[data-crossing-page="rush"]'); await click(page, '[data-crossing-page="look"]')
            expect(await actions(page)).toEqual([])
            await click(page, '[data-crossing-page="wait"]'); await click(page, '[data-crossing-page="look"]')
          }
          expect(await actions(page)).toEqual([])
          await click(page, '[data-crossing-test]'); await done(page, 'crossing')
        } finally { await page.close() }
      })
    }
    it(`${locale}: all seven panels fit 360px, have native large controls and reduced motion`, async () => {
      const page = await browser.newPage()
      try {
        await page.emulateMedia({ reducedMotion:'reduce' })
        for (const theme of ['paper','story','neon']) for (const stop of ['notice','timetable','conductor','sign','workshop','library','crossing']) {
          await mount(page, stop, theme, locale)
          expect(await page.locator('.district-view').getAttribute('dir')).toBe(locale==='ar'?'rtl':'ltr')
          expect(await page.locator('.dialog-card').getAttribute('data-kind')).toBe('district')
          expect(await page.locator('h2#dialog-title').count()).toBe(1)
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
          const sizes = await page.locator('button').evaluateAll(nodes => nodes.map(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height})))
          for (const size of sizes) { expect(size.width).toBeGreaterThanOrEqual(44); expect(size.height).toBeGreaterThanOrEqual(44) }
          expect(await page.locator('button:not([data-nav])').count()).toBe(0)
          expect(await page.locator('button').first().evaluate(n=>getComputedStyle(n).transitionDuration)).toBe('0s')
        }
      } finally { await page.close() }
    })
  }
  it('draft reset/remount does not save, optional read-aloud forces narration, cleanup is idempotent', async () => {
    const page = await browser.newPage()
    try {
      await mount(page, 'workshop', 'paper', 'ar', {}, true)
      await click(page, '[data-workshop-part="privacy"]'); await click(page, '[data-draft-reset]')
      expect(await actions(page)).toEqual([])
      expect(await page.locator('[data-workshop-stage]').getAttribute('data-workshop-stage')).toBe('0')
      await click(page, '[data-district-read]')
      expect(await page.evaluate(()=>window.reads.at(-1).force)).toBe(true)
      await page.evaluate(()=> { const exit = document.querySelector('[data-district-exit]'); window.cleanupDistrict(); window.cleanupDistrict(); exit.click() })
      expect(await page.evaluate(()=>window.exits)).toBe(0)
      expect(await page.locator('.district-view').count()).toBe(0)
      expect(await page.locator('.dialog-card').getAttribute('data-kind')).toBe('before')
      await mount(page, 'library')
      expect(await page.locator('[data-district-read]').count()).toBe(0)
      await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
      expect(await page.evaluate(()=>window.exits)).toBe(1)
    } finally { await page.close() }
  })
})
