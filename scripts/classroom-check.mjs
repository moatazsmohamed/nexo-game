// Real cached production Chromium; only synthetic local records. No real accounts or services.
// CHROMIUM_PATH may select an existing compatible executable. Artifacts go outside the repo.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, extname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'

const dir = resolve('dist')
const artifacts = mkdtempSync(join(tmpdir(), 'nexo-classroom-'))
const mime = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp', '.wasm':'application/wasm' }
const rejected = []
let disconnected = false
const server = createServer((req,res)=>{
  const path = new URL(req.url,'http://localhost').pathname
  if (disconnected) { rejected.push(path); res.writeHead(503); res.end('fixture offline'); return }
  const file = resolve(dir, '.'+path.replace(/\/$/,'/index.html'))
  if (!file.startsWith(dir+'/') || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return }
  res.writeHead(200, {'content-type':mime[extname(file)] || 'application/octet-stream', 'cache-control':'no-store'})
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port+'/'
const fixture = { version:2, locale:'en', started:true, tutorialDone:true, playerName:'PRIVATE_PLAYER_1', xp:987654, muted:true, quality:'low', autoQuality:false, reducedMotion:true, theme:'story', fontScale:1.5, localRecoveryHold:true, leaderboard:[{name:'PRIVATE_BOARD_1',score:999,seconds:44,at:1}] }
const account = JSON.stringify({nickname:'PRIVATE_ACCT_1', code:'SYNTHETIC-CODE',token:'a'.repeat(64),rev:5})
const active = (p,s) => p.waitForSelector('#ui[data-active-screen="'+s+'"]')
const action = (p,s,a) => p.locator('[data-screen="'+s+'"] [data-action="'+a+'"]').click()
const getState = p => p.evaluate(()=>JSON.stringify({save:window.__game.save.data, raw:localStorage.getItem('nexo.save'), account:localStorage.getItem('nexo.account'), unrelated:localStorage.getItem('synthetic-unrelated'), held:window.__game.save.cloudRecoveryBlocked}))
const privateMarkers = ['PRIVATE_PLAYER_1','PRIVATE_ACCT_1','PRIVATE_BOARD_1','SYNTHETIC-CODE','987654']
function verifyNoIdentifiers(text){for (const marker of privateMarkers) assert.ok(!text.includes(marker),'private identifier leaked: '+marker)}
async function auditActions(page, screen) {
  const problems=await page.evaluate(screen=>{
    const root=document.querySelector('[data-screen="'+screen+'"]')
    const modal=root.querySelector('.modal')
    const issues=[]
    if(modal.scrollWidth>modal.clientWidth+3)issues.push('horizontal modal overflow')
    const buttons=[...root.querySelectorAll('button:not([disabled])')].filter(el=>el.getBoundingClientRect().width>0)
    const rects=[]
    for(const b of buttons){
      const rect=b.getBoundingClientRect()
      if(rect.width<43.5||rect.height<43.5)issues.push('small '+b.dataset.action)
      if(rect.left<0||rect.right>window.innerWidth+2)issues.push('offscreen '+b.dataset.action)
      const range=document.createRange();range.selectNodeContents(b)
      for(const t of range.getClientRects())if(t.left<rect.left-3||t.right>rect.right+3||t.top<rect.top-4||t.bottom>rect.bottom+4)issues.push('clipped '+b.dataset.action)
      for(const other of rects)if(Math.min(rect.right,other.right)-Math.max(rect.left,other.left)>2&&Math.min(rect.bottom,other.bottom)-Math.max(rect.top,other.top)>2)issues.push('overlap '+b.dataset.action)
      rects.push(rect)
    }
    return issues
  },screen)
  assert.deepEqual(problems,[],screen+' narrow layout')
}
async function pdf(page, locale, screen, label){
  await page.emulateMedia({media:'print'})
  const view=await page.evaluate(()=>{
    const visible=e=>{const s=getComputedStyle(e);return s.display!=='none'&&s.visibility!=='hidden'&&e.getBoundingClientRect().height>0}
    const outline=document.querySelector('.screen-classroom')
    const guide=document.querySelector('.screen-guide')
    const discussion=document.querySelector('.screen-discussion')
    const h=outline.querySelector('.modal')
    return {outline:visible(outline),guide:visible(guide),discussion:visible(discussion), outlineText:h.innerText, width:h.getBoundingClientRect().width, scrollWidth:h.scrollWidth, nav:visible(outline.querySelector('nav')), active:document.querySelector('#ui').dataset.activeScreen}
  })
  assert.equal(view.active,screen);assert.equal(view.outline,true);assert.equal(view.guide,false)
  assert.equal(view.discussion,false);assert.equal(view.nav,false); assert.ok(view.scrollWidth<=view.width+2)
  verifyNoIdentifiers(view.outlineText)
  const file=join(artifacts,locale+'-'+label+'.pdf')
  await page.pdf({path:file, preferCSSPageSize:true, printBackground:false})
  const info=execFileSync('pdfinfo',[file],{encoding:'utf8'})
  assert.match(info,/Pages:\s+1\b/)
  const dimensions=info.match(/Page size:\s+([\d.]+) x ([\d.]+) pts \(A4\)/)
  assert.ok(dimensions && Math.abs(Number(dimensions[1])-595.28)<2 && Math.abs(Number(dimensions[2])-841.89)<2,'not A4 dimensions')
  const extracted=execFileSync('pdftotext',[file,'-'],{encoding:'utf8'})
  verifyNoIdentifiers(extracted)
  assert.ok(extracted.trim().length>300,'printed teaching content absent')
  if(locale==='en'){for(const term of ['Start together','Explore a lesson','Talk in groups','Wrap up'])assert.ok(extracted.includes(term),'missing printed heading '+term)}
  else assert.ok(/[\u0600-\u06ff]{2,}/.test(extracted),'Arabic print text missing')
  await page.emulateMedia({media:'screen'})
  return file
}
let browser
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const locale of ['ar','en']){
    disconnected=false
    const dictionary=JSON.parse(readFileSync('src/i18n/'+locale+'.json','utf8'))
    const ctx=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true})
    const requests=[]
    const p=await ctx.newPage(), errors=[]
    p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>requests.push(r.url()))
    await ctx.addInitScript(({save,account})=>{
      if(!sessionStorage.getItem('fixture')){
        localStorage.setItem('nexo.save',JSON.stringify(save))
        localStorage.setItem('nexo.account',account)
        localStorage.setItem('synthetic-unrelated','keep')
        sessionStorage.setItem('fixture','yes')
      }
    },{save:{...fixture,locale},account})
    await p.goto(url);await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000});await active(p,'title')
    await p.waitForFunction(()=>document.documentElement.dataset.pwaState==='ready')
    await p.reload();await active(p,'title')
    assert.equal(await p.evaluate(()=>!!navigator.serviceWorker.controller),true)
    await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
    const before=await getState(p);assert.ok(JSON.parse(before).held)
    disconnected=true;await ctx.setOffline(true)
    const cdp=await ctx.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
    await p.reload();await active(p,'title');await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
    assert.equal(await p.evaluate(()=>!!navigator.serviceWorker.controller),true)
    const offlineBefore=await getState(p);assert.equal(offlineBefore,before)
    await action(p,'title','guide');await active(p,'guide')
    assert.equal(await p.locator('.rp-name').innerText(),fixture.playerName) // private report populated, printable outline must exclude it
    await action(p,'guide','classroom');await active(p,'classroom')
    assert.equal(await p.locator('[data-screen="classroom"] .modal-title').innerText(),dictionary['classroom.title'])
    assert.equal(await p.locator('.classroom-steps li').count(),4)
    assert.equal(await p.evaluate(()=>document.documentElement.dir),locale==='ar'?'rtl':'ltr')
    verifyNoIdentifiers(await p.locator('.classroom').innerText())
    await auditActions(p,'classroom')
    await p.evaluate(()=>{window.classroomPrintCalls=0;window.print=()=>window.classroomPrintCalls++})
    await action(p,'classroom','classroom-print')
    assert.equal(await p.evaluate(()=>window.classroomPrintCalls),1)
    const file=await pdf(p,locale,'classroom','outline')
    await action(p,'classroom','discussion');await active(p,'discussion')
    const prompt=()=>p.locator('.discussion-prompt').innerText()
    const next=p.locator('[data-action="discussion-next"]'),prev=p.locator('[data-action="discussion-prev"]')
    const reveal=p.locator('[data-action="discussion-reveal"]')
    const takeaway=p.locator('#discussion-takeaway')
    const first=await prompt();assert.ok(first.length>15)
    assert.equal(await prev.isDisabled(),true)
    assert.equal(await takeaway.isVisible(),false)
    assert.equal(await reveal.getAttribute('aria-expanded'),'false')
    await reveal.focus();await p.keyboard.press('Space')
    assert.equal(await takeaway.isVisible(),true)
    assert.equal(await reveal.getAttribute('aria-expanded'),'true')
    assert.ok((await takeaway.innerText()).length>15)
    await reveal.click();assert.equal(await takeaway.isVisible(),false)
    const seen=new Set()
    for(let i=0;i<6;i++){
      assert.equal(await takeaway.isVisible(),false)
      const content=await prompt();assert.ok(content.length>15);seen.add(content)
      verifyNoIdentifiers(await p.locator('.discussion').innerText())
      await auditActions(p,'discussion')
      await reveal.click();assert.equal(await takeaway.isVisible(),true)
      assert.ok((await takeaway.innerText()).length>15)
      if(i<5){await next.click();assert.equal(await p.locator('.discussion-topic').evaluate(e=>document.activeElement===e),true)}
    }
    assert.equal(seen.size,6);assert.equal(await next.isDisabled(),true)
    assert.equal(await p.locator('.discussion input,.discussion textarea,.discussion select').count(),0)
    await prev.click();assert.equal(await takeaway.isVisible(),false)
    await action(p,'discussion','discussion-restart');assert.equal(await prompt(),first)
    await pdf(p,locale,'discussion','shortcut-scope')
    await action(p,'discussion','back');await active(p,'classroom')
    await action(p,'classroom','discussion');await active(p,'discussion');assert.equal(await prompt(),first)
    await p.keyboard.press('Escape');await active(p,'classroom')
    await action(p,'classroom','back');await active(p,'guide')
    await action(p,'guide','back');await active(p,'title')
    assert.equal(await getState(p),offlineBefore,'classroom or discussion changed a saved record or hold')
    assert.ok(!requests.some(x=>/\/api\//.test(x)||!x.startsWith(url)),'unexpected remote/API request')
    assert.deepEqual(errors,[])
    console.log(locale+': cached offline classroom; 1-page A4 '+file+'; discussion 6 bilingual cards, reveal, keyboard, boundaries, re-entry, no personal inputs, no changes to progress/hold/account')
    await ctx.close()
  }
  assert.ok(rejected.every(x=>x==='/sw.js'),'offline assets requested: '+JSON.stringify(rejected))
  console.log('PDF artifacts: '+artifacts+'; rejected background worker checks: '+rejected.length)
}finally{await browser?.close();await new Promise(r=>server.close(r))}
