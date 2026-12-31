// Real cached production Chromium; only synthetic local records. No real accounts or services.
// CHROMIUM_PATH may select an existing compatible executable. Artifacts go outside the repo.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, extname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'

const accountDist=process.env.NEXO_REPORT_TEST_DIST
if(accountDist&&!accountDist.startsWith('/tmp/nexo-report-'))throw Error('Use dedicated /tmp/nexo-report-* build with VITE_ACCOUNTS_API=/synthetic')
const dir = resolve(accountDist||'dist')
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
const privateMarkers = ['PRIVATE_PLAYER_1','PRIVATE_ACCT_1','PRIVATE_BOARD_1','SYNTHETIC-CODE','a'.repeat(64),'987654']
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
async function lessonCardsPdf(page, locale, dictionary) {
  const root=page.locator('.screen-lesson-cards')
  assert.equal(await root.getByRole('article').count(),9)
  assert.equal(await root.locator('.lesson-card-sheet').count(),3)
  assert.deepEqual(await root.locator('.lesson-reference-card').evaluateAll(cards=>cards.map(c=>c.dataset.lesson)),['mail','locks','privacy','friends','lab','strangers','images','screentime','permissions'])
  for (const card of await root.getByRole('article').all()) {
    assert.ok((await card.locator('h4').innerText()).trim().length>5)
    assert.equal(await card.locator('dt').count(),2)
    assert.equal(await card.locator('dd').count(),2)
    assert.equal(await card.locator('li').count(),2)
    assert.equal(await card.getByRole('heading',{name:dictionary['classroom.referenceHabits']}).count(),1)
    assert.equal(await card.evaluate(el=>document.getElementById(el.getAttribute('aria-labelledby')).tagName),'H4')
  }
  assert.equal(await root.locator('input, textarea, select').count(),0)
  verifyNoIdentifiers(await root.innerText())
  await auditActions(page,'lesson-cards')
  await page.evaluate(()=>{window.lessonPrintCalls=0;window.print=()=>window.lessonPrintCalls++})
  const print=root.getByRole('button',{name:dictionary['classroom.referencePrint']})
  await print.focus();await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(()=>window.lessonPrintCalls),1)
  await page.emulateMedia({media:'print'})
  const layout=await page.evaluate(()=>{
    const visible=e=>!!e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().height>0
    const screen=document.querySelector('.screen-lesson-cards'), modal=screen.querySelector('.modal')
    const cards=[...screen.querySelectorAll('.lesson-reference-card')]
    return {shown:visible(screen), other:[...document.querySelectorAll('[data-screen]')].filter(e=>e!==screen&&visible(e)).map(e=>e.dataset.screen),nav:visible(screen.querySelector('nav')),text:modal.innerText,dir:getComputedStyle(modal).direction,readable:cards.every(e=>e.scrollWidth<=e.clientWidth+2&&getComputedStyle(e).breakInside==='avoid'&&getComputedStyle(e).color==='rgb(17, 17, 17)')}
  })
  assert.deepEqual(layout.other,[]);assert.equal(layout.shown,true);assert.equal(layout.nav,false)
  assert.equal(layout.dir,locale==='ar'?'rtl':'ltr');assert.equal(layout.readable,true)
  verifyNoIdentifiers(layout.text)
  const file=join(artifacts,locale+'-lesson-cards.pdf')
  await page.pdf({path:file,preferCSSPageSize:true,printBackground:false})
  const info=execFileSync('pdfinfo',[file],{encoding:'utf8'})
  assert.match(info,/Pages:\s+3\b/)
  assert.match(info,/Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)/)
  // Each sheet must contain text, not empty overflow pages. Arabic text extraction
  // ordering varies across PDF readers, so the DOM assertions cover exact structure.
  const sheets=locale==='en'?[['Mail Bay','Password Castle','Secret Oasis'],['Kindness Square','Update Workshop','New Friends Garden'],['Image Factory','Screen Time','Permission Port']]:null
  for(let i=1;i<=3;i++){
    const extracted=execFileSync('pdftotext',['-f',String(i),'-l',String(i),file,'-'],{encoding:'utf8'})
    verifyNoIdentifiers(extracted)
    assert.ok(extracted.trim().length>300,'empty or incomplete reference sheet')
    if(locale==='ar')assert.ok(/[\u0600-\u06ff]{2,}/.test(extracted),'missing Arabic sheet text')
    else {
      assert.ok(extracted.includes('Sheet '+i+' of 3'))
      for(const term of sheets[i-1])assert.ok(extracted.toLowerCase().includes(term.toLowerCase()),'missing '+term)
    }
  }
  await page.emulateMedia({media:'screen'})
  return file
}
async function reportPdf(page,locale,dictionary,reportOnly){
  // Verify the actual button decides scope, then inspect the retained dialog state
  // for headless Chromium's PDF API (the native dialog itself is not available).
  await page.evaluate(()=>{window.reportPrintScope=null;window.print=()=>{window.reportPrintScope=document.body.classList.contains('print-report-only')}})
  await action(page,'guide',reportOnly?'print':'print-guide')
  assert.equal(await page.evaluate(()=>window.reportPrintScope),reportOnly)
  assert.equal(await page.evaluate(()=>document.body.classList.contains('print-report-only')),reportOnly)
  await page.emulateMedia({media:'print'})
  const projection=await page.evaluate(()=>{
    const visible=e=>!!e&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().height>0
    const root=document.querySelector('.screen-guide'), sheet=root.querySelector('.report-sheet')
    return {title:visible(root.querySelector('.modal-title')),report:visible(sheet),guide:visible(root.querySelector('.guide-learning')),name:visible(root.querySelector('.report-identity')),privacy:visible(root.querySelector('.guide-privacy')),account:visible(root.querySelector('.rp-account')),rows:root.querySelectorAll('.report-table tbody tr').length,text:sheet.innerText, width:sheet.clientWidth,scrollWidth:sheet.scrollWidth,dir:getComputedStyle(sheet).direction}
  })
  assert.equal(projection.title,!reportOnly)
  assert.equal(projection.guide,!reportOnly)
  assert.equal(projection.report,true)
  assert.equal(projection.name,false)
  assert.equal(projection.account,false)
  assert.equal(projection.privacy,false)
  assert.equal(projection.rows,9)
  assert.equal(projection.dir,locale==='ar'?'rtl':'ltr')
  assert.ok(projection.scrollWidth<=projection.width+2)
  for(const marker of privateMarkers.filter(m=>m!=='987654'))assert.ok(!projection.text.includes(marker))
  for(const key of ['guide.metricAccuracy','guide.metricQuiz','guide.metricXp','guide.transferIntro','guide.transferFooter','guide.printPrivacy'])assert.ok(projection.text.includes(dictionary[key]),key)
  const file=join(artifacts,locale+(reportOnly?'-report':'-whole-guide')+'.pdf')
  await page.pdf({path:file,preferCSSPageSize:true,printBackground:false})
  const info=execFileSync('pdfinfo',[file],{encoding:'utf8'})
  if(reportOnly)assert.match(info,/Pages:\s+1\b/)
  assert.match(info,/Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)/)
  const extracted=execFileSync('pdftotext',[file,'-'],{encoding:'utf8'})
  for(const marker of privateMarkers.filter(m=>m!=='987654'))assert.ok(!extracted.includes(marker),'print identifier leaked')
  if(locale==='en'){assert.ok(extracted.includes('How to read these numbers'));assert.ok(extracted.includes('Try explaining, not just scoring'));assert.ok(extracted.includes('Progress report'));assert.ok(extracted.includes('92% (11/12)'))}
  else assert.ok(/[\u0600-\u06ff]{2,}/.test(extracted))
  await page.emulateMedia({media:'screen'})
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
  assert.equal(await page.evaluate(()=>document.body.classList.contains('print-report-only')),false)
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
    },{save:{...fixture,locale,theme:'neon',answered:locale==='ar'?0:12,correct:locale==='ar'?0:11},account})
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
    if(accountDist)assert.equal(await p.locator('.rp-account').innerText(),dictionary['account.connected'].replace('{name}','PRIVATE_ACCT_1'))
    const accuracy=await p.locator('.report-grid > div').filter({hasText:dictionary['guide.accuracy']}).innerText()
    if(locale==='ar')assert.ok(accuracy.includes(dictionary['guide.noAnswers']))
    else assert.match(accuracy,/92% \(11\/12\)/)
    const report=await reportPdf(p,locale,dictionary,true)
    await reportPdf(p,locale,dictionary,false)
    await action(p,'guide','classroom');await active(p,'classroom')
    assert.equal(await p.locator('[data-screen="classroom"] .modal-title').innerText(),dictionary['classroom.title'])
    assert.equal(await p.locator('.classroom-steps li').count(),4)
    assert.equal(await p.evaluate(()=>document.documentElement.dir),locale==='ar'?'rtl':'ltr')
    verifyNoIdentifiers(await p.locator('.classroom').innerText())
    for(const key of ['classroom.safetyTitle','classroom.safetyChild','classroom.safetyAdult','classroom.safetyPrivacy'])assert.ok((await p.locator('.classroom .safety-conversation').innerText()).includes(dictionary[key]),key)
    await auditActions(p,'classroom')
    await p.evaluate(()=>{window.classroomPrintCalls=0;window.print=()=>window.classroomPrintCalls++})
    await action(p,'classroom','classroom-print')
    assert.equal(await p.evaluate(()=>window.classroomPrintCalls),1)
    const file=await pdf(p,locale,'classroom','outline')
    const launcher=p.locator('[data-screen="classroom"] [data-action="lesson-cards"]')
    await launcher.focus();await p.keyboard.press('Enter');await active(p,'lesson-cards')
    const cardFile=await lessonCardsPdf(p,locale,dictionary)
    await p.keyboard.press('Escape');await active(p,'classroom')
    await p.waitForFunction(()=>document.activeElement?.dataset.action==='lesson-cards')
    await action(p,'classroom','school-offline');await active(p,'school-offline')
    const school=p.locator('.screen-school-offline')
    assert.equal(await school.getByRole('heading',{name:dictionary['classroom.schoolTitle']}).count(),1)
    assert.equal(await school.locator('.school-offline-steps li').count(),4)
    for(const key of ['classroom.schoolPermission','classroom.schoolPrepare','classroom.schoolCheck','classroom.schoolStorage','classroom.schoolStatusNote','classroom.schoolFallback'])
      assert.ok((await school.innerText()).includes(dictionary[key]),'missing '+key)
    await p.waitForFunction(()=>document.querySelector('.school-offline [data-offline-status]')?.dataset.pwaState==='ready')
    assert.equal(await school.getByRole('status').count(),1)
    assert.equal(await school.locator('input,textarea,select').count(),0)
    verifyNoIdentifiers(await school.innerText())
    await auditActions(p,'school-offline')
    await action(p,'school-offline','app');await active(p,'app')
    assert.equal(await p.locator('.screen-app [data-offline-status]').getAttribute('data-pwa-state'),'ready')
    await p.keyboard.press('Escape');await active(p,'school-offline')
    await action(p,'school-offline','lesson-cards');await active(p,'lesson-cards')
    assert.equal(await p.locator('.screen-lesson-cards article').count(),9)
    await p.keyboard.press('Escape');await active(p,'school-offline')
    await p.emulateMedia({media:'print'})
    assert.equal(await p.locator('.screen-lesson-cards').isVisible(),false)
    assert.equal(await p.locator('.screen-guide').isVisible(),false)
    await p.emulateMedia({media:'screen'})
    await p.keyboard.press('Escape');await active(p,'classroom')
    await action(p,'classroom','discussion');await active(p,'discussion')
    for(const key of ['classroom.safetyTitle','classroom.safetyChild','classroom.safetyAdult','classroom.safetyPrivacy'])assert.ok((await p.locator('.discussion .safety-conversation').innerText()).includes(dictionary[key]),key)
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
    await p.emulateMedia({media:'print'})
    assert.equal(await p.locator('.screen-guide').isVisible(),false,'hidden populated report must not print from title')
    await p.emulateMedia({media:'screen'})
    assert.equal(await getState(p),offlineBefore,'classroom or discussion changed a saved record or hold')
    assert.ok(!requests.some(x=>!x.startsWith(url)),'unexpected remote request');assert.equal(requests.filter(x=>/\/api\//.test(x)).length,0,'unexpected account calls')
    assert.deepEqual(errors,[])
    console.log(locale+': cached offline classroom; 1-page A4 '+file+'; private report A4 '+report+'; reference 3-sheet A4 '+cardFile+'; school permissions/readiness/install-panel/fallback; discussion 6 bilingual cards, safety escalation, reveal, keyboard, boundaries, re-entry, no personal inputs, no changes to progress/hold/account')
    await ctx.close()
  }
  assert.ok(rejected.every(x=>x==='/sw.js'),'offline assets requested: '+JSON.stringify(rejected))
  console.log('PDF artifacts: '+artifacts+'; rejected background worker checks: '+rejected.length)
}finally{await browser?.close();await new Promise(r=>server.close(r))}
