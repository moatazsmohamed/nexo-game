import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium } from 'playwright';
import ts from 'typescript';
import { readFileSync, existsSync } from 'node:fs';
const source = readFileSync(new URL('../src/ui/paperPost.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/paperPost.css', import.meta.url), 'utf8');
const script = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace('export function mountPaperPost', 'function mountPaperPost');
let browser;
async function mount(page, locale, width = 320, narration = false) {
    await page.setViewportSize({ width, height: 700 });
    await page.setContent(`<html><head><style>body{margin:0;padding:10px;box-sizing:border-box}.dialog-card{box-sizing:border-box;margin:auto}.dialog-body{min-width:0}${css}</style></head><body data-theme="paper"><div class="dialog-card" data-kind="paperpost"><div class="dialog-body" id="host" data-completed="0" data-exited="0" data-bubbled="0"></div></div></body></html>`);
    await page.addScriptTag({ content: `(() => { ${script}
    const host = document.getElementById('host');
    host.addEventListener('click', () => host.dataset.bubbled = String(+host.dataset.bubbled + 1));
    window.postCleanup = mountPaperPost(host, '${locale}', {
      complete: () => host.dataset.completed = String(+host.dataset.completed + 1),
      exit: () => host.dataset.exited = String(+host.dataset.exited + 1),
      ${narration ? 'narrate: (text, force) => { host.dataset.narration = text; host.dataset.force = String(!!force); host.dataset.reads = String(+(host.dataset.reads || 0) + 1); }' : ''}
    }); })();` });
}
// Uses the existing Playwright dependency and the sandbox's system Chromium.
describe.skipIf(!existsSync('/usr/bin/chromium'))('Paper Post isolated DOM contract', () => {
    beforeAll(async () => { browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] }); });
    afterAll(async () => { await browser?.close(); });
    for (const locale of ['en', 'ar']) {
        it(`${locale}: all wrong answers retry immediately; only the third correct stamp completes`, async () => {
            const page = await browser.newPage();
            try {
                await mount(page, locale);
                expect(await page.locator('.post-desk').getAttribute('dir')).toBe(locale === 'ar' ? 'rtl' : 'ltr');
                expect(await page.locator('[data-post-stamp]').evaluateAll(nodes => nodes.map(n => n.dataset.postStamp))).toEqual(['me', 'team', 'all']);
                expect(await page.locator('[data-action], [data-opt]').count()).toBe(0);
                for (const [round, correct] of ['me', 'team', 'all'].entries()) {
                    expect(await page.locator('[data-post-card]').getAttribute('data-post-card')).toBe(String(round));
                    expect(await page.locator('[data-post-next]').count()).toBe(0);
                    for (const wrong of ['me', 'team', 'all'].filter(s => s !== correct)) {
                        await page.locator(`[data-post-stamp="${wrong}"]`).click();
                        expect(await page.locator('[data-post-status]').getAttribute('data-state')).toBe('retry');
                        expect(await page.locator('[data-post-status] p').innerText()).not.toBe('');
                        expect(await page.locator('[data-post-stamp]:enabled').count()).toBe(3);
                        expect(await page.locator('#host').getAttribute('data-completed')).toBe('0');
                    }
                    await page.locator(`[data-post-stamp="${correct}"]`).focus();
                    await page.keyboard.press('Enter');
                    if (round < 2) {
                        expect(await page.locator('.post-affixed .post-seal svg').count()).toBe(1);
                        expect(await page.locator('[data-post-stamp]:enabled').count()).toBe(0);
                        expect(await page.locator('[data-post-next]').evaluate(node => node === document.activeElement)).toBe(true);
                        expect(await page.locator('#host').getAttribute('data-completed')).toBe('0');
                        await page.keyboard.press('Enter');
                    }
                }
                expect(await page.locator('[data-post-complete]').count()).toBe(1);
                expect(await page.locator('.post-seal-collection .post-seal').count()).toBe(3);
                expect(await page.locator('#host').getAttribute('data-completed')).toBe('1');
                expect(await page.locator('#host').getAttribute('data-bubbled')).toBe('0');
                expect(await page.locator('[data-post-stamp], [data-post-next]').count()).toBe(0);
                await page.locator('[data-activity-exit]').click();
                expect(await page.locator('#host').getAttribute('data-exited')).toBe('1');
                expect(await page.locator('#host').getAttribute('data-completed')).toBe('1');
            }
            finally {
                await page.close();
            }
        });
        it(`${locale}: fits 320px and preserves touch targets, focus and reduced motion`, async () => {
            const page = await browser.newPage();
            try {
                await page.emulateMedia({ reducedMotion: 'reduce' });
                for (const width of [320, 720]) {
                    await mount(page, locale, width);
                    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
                    const sizes = await page.locator('button').evaluateAll(nodes => nodes.map(n => ({ w: n.getBoundingClientRect().width, h: n.getBoundingClientRect().height })));
                    for (const size of sizes) {
                        expect(size.w).toBeGreaterThanOrEqual(44);
                        expect(size.h).toBeGreaterThanOrEqual(44);
                    }
                    await page.keyboard.press('Tab');
                    expect(await page.locator('[data-post-stamp="me"]').evaluate(node => node === document.activeElement)).toBe(true);
                    await page.keyboard.press('Space');
                    expect(await page.locator('[data-post-next]').count()).toBe(1);
                    expect(await page.locator('.post-seal').evaluate(node => getComputedStyle(node).animationName)).toBe('none');
                }
            }
            finally {
                await page.close();
            }
        });
    }
    it('narration is optional; explicit read-aloud forces current card and feedback', async () => {
        const page = await browser.newPage();
        try {
            await mount(page, 'en');
            expect(await page.locator('[data-post-read]').count()).toBe(0);
            await mount(page, 'ar', 320, true);
            expect(await page.locator('[data-post-read]').innerText()).toBe('اسمع الكارت بصوت عالي');
            expect(await page.locator('#host').getAttribute('data-narration')).toContain('صفحة من مذكّراتي');
            expect(await page.locator('#host').getAttribute('data-force')).toBe('false');
            await page.locator('[data-post-stamp="team"]').click();
            expect(await page.locator('#host').getAttribute('data-narration')).toContain('ما وافقش');
            await page.locator('[data-post-read]').click();
            expect(await page.locator('#host').getAttribute('data-force')).toBe('true');
            expect(await page.locator('#host').getAttribute('data-narration')).toContain('صفحة من مذكّراتي');
            expect(await page.locator('#host').getAttribute('data-narration')).toContain('ما وافقش');
            await page.locator('[data-post-stamp="me"]').click();
            expect(await page.locator('#host').getAttribute('data-force')).toBe('false');
            expect(await page.locator('#host').getAttribute('data-narration')).toContain('اتختم');
            await page.locator('[data-post-next]').click();
            expect(await page.locator('#host').getAttribute('data-narration')).toContain('خطة فريق اللوتس');
        }
        finally {
            await page.close();
        }
    });
    it('cleanup is idempotent and stale detached controls cannot invoke hooks', async () => {
        const page = await browser.newPage();
        try {
            await mount(page, 'en');
            await page.evaluate(() => {
                const exit = document.querySelector('[data-activity-exit]');
                const cleanup = window.postCleanup;
                cleanup();
                cleanup();
                exit.click();
            });
            expect(await page.locator('.post-desk').count()).toBe(0);
            expect(await page.locator('#host').getAttribute('data-exited')).toBe('0');
            expect(await page.locator('#host').getAttribute('data-completed')).toBe('0');
        }
        finally {
            await page.close();
        }
    });
});
