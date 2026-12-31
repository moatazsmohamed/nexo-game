// Genuine Chromium, production cache and synthetic guest/account fixtures only.
// An isolated account-enabled build (VITE_ACCOUNTS_API=/synthetic) is optional.
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { chromium } from 'playwright'
const accountDist=process.env.NEXO_RESET_TEST_DIST
if(accountDist&&!accountDist.startsWith('/tmp/nexo-local-reset-'))throw Error('Use a dedicated /tmp/nexo-local-reset-* build with VITE_ACCOUNTS_API=/synthetic')
const dir=resolve(accountDist||'dist')
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm'}
const requests=[],api=[]
let disconnected=false
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname
  requests.push({path,disconnected})
  if(disconnected){res.writeHead(503);res.end('disconnected fixture');return}
  if(path.startsWith('/synthetic/')){
    api.push({path,method:req.method})
    res.setHeader('content-type','application/json')
    res.setHeader('cache-control','no-store')
    if(accountDist&&path==='/synthetic/api/progress'&&req.method==='GET'){res.end(JSON.stringify({save:'{}',rev:7}));return}
    res.writeHead(500);res.end(JSON.stringify({error:'unexpected synthetic request'}));return
  }
  const file=resolve(dir,'.'+path.replace(/\/$/,'/index.html'))
  if(!file.startsWith(dir+'/')||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);res.end();return}
  res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'})
  res.end(readFileSync(file))
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port+'/'
const assert=(condition,msg)=>{if(!condition)throw Error(msg)}
const dict=Object.fromEntries(['ar','en'].map(l=>[l,JSON.parse(readFileSync('src/i18n/'+l+'.json','utf8'))]))
const fixture={version:2,locale:'en',started:true,playerName:'Synthetic Run',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,hero:'girl',accessories:{glasses:'round',hat:'cap'},companion:'robot',theme:'story',fontScale:1.3,sensitivity:1.8,musicVolume:.25,sfxVolume:.4,invertY:true,untimedQuiz:true,xp:555,badges:['mail-champ'],bossDone:true,legacyBossUnlocked:true,challengeBest:11,bonus:['mail'],activities:['lantern'],playSeconds:123,answered:12,correct:11,leaderboard:[{name:'Prior synthetic',score:100,seconds:60,at:1}],islands:{mail:{shields:[0],letters:[1],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:3,done:true}}}
const account={nickname:'Synthetic account',code:'AAAA-BBBB',token:'a'.repeat(64),rev:7}
const ready=async p=>{await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000});await active(p,'title')}
const active=(p,screen)=>p.waitForSelector('#ui[data-active-screen="'+screen+'"]')
const action=(p,screen,a)=>p.locator('[data-screen="'+screen+'"] [data-action="'+a+'"]').click()
const save=p=>p.evaluate(()=>JSON.stringify(window.__game.save.data))
const raw=p=>p.evaluate(()=>localStorage.getItem('nexo.save'))
const init=async(ctx,locale,connected,hold=false)=>{
  await ctx.addInitScript(({fixture,connected,account,hold})=>{
    if(sessionStorage.getItem('synthetic-fixture'))return
    localStorage.setItem('nexo.save',JSON.stringify(hold?{...fixture,localRecoveryHold:true}:fixture))
    if(connected)localStorage.setItem('nexo.account',JSON.stringify(account))
    localStorage.setItem('synthetic-unrelated','keep')
    sessionStorage.setItem('synthetic-fixture','yes')
  },{fixture:{...fixture,locale},connected,account,hold})
}
const reset=async(p,locale,connected,caseLabel)=>{
  const before=await save(p),beforeRaw=await raw(p),accountRaw=await p.evaluate(()=>localStorage.getItem('nexo.account'))
  const beforeCalls=api.length
  const dialogs=[];let accept=false
  const listener=async d=>{dialogs.push({type:d.type(),message:d.message()});if(accept)await d.accept();else await d.dismiss()}
  p.on('dialog',listener)
  await action(p,'title','settings')
  for(const [id,key] of [['reset-removes','settings.resetRemoves'],['reset-keeps','settings.resetKeeps'],['reset-cloud','settings.resetCloud']]){
    const node=p.locator('#'+id)
    assert(await node.innerText()===dict[locale][key],caseLabel+' reset scope missing or untranslated '+id)
  }
  const button=p.locator('[data-screen="settings"] [data-action="reset"]')
  assert(await button.getAttribute('aria-describedby')==='reset-removes reset-keeps reset-cloud','reset scope inaccessible')
  await button.click()
  assert(dialogs.length===1&&dialogs[0].type==='confirm'&&dialogs[0].message===dict[locale]['settings.resetConfirm'],caseLabel+' incorrect confirmation')
  assert(await save(p)===before&&await raw(p)===beforeRaw,caseLabel+' cancellation mutated run')
  assert(await button.isVisible(),caseLabel+' cancellation unexpectedly navigated')
  // Failure is handled after a single explicit confirmation with no state replacement.
  await p.evaluate(()=>{
    const set=Storage.prototype.setItem
    window.resetQuota=true
    Storage.prototype.setItem=function(k,v){if(k==='nexo.save'&&window.resetQuota)throw new DOMException('synthetic quota','QuotaExceededError');return set.call(this,k,v)}
  })
  accept=true;await button.click()
  assert(dialogs.length===2,caseLabel+' failure did not use one confirmation')
  assert(await p.locator('[data-slot="reset-status"]').innerText()===dict[locale]['settings.resetFailed'],caseLabel+' write failure not shown')
  assert(await save(p)===before&&await raw(p)===beforeRaw,caseLabel+' failed reset replaced run')
  await p.evaluate(()=>window.resetQuota=false)
  await button.click();await active(p,'title')
  assert(dialogs.length===3,caseLabel+' success required other confirmations')
  const expected={...JSON.parse(before),tutorialDone:false,playerName:'',started:false,xp:0,badges:[],islands:{},bossDone:false,legacyBossUnlocked:false,challengeBest:-1,bonus:[],activities:[],playSeconds:0,correct:0,answered:0}
  const actual=JSON.parse(await save(p))
  assert(JSON.stringify(actual)===JSON.stringify(expected),caseLabel+' incorrect reset/preserved fields '+JSON.stringify(actual))
  assert(await p.locator('[data-screen="title"] [data-action="play"] > span').innerText()===dict[locale]['menu.start'],caseLabel+' start title not updated')
  assert(await p.evaluate(()=>window.__game.save.cloudRecoveryBlocked),'reset missing hold')
  assert(await p.evaluate(()=>JSON.parse(localStorage.getItem('nexo.save')).localRecoveryHold===true),'hold not durable')
  assert(await p.evaluate(()=>localStorage.getItem('nexo.account'))===accountRaw,'account identity modified')
  assert(await p.evaluate(()=>localStorage.getItem('synthetic-unrelated'))==='keep','unrelated key altered')
  await p.reload();await ready(p)
  assert(await save(p)===JSON.stringify(expected),caseLabel+' preferences/reset lost after reload')
  assert(await p.evaluate(()=>window.__game.save.cloudRecoveryBlocked),'reset hold lost on reload')
  if(connected)assert(await p.locator('.save-cloud-hold').isVisible(),'connected reset hold warning missing')
  // Subsequent preference changes also remain local. Wait beyond the sync debounce.
  await action(p,'title','settings')
  await p.locator('[data-screen="settings"] .toggle[data-setting="hints"]').click()
  assert(await p.evaluate(()=>window.__game.save.data.hints)===!expected.hints,'preference not usable after reset')
  await p.waitForTimeout(2400)
  assert(api.length===beforeCalls,'reset or subsequent setting accessed account service')
  assert(await p.evaluate(()=>localStorage.getItem('nexo.account'))===accountRaw,'account changed after reset')
  p.off('dialog',listener)
  console.log(caseLabel+': cancelled, quota failure and confirmed reset each use one dialog, current run only cleared, preferences/score board/account unchanged, durable hold across reopen, no account calls after reset')
}
const fonts=async(p,cdp,locale,theme)=>{
  await action(p,'title','settings');await active(p,'settings')
  assert(await p.locator('[data-screen="settings"] .modal-title').innerText()===dict[locale]['settings.title'],locale+' '+theme+' settings title')
  assert(await p.locator('#reset-removes').innerText()===dict[locale]['settings.resetRemoves'],locale+' '+theme+' body text')
  assert(await p.evaluate(()=>document.documentElement.lang)===locale,locale+' wrong document language')
  assert(await p.evaluate(()=>document.documentElement.dir)===(locale==='ar'?'rtl':'ltr'),locale+' wrong direction')
  // Wait for actually used subset faces, not only the FontFaceSet check that can report
  // success for missing families. CDP verifies real custom-font glyphs for visible DOM text.
  const loaded=await p.evaluate(async locale=>{
    const sample=locale==='ar'?'الإعدادات':'Settings'
    const families=['Baloo Bhaijaan 2','Noto Kufi Arabic']
    await Promise.all(families.map(async family=>{await document.fonts.load('800 32px "'+family+'"',sample)}))
    await document.fonts.ready
    return families.map(family=>[family,[...document.fonts].filter(f=>f.family.replace(/["']/g,'')===family&&f.status==='loaded').map(f=>f.unicodeRange)])
  },locale)
  for(const [family,ranges] of loaded)assert(ranges.some(r=>locale==='ar'?r.includes('U+600'):r.includes('U+0-FF')),locale+' '+theme+' '+family+' subset not loaded '+JSON.stringify(ranges))
  const {root}=await cdp.send('DOM.getDocument')
  for(const [selector,family] of [['[data-screen="settings"] .modal-title','Baloo Bhaijaan 2'],['#reset-removes','Noto Kufi Arabic']]){
    const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector})
    assert(nodeId>0,'font audit node missing')
    const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId})
    assert(fonts.some(f=>f.isCustomFont&&f.glyphCount>0&&f.familyName.toLowerCase().includes(family.toLowerCase())),locale+' '+theme+' '+selector+' did not render selected custom font '+JSON.stringify(fonts))
  }
  // Also check real lesson question and feedback off network.
  await action(p,'settings','back')
  await action(p,'title','practice-title');await active(p,'dialog')
  assert(await p.locator('.dialog-card').innerText().then(t=>t.includes(dict[locale]['challenge.practice.title'])),locale+' '+theme+' practice config translation')
  await p.locator('[data-practice-topic="source"]').click()
  await p.locator('[data-practice-length="short"]').click()
  await p.locator('[data-action="practice-begin"]').click()
  const question=await p.locator('.challenge-msg .d-question').innerText()
  assert((locale==='ar'?/[\u0600-\u06ff]/:/[A-Za-z]/).test(question),locale+' '+theme+' lesson text missing')
  await p.locator('[data-challenge="fake"]').click()
  await p.locator('.d-feedback .fb').waitFor()
  assert((locale==='ar'?/[\u0600-\u06ff]/:/[A-Za-z]/).test(await p.locator('.d-feedback .fb').innerText()),locale+' '+theme+' feedback text missing')
  await p.locator('[data-action="practice-exit"]').click();await active(p,'title')
  console.log(locale+' '+theme+': offline title, direction, actual custom Arabic/Latin display & body glyphs, practice question and feedback')
}
let browser
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  if(accountDist){
    for(const [locale,hold] of [['ar',false],['en',true]]){
      const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
      const p=await ctx.newPage(),errs=[]
      p.setDefaultTimeout(60000);p.on('pageerror',e=>errs.push(String(e)))
      const baseline=api.length
      await init(ctx,locale,true,hold)
      await p.goto(url);await ready(p)
      await p.waitForTimeout(300)
      assert(api.length-baseline===(hold?0:1),'connected boot unexpected API requests')
      await reset(p,locale,true,'connected '+locale+(hold?' previously held':' initially unheld'))
      assert(!errs.length,errs.join(';'))
      await ctx.close()
    }
    assert(api.length===1&&api[0].method==='GET','connected reset unexpectedly wrote: '+JSON.stringify(api))
  }else{
    for(const locale of ['ar','en']){
      disconnected=false
      const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
      const p=await ctx.newPage(),errs=[]
      p.setDefaultTimeout(60000);p.on('pageerror',e=>errs.push(String(e)))
      await init(ctx,locale,false)
      await p.goto(url);await ready(p)
      await p.waitForFunction(()=>document.documentElement.dataset.pwaState==='ready')
      await p.reload();await ready(p)
      assert(await p.evaluate(()=>!!navigator.serviceWorker.controller),'missing SW controller')
      const cachePaths=await p.evaluate(async()=>{
        const names=await caches.keys(),result=[]
        for(const name of names)for(const req of await (await caches.open(name)).keys())if(new URL(req.url).pathname.endsWith('.woff2'))result.push(new URL(req.url).pathname)
        return result
      })
      const expectedFonts=['BalooBhaijaan2-arabic.woff2','BalooBhaijaan2-latin.woff2','NotoKufiArabic-arabic.woff2','NotoKufiArabic-latin.woff2'].map(file=>'/fonts/'+file).sort()
      assert(JSON.stringify(cachePaths.sort())===JSON.stringify(expectedFonts),'expected exactly four unique public font URLs in verified cache: '+JSON.stringify(cachePaths))
      console.log(locale+': verified exactly four unique font URLs (no hashed duplicates)')
      const cdp=await ctx.newCDPSession(p)
      await cdp.send('DOM.enable');await cdp.send('CSS.enable');await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
      disconnected=true;await ctx.setOffline(true)
      for(const theme of ['story','neon','robots','paper','ocean']){
        if(theme!=='story'){
          await p.locator('[data-screen="title"] [data-theme-pick="'+theme+'"]').click()
          await p.waitForFunction(theme=>document.body.dataset.theme===theme&&!!window.__game?.game,theme,{timeout:60000})
        }
        await p.reload();await ready(p)
        assert(await p.evaluate(()=>!!navigator.serviceWorker.controller&&document.body.dataset.theme)===theme,'offline theme/controller not restored '+theme)
        await fonts(p,cdp,locale,theme)
      }
      await reset(p,locale,false,'offline guest '+locale)
      assert(!errs.length,errs.join(';'))
      await ctx.close()
    }
    assert(!api.length,'guest accessed account API')
    assert(requests.filter(r=>r.disconnected).every(r=>r.path==='/sw.js'),'offline network assets attempted: '+JSON.stringify(requests.filter(r=>r.disconnected)))
    console.log('offline: all ten theme/locale combinations; no network-served assets/API; rejected worker refresh requests '+requests.filter(r=>r.disconnected).length)
  }
}finally{await browser?.close(); await new Promise(r=>server.close(r))}
