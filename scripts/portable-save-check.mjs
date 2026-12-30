// Real local Chromium UI with an isolated API-enabled build. Never uses a real account/API.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const dist=process.env.NEXO_PORTABLE_TEST_DIST
const defaultOnly=process.env.NEXO_PORTABLE_DEFAULT_ONLY==='1'
if(!dist?.startsWith('/tmp/nexo-portable-')) throw Error('Use dedicated /tmp/nexo-portable-* build with VITE_ACCOUNTS_API=/synthetic')
const port=8100+Math.floor(Math.random()*300),url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--outDir',dist],{stdio:'ignore'})
const assert=(v,m)=>{if(!v)throw Error(m)}
const original=JSON.parse(readFileSync('tests/fixtures/saves/v2-english.json','utf8'))
const base={...original,theme:'story',xp:500,playerName:'Fixture Local',narration:false,reducedMotion:true,
  leaderboard:[{name:'Fixture Local',score:500,seconds:80,at:123}]}
const identity={nickname:'Fixture Account',code:'AAAA-BBBB',token:'x'.repeat(64),rev:7}
const settings=p=>p.locator('[data-screen="title"] [data-action="settings"]').click()
const fileBuffer=(raw)=>({name:'synthetic-progress.json',mimeType:'application/json',buffer:Buffer.from(raw)})
async function selectFile(p,raw){
  const chooser=p.waitForEvent('filechooser')
  await p.locator('[data-action="backup-import"]').click()
  await (await chooser).setFiles(fileBuffer(raw))
}
let browser
try{
  let ready=false
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,150))}
  assert(ready,'local preview unavailable')
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [locale,width,height,connected] of defaultOnly?[['en',390,844,false]]:[['ar',390,844,true],['en',1280,720,false]]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true})
    const calls=[],errors=[]
    await context.route('**/*',async route=>{
      const r=route.request(),path=new URL(r.url()).pathname
      if(!r.url().startsWith(url))return route.abort()
      if(path.startsWith('/synthetic/')){
        calls.push({method:r.method(),path})
        if(r.method()==='GET'&&path==='/synthetic/api/progress')return route.fulfill({json:{save:JSON.stringify({...base,locale}),rev:7}})
        return route.fulfill({status:500,json:{error:'unexpected synthetic write'}})
      }
      return route.continue()
    })
    await context.addInitScript(({save,identity,connected})=>{
      if(!sessionStorage.getItem('fixture')){
        localStorage.setItem('nexo.save',JSON.stringify(save))
        if(connected)localStorage.setItem('nexo.account',JSON.stringify(identity))
        sessionStorage.setItem('fixture','yes')
      }
    },{save:{...base,locale},identity,connected})
    const p=await context.newPage();p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url);await p.waitForFunction(()=>!!window.__game?.game)
    assert(await p.evaluate(()=>document.documentElement.lang)===locale,'wrong locale')
    const privacyKey=defaultOnly?'guide.privacy':connected?'guide.privacyAccount':'guide.privacyNoAccount'
    const heldKey=defaultOnly?'guide.privacyHeldLocal':'guide.privacyHeld'
    await p.locator('[data-screen="title"] [data-action="guide"]').click()
    assert(await p.locator('.guide-privacy').getAttribute('data-i18n')===privacyKey,'guide state mismatch')
    await p.locator('[data-screen="guide"] [data-action="back"]').click()
    await settings(p)
    assert(await p.locator('.settings-privacy').getAttribute('data-i18n')===privacyKey,'settings state mismatch')
    const initial=await p.evaluate(()=>localStorage.getItem('nexo.save'))
    const accountBefore=await p.evaluate(()=>localStorage.getItem('nexo.account'))
    const pending=p.waitForEvent('download')
    if(width<500) await p.locator('[data-action="backup-export"]').tap()
    else { await p.locator('[data-action="backup-export"]').focus();await p.keyboard.press('Space') }
    const download=await pending
    assert(download.suggestedFilename()==='nexo-progress.json','filename contains identity')
    const backup=readFileSync(await download.path(),'utf8'), object=JSON.parse(backup)
    assert(object.format==='nexo-progress'&&object.version===1&&object.progress.xp===500,'wrong export shape')
    for(const forbidden of ['playerName','leaderboard','token','code','localRecoveryHold','Fixture Local','Fixture Account',identity.code,identity.token])assert(!backup.includes(forbidden),'portable export leaked '+forbidden)
    assert(await p.evaluate(()=>localStorage.getItem('nexo.save'))===initial,'export changed current save')
    for(const bad of ['{bad',JSON.stringify({...object,version:2}),JSON.stringify({...object,progress:{version:2,xp:1}}),' '.repeat(128*1024+1)]){
      await selectFile(p,bad)
      await p.locator('[data-backup-result="backup.invalid"]').waitFor()
      assert(await p.evaluate(()=>localStorage.getItem('nexo.save'))===initial,'invalid file mutated save')
    }
    const imported={...object,progress:{...object.progress,xp:2450,locale:locale==='ar'?'en':'ar'}}
    let sawCancel=false
    p.once('dialog',async d=>{sawCancel=d.type()==='confirm'&&d.message().includes(locale==='ar'?'٢٬٤٥٠':'2,450');await d.dismiss()})
    await selectFile(p,JSON.stringify(imported))
    await p.locator('[data-backup-result="backup.cancelled"]').waitFor()
    assert(sawCancel,'did not show localized XP/confirmation')
    assert(await p.evaluate(()=>localStorage.getItem('nexo.save'))===initial,'cancel changed save')
    const baseline=calls.length
    p.once('dialog',async d=>{assert(d.type()==='confirm','missing explicit overwrite confirmation');await d.accept()})
    await selectFile(p,JSON.stringify(imported))
    await p.waitForFunction(expected=>document.documentElement.lang===expected&&!!window.__game?.game,imported.progress.locale)
    const after=await p.evaluate(()=>JSON.parse(localStorage.getItem('nexo.save')))
    assert(after.xp===2450&&after.localRecoveryHold===true,'import or hold not committed')
    assert(after.playerName==='Fixture Local'&&JSON.stringify(after.leaderboard)===JSON.stringify(base.leaderboard),'destination name/board was replaced')
    assert(await p.evaluate(()=>localStorage.getItem('nexo.account'))===accountBefore,'account identity changed')
    await settings(p)
    assert(await p.locator('.settings-privacy').getAttribute('data-i18n')===heldKey,'held state not explained')
    // A real subsequent preference change exercises the ordinary debounced account sync path.
    await p.locator('[data-screen="settings"] .toggle[data-setting="hints"]').click()
    const changed=await p.evaluate(()=>JSON.parse(localStorage.getItem('nexo.save')))
    assert(changed.hints===!after.hints&&changed.localRecoveryHold===true,'preference write lost hold')
    await p.waitForTimeout(2200)
    assert(calls.length===baseline&&calls.every(c=>c.method==='GET'),'automatic account request after import '+JSON.stringify(calls))
    await p.reload();await p.waitForFunction(()=>!!window.__game?.game)
    assert(await p.evaluate(()=>window.__game.save.cloudRecoveryBlocked&&window.__game.save.data.xp===2450),'reloaded hold missing')
    assert(calls.length===baseline,'automatic pull occurred after held reload')
    assert(!errors.length,errors.join('; '))
    console.log(locale+' '+width+'x'+height+': actual export, invalid/oversized/new-version rejection, cancel, explicit cross-language import, retained name/board and account state, reload held; '+JSON.stringify(calls))
    await context.close()
  }
}finally{await browser?.close();server.kill('SIGTERM')}
