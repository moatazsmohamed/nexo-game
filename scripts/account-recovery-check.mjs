// Isolated API-enabled build only. Every synthetic service request is mocked on loopback.
// Never run with a real account or API URL.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const outDir=process.env.NEXO_ACCOUNT_TEST_DIST
if(!outDir?.startsWith('/tmp/nexo-account-recovery-'))throw Error('Use a dedicated /tmp/nexo-account-recovery-* build with VITE_ACCOUNTS_API=/synthetic')
const port=7600+Math.floor(Math.random()*300),url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--outDir',outDir],{stdio:'ignore'})
const assert=(v,m)=>{if(!v)throw Error(m)}
let browser
try {
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const raw='{unreadable'
  const remote={...JSON.parse(readFileSync('tests/fixtures/saves/v2-english.json','utf8')),locale:'en',theme:'story',xp:1000,narration:false}
  const calls=[],errors=[]
  await context.route('**/*',async route=>{
    const r=route.request(),path=new URL(r.url()).pathname
    if(!r.url().startsWith(url))return route.abort()
    if(path.startsWith('/synthetic/')){
      calls.push({method:r.method(),path})
      if(r.method()==='GET'&&path==='/synthetic/api/progress')return route.fulfill({json:{save:JSON.stringify(calls.length===1?{version:2}:remote),rev:7}})
      return route.fulfill({status:500,json:{error:'unexpected synthetic write'}})
    }
    return route.continue()
  })
  await context.addInitScript(raw=>{
    if(!sessionStorage.getItem('fixture')){
      localStorage.setItem('nexo.save',raw)
      localStorage.setItem('nexo.account',JSON.stringify({nickname:'Synthetic',code:'AAAA-BBBB',token:'x'.repeat(64),rev:7}))
      sessionStorage.setItem('fixture','yes')
    }
  },raw)
  const p=await context.newPage();p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(String(e)))
  await p.goto(url)
  await p.waitForFunction(()=>!!window.__game?.game)
  assert(await p.locator('.save-recovery').isVisible(),'Arabic recovery notice not initialized')
  assert(await p.evaluate(()=>document.documentElement.lang)==='ar','unreadable save locale fallback incorrect')
  assert(await p.evaluate(()=>localStorage.getItem('nexo.save'))===raw,'boot overwrote original')
  assert(calls.length===0,'automatic pull occurred during initial recovery')
  await p.locator('[data-screen="title"] [data-action="guide"]').tap()
  assert(await p.locator('.guide-privacy').getAttribute('data-i18n')==='guide.privacyRecovery','guide must explain temporary unreplaced recovery')
  await p.locator('[data-screen="guide"] [data-action="back"]').tap()
  await p.locator('[data-screen="title"] [data-action="settings"]').tap()
  assert(await p.locator('.settings-privacy').getAttribute('data-i18n')==='guide.privacyRecovery','settings must distinguish temporary recovery')
  await p.locator('[data-screen="settings"] [data-action="back"]').tap()
  assert(await p.evaluate(()=>localStorage.getItem('nexo.save'))===raw,'privacy review changed unreadable original')
  await p.locator('[data-action="save-recovery-accept"]').tap()
  assert(await p.locator('.save-cloud-hold').isVisible(),'cloud hold notice not visible after acceptance')
  await p.evaluate(()=>window.__game.save.update({xp:9999}))
  await p.reload();await p.waitForFunction(()=>!!window.__game?.game)
  assert(await p.locator('.save-cloud-hold').isVisible(),'hold lost after reload')
  assert(await p.evaluate(()=>window.__game.save.cloudRecoveryBlocked&&window.__game.save.data.xp===9999),'held temporary progress lost or unblocked')
  assert(calls.length===0,'automatic sync during hold')
  await p.locator('[data-screen="title"] [data-action="settings"]').tap()
  await p.locator('[data-screen="settings"] [data-action="account"]').tap()
  await p.waitForSelector('.account-recovery')
  p.once('dialog',async d=>{assert(d.type()==='confirm','unexpected dialog');await d.accept()})
  await p.locator('[data-action="account-restore-recovery"]').tap()
  await p.waitForFunction(()=>document.querySelector('[data-action="account-restore-recovery"]')?.disabled===false)
  assert(await p.evaluate(()=>window.__game.save.cloudRecoveryBlocked&&window.__game.save.data.xp===9999),'truncated v2 cloud was accepted')
  assert(calls.length===1,'failed explicit restore caused extra requests')
  p.once('dialog',async d=>{assert(d.type()==='confirm','unexpected dialog');await d.accept()})
  await p.locator('[data-action="account-restore-recovery"]').tap()
  await p.waitForFunction(()=>document.documentElement.lang==='en'&&!!window.__game?.game)
  assert(await p.evaluate(()=>window.__game.save.data.xp===1000&&!window.__game.save.cloudRecoveryBlocked),'explicit restore did not prefer valid equal-revision cloud copy')
  assert(!await p.locator('.save-cloud-hold').isVisible(),'hold notice remained after restoration')
  assert(calls.length>=1&&calls.every(c=>c.method==='GET'&&c.path==='/synthetic/api/progress'),'unexpected synthetic network write')
  assert(!errors.length,errors.join('; '))
  console.log('account recovery: original held, Arabic then English UI, temporary XP 9999 not pushed, truncated v2 refused, explicit equal-revision GET restored XP 1000, no writes; '+JSON.stringify(calls))
  await context.close()
}finally{await browser?.close();server.kill('SIGTERM')}
