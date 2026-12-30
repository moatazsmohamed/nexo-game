// Runs against an isolated production copy; never mutates the real dist or a live deployment.
import { createServer } from 'node:http'
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join, extname, relative } from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
const temp = mkdtempSync(join(tmpdir(), 'nexo-pwa-browser-'))
const dir = join(temp, 'dist')
cpSync('dist', dir, { recursive:true })
const mime = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp' }
const server = createServer((req,res)=>{
 const path = resolve(dir, '.' + new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'))
 if (!path.startsWith(dir + '/') || !existsSync(path)) { res.writeHead(404);res.end('Not found'); return }
 res.writeHead(200, {'content-type':mime[extname(path)] || 'application/octet-stream','cache-control':'no-store'});res.end(readFileSync(path))
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url = `http://127.0.0.1:${server.address().port}/`
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const out = { cases:[], errors:[] }
const assert = (v,m)=>{if(!v)throw new Error(m)}
try {
 const ctx = await browser.newContext({ viewport:{width:390,height:844},hasTouch:true,isMobile:true })
 const page = await ctx.newPage()
 page.on('pageerror',e=>out.errors.push(String(e)))
 await page.goto(url)
 // The 3D bundle streams in behind the title, so wait for it before touching __game.
 await page.waitForFunction(() => window.__game?.game, null, { timeout: 60_000 })
 await page.waitForFunction(()=>document.documentElement.dataset.pwaState==='ready',{timeout:60000})
 await page.reload()
 await page.waitForSelector('[data-screen="title"].is-active',{timeout:60000})
 assert(await page.evaluate(()=>!!navigator.serviceWorker.controller),'worker did not control reload')
 await page.evaluate(async()=>{
   const name=(await caches.keys()).find(n=>n.startsWith('nexo-precache-'));
   const cache=await caches.open(name);
   const file=(await cache.keys()).find(r=>r.url.includes('/icons/'));
   await cache.delete(file);window.dispatchEvent(new Event('online'));
 })
 await page.waitForFunction(()=>document.documentElement.dataset.pwaState==='error')
 await page.click('[data-screen="title"] [data-action="app"]')
 await page.click('[data-pwa-retry]')
 await page.waitForFunction(()=>document.documentElement.dataset.pwaState==='ready',{timeout:60000})
 out.cases.push('Missing active-cache file is detected and repaired by Retry')
 await page.click('[data-screen="app"] [data-action="back"]')
 const oldScript = await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL)
 await page.click('[data-screen="title"] [data-action="play"]')
 await page.fill('.screen-hero .nick-input','اختبار تحديث')
 await page.click('[data-action="hero-go"]')
 await page.waitForSelector('[data-screen="hud"].is-active')
 await page.evaluate(()=>window.__game.save.update({companion:'robot',xp:55}))
 const original = readFileSync(join(dir,'index.html'),'utf8')
 writeFileSync(join(dir,'index.html'),original.replace('</head>','<meta name="nexo-update-test" content="new-version"></head>'))
 execFileSync(process.execPath,['scripts/build-pwa.mjs'],{cwd:process.cwd(),env:{...process.env,DIST_DIR:relative(process.cwd(),dir)},stdio:'pipe'})
 await page.evaluate(async()=>{
   const name=(await caches.keys()).find(n=>n.startsWith('nexo-precache-'));
   const cache=await caches.open(name);
   await cache.delete((await cache.keys()).find(r=>r.url.includes('/icons/')));
   window.dispatchEvent(new Event('online'));
 })
 await page.waitForFunction(()=>document.documentElement.dataset.pwaState==='error')
 await page.evaluate(()=>window.__game.ui.show('app'))
 await page.click('[data-pwa-retry]')
 await page.waitForFunction(()=>document.documentElement.dataset.pwaState==='update-available',{timeout:60000})
 assert(await page.evaluate(()=>window.__game.game.mode==='playing'),'update interrupted gameplay')
 assert(await page.locator('[data-pwa-update]').isHidden(),'update exposed during play')
 assert(!await page.locator('meta[name="nexo-update-test"]').count(),'shell auto-updated without consent')
 out.cases.push('Retry prefers a newer deployment over repairing obsolete hashes')
 out.cases.push('Update waits without interrupting active play')
 await page.evaluate(()=>window.__game.ui.show('hud'))
 await page.click('[data-action="pause"]')
 await page.click('[data-screen="pause"] [data-action="app"]')
 await page.waitForSelector('[data-pwa-update]:not([hidden])')
 await page.click('[data-pwa-update]')
 await page.waitForSelector('meta[name="nexo-update-test"]',{state:'attached',timeout:60000})
 await page.waitForSelector('[data-screen="title"].is-active',{timeout:60000})
 await page.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
 assert(await page.evaluate(()=>window.__game.save.data.companion==='robot' && window.__game.save.data.xp===55),'update lost save')
 out.cases.push('Explicit paused update installs new shell and retains save')
 await page.waitForFunction(async()=>(await caches.keys()).filter(n=>n.startsWith('nexo-precache-')).length===1,{timeout:10000})
 out.cases.push('Unused old-version cache is reclaimed after the updated page reloads')
 await ctx.setOffline(true)
 await page.reload()
 await page.waitForSelector('[data-screen="title"].is-active',{timeout:60000})
 assert(await page.locator('meta[name="nexo-update-test"]').count()===1,'updated shell unavailable offline')
 out.cases.push('Updated version reopens fully offline')
 out.initialController = oldScript
 await ctx.close()
 const unsupported = await browser.newContext()
 await unsupported.addInitScript(()=>{delete Navigator.prototype.serviceWorker})
 const p2 = await unsupported.newPage()
 p2.on('pageerror',e=>out.errors.push(String(e)))
 await p2.goto(url)
 await p2.waitForSelector('[data-screen="title"].is-active',{timeout:60000})
 assert(await p2.evaluate(()=>document.documentElement.dataset.pwaState==='unsupported'),'unsupported mode not shown')
 out.cases.push('Game still boots when service workers are unavailable')
 await unsupported.close()
 const ios=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1'})
 const p3=await ios.newPage();await p3.goto(url)
 await p3.waitForSelector('[data-screen="title"].is-active',{timeout:60000})
 await p3.click('[data-screen="title"] [data-action="app"]')
 assert((await p3.locator('[data-pwa-help]').textContent()).includes('iPhone'),'iOS instructions not present')
 out.cases.push('iOS user-agent gets Add to Home Screen instructions (not native device test)')
 await ios.close()
 assert(out.errors.length===0,out.errors.join('\n'))
 out.passed=true
 console.log('pwa-check: OK — '+out.cases.join('; '))
} catch(error) {out.passed=false;out.failure=error.stack||String(error);console.error(error);process.exitCode=1}
finally {
 mkdirSync('shots/mobile',{recursive:true});writeFileSync('shots/mobile/pwa-results.json',JSON.stringify(out,null,2)+'\n')
 await browser.close();await new Promise(r=>server.close(r));rmSync(temp,{recursive:true,force:true})
}
