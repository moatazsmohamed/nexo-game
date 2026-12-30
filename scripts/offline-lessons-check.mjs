// Real Chromium, synthetic guest fixtures only. Serve an isolated copy of the production build.
import { createServer } from 'node:http'
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve,join,extname,relative } from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
const temp=mkdtempSync(join(tmpdir(),'nexo-offline-lessons-'))
const dir=join(temp,'dist')
cpSync('dist',dir,{recursive:true})
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm'}
const requests=[]
let disconnected=false
const server=createServer((req,res)=>{
  requests.push(new URL(req.url,'http://localhost').pathname)
  // Refuse even out-of-band worker refresh requests during the disconnected phase.
  if(disconnected){res.writeHead(503);res.end('offline fixture');return}
  const file=resolve(dir,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'))
  if(!file.startsWith(dir+'/')||!existsSync(file)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'})
  res.end(readFileSync(file))
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port+'/'
const assert=(v,m)=>{if(!v)throw Error(m)}
const wait=(p,screen)=>p.waitForSelector('#ui[data-active-screen="'+screen+'"]')
const click=(p,s)=>p.locator(s).click()
const fixture={version:2,locale:'en',started:true,playerName:'Synthetic',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,xp:555,islands:{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:3,done:true}}}
let browser
const init=async(ctx,fixture)=>{
  await ctx.addInitScript(f=>{if(!sessionStorage.getItem('fixture')){localStorage.setItem('nexo.save',JSON.stringify(f));sessionStorage.setItem('fixture','yes')}},fixture)
}
const ready=async(p)=>{await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000});await wait(p,'title')}
const activePractice=async(p)=>{
  await click(p,'[data-screen="title"] [data-action="practice-title"]');await wait(p,'dialog')
  await click(p,'[data-practice-topic="source"]')
  await click(p,'[data-practice-length="short"]')
  await click(p,'[data-action="practice-begin"]')
}
const snapshot=p=>p.evaluate(()=>JSON.stringify(window.__game.save.data))
const opts=p=>p.evaluate(()=>{const f=window.__game.ui.flow;return f.qs[f.at].opts})
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  // Cache control, actual lesson routes and late worker activation; a delayed test worker
  // models a browser finishing activation after the player has returned to a lesson.
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  await init(ctx,fixture)
  const p=await ctx.newPage(), errors=[], api=[]
  p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(r.url().includes('/api/'))api.push(r.url())})
  await p.goto(url);await ready(p)
  await p.waitForFunction(()=>document.documentElement.dataset.pwaState==='ready')
  await p.reload();await ready(p)
  assert(await p.evaluate(()=>!!navigator.serviceWorker.controller),'cached build not controlled')
  const before=await snapshot(p)
  await activePractice(p)
  const question=await p.locator('.challenge-msg .d-question').innerText()
  const oldDoc=await p.evaluate(()=>performance.timeOrigin)
  const original=readFileSync(join(dir,'index.html'),'utf8')
  writeFileSync(join(dir,'index.html'),original.replace('</head>','<meta name="nexo-lesson-update" content="v2"></head>'))
  execFileSync(process.execPath,['scripts/build-pwa.mjs'],{cwd:process.cwd(),env:{...process.env,DIST_DIR:relative(process.cwd(),dir)},stdio:'pipe'})
  const sw=join(dir,'sw.js'), code=readFileSync(sw,'utf8')
  assert(code.includes('event.waitUntil(self.skipWaiting());'),'skip-waiting hook missing')
  // Only the isolated worker test copy is delayed, not any repository/build code.
  writeFileSync(sw,code.replace('event.waitUntil(self.skipWaiting());','event.waitUntil(new Promise(resolve => setTimeout(resolve, 8000)).then(() => self.skipWaiting()));'))
  await p.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()})
  await p.waitForFunction(()=>document.documentElement.dataset.pwaState==='update-available')
  assert(await p.evaluate(()=>performance.timeOrigin)===oldDoc,'active practice was reloaded on update discovery')
  assert(await p.locator('.challenge-msg .d-question').innerText()===question,'active practice question changed on discovery')
  assert(await p.locator('[data-pwa-update]').isHidden(),'update control exposed during lesson')
  assert(await snapshot(p)===before,'waiting worker changed progression')
  await click(p,'[data-action="practice-exit"]');await wait(p,'title')
  // An unsaved preference must also block this real waiting worker until a successful write.
  await p.evaluate(()=>{
    const set=Storage.prototype.setItem
    window.syntheticQuota=true
    Storage.prototype.setItem=function(k,v){
      if(k==='nexo.save'&&window.syntheticQuota)throw new DOMException('synthetic quota','QuotaExceededError')
      return set.call(this,k,v)
    }
  })
  await click(p,'[data-screen="title"] [data-action="settings"]')
  await click(p,'[data-screen="settings"] .toggle[data-setting="hints"]')
  await click(p,'[data-screen="settings"] [data-action="back"]')
  await click(p,'[data-screen="title"] [data-action="app"]')
  assert(await p.locator('[data-pwa-update]').isHidden(),'update allowed while current storage write failed')
  assert((await p.locator('[data-pwa-help]').innerText()).includes('not safely saved'),'update did not explain unsaved progress')
  await click(p,'[data-screen="app"] [data-action="back"]')
  await p.evaluate(()=>window.syntheticQuota=false)
  await click(p,'[data-screen="title"] [data-action="settings"]')
  await click(p,'[data-screen="settings"] .toggle[data-setting="hints"]')
  assert(await snapshot(p)===before,'successful save did not retain original synthetic progress')
  await click(p,'[data-screen="settings"] [data-action="back"]')
  await click(p,'[data-screen="title"] [data-action="app"]')
  await p.waitForSelector('[data-pwa-update]:not([hidden])')
  await click(p,'[data-pwa-update]')
  await click(p,'[data-screen="app"] [data-action="back"]')
  await activePractice(p)
  const resumedQuestion=await p.locator('.challenge-msg .d-question').innerText()
  await p.waitForFunction(()=>document.documentElement.dataset.pwaState==='update-available')
  assert(await p.evaluate(()=>performance.timeOrigin)===oldDoc,'delayed controller activation reloaded active practice')
  assert(await p.locator('.challenge-msg .d-question').innerText()===resumedQuestion,'delayed activation replaced practice question')
  // Complete this short practice while disconnected, in the same old document.
  const beforeOffline=requests.length
  disconnected=true
  await ctx.setOffline(true)
  for(let i=0;i<5;i++){
    // This round deliberately selects the same classification. Feedback and recap are real.
    await click(p,'[data-challenge="fake"]')
    await p.locator('.d-feedback .fb').waitFor()
    await click(p,'[data-action="flow-next"]')
  }
  await p.locator('[data-action="practice-again"]').waitFor()
  assert(await snapshot(p)===before,'offline practice awarded progression')
  assert(requests.slice(beforeOffline).every(path=>path==='/sw.js'),'offline practice requested network assets: '+requests.slice(beforeOffline).join(','))
  await click(p,'[data-action="practice-exit"]');await wait(p,'title')
  await click(p,'[data-screen="title"] [data-action="app"]')
  await p.waitForSelector('[data-pwa-update]:not([hidden])')
  await click(p,'[data-pwa-update]')
  await p.waitForSelector('meta[name="nexo-lesson-update"]',{state:'attached'});await ready(p)
  assert(await snapshot(p)===before,'explicit cached update lost synthetic progress')
  assert(await p.evaluate(()=>performance.timeOrigin)!==oldDoc,'explicit safe update did not reload')
  await click(p,'[data-screen="title"] [data-action="map"]');await wait(p,'map')
  await click(p,'[data-action="map-review-quiz"]');await wait(p,'dialog')
  const n=await p.evaluate(()=>window.__game.ui.flow.qs.length)
  let missed
  for(let i=0;i<n;i++){
    const options=await opts(p), index=options.findIndex(o=>o.correct===(i!==0))
    if(i===0)missed=[options[index].text,options[index].feedback,options.find(o=>o.correct).text,options.find(o=>o.correct).feedback]
    await click(p,'.opt[data-opt="'+index+'"]');await click(p,'[data-action="flow-next"]')
  }
  assert(await p.locator('.quiz-review-item').count()===1,'offline quiz recap missing')
  const review=await p.locator('.quiz-review-item').innerText()
  for(const line of missed)assert(review.includes(line),'offline recap lost answer/explanation')
  assert(await p.locator('[data-action="bonus"]').count()===0,'offline review exposed reward')
  assert(await snapshot(p)===before,'offline map quiz review mutated saved progress')
  await click(p,'[data-action="flow-close"]');await wait(p,'map')
  await click(p,'[data-screen="map"] [data-action="back"]');await wait(p,'title')
  assert(!api.length,'guest accessed account API')
  assert(requests.slice(beforeOffline).every(path=>path==='/sw.js'),'offline update/quiz requested network assets: '+requests.slice(beforeOffline).join(','))
  assert(!errors.length,errors.join(';'))
  await ctx.close()
  disconnected=false
  console.log('cached guest: active practice survives discovery and delayed controller activation; offline practice/recap; explicit cached update preserves full save, no network-served game assets/API requests (rejected browser worker checks: '+requests.slice(beforeOffline).length+')')

  // Distinct boot/fallback coverage. Denied getter is installed before any app JS.
  for(const mode of ['denied','quota']){
    const c=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',acceptDownloads:true})
    await c.addInitScript(({mode,fixture})=>{
      if(mode==='denied')Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('synthetic storage disabled','SecurityError')}})
      else{
        localStorage.setItem('nexo.save',JSON.stringify(fixture))
        const set=Storage.prototype.setItem
        window.syntheticQuota=true
        Storage.prototype.setItem=function(k,v){if(k==='nexo.save'&&window.syntheticQuota)throw new DOMException('synthetic quota','QuotaExceededError');return set.call(this,k,v)}
      }
    },{mode,fixture})
    const q=await c.newPage(), failures=[]
    q.on('pageerror',e=>failures.push(String(e)))
    await q.goto(url);await ready(q)
    if(mode==='denied')assert(await q.locator('.save-storage-warning').isVisible(),'getter denial warning not visible')
    const initial=await q.evaluate(()=>window.__game.save.data.hints)
    await click(q,'[data-screen="title"] [data-action="settings"]')
    await click(q,'[data-screen="settings"] .toggle[data-setting="hints"]')
    assert(await q.evaluate(()=>window.__game.save.data.hints)!==initial,'settings not retained in memory')
    assert(await q.locator('.settings-privacy').getAttribute('data-i18n')==='guide.privacyUnavailable','storage failure not described in settings')
    assert(await q.evaluate(()=>window.__game.save.cloudRecoveryBlocked),'automatic sync was not blocked')
    const pending=q.waitForEvent('download');await click(q,'[data-action="backup-export"]')
    const download=await pending
    const contents=JSON.parse(readFileSync(await download.path(),'utf8'))
    assert(contents.progress.hints!==initial&&!('playerName'in contents.progress),'in-memory backup invalid')
    if(mode==='quota'){
      assert(await q.evaluate(()=>JSON.parse(localStorage.getItem('nexo.save')).xp)===555,'old save overwritten')
      await q.evaluate(()=>window.syntheticQuota=false)
      await click(q,'[data-screen="settings"] .toggle[data-setting="muted"]')
      assert(await q.evaluate(()=>!window.__game.save.localPersistenceUnavailable),'save did not recover after quota cleared')
      assert(await q.evaluate(()=>JSON.parse(localStorage.getItem('nexo.save')).hints)!==initial,'recovered write missed in-memory changes')
    }
    assert(!failures.length,failures.join(';'))
    await c.close()
    console.log(mode+': boot, memory-only settings, bilingual state, private backup and safe persistence fallback passed')
  }
}finally{await browser?.close();await new Promise(r=>server.close(r));rmSync(temp,{recursive:true,force:true})}
