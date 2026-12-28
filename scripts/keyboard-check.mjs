// Production build, synthetic local guest save, real Chromium keyboard events in both locales.
// Emulated mobile + keyboard is not a physical device or screen-reader claim.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port=5120+Math.floor(Math.random()*500)
const url=`http://127.0.0.1:${port}/`
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const active=(p,screen)=>p.waitForSelector(`#ui[data-active-screen="${screen}"] [data-screen="${screen}"].is-active`)
const focused=async(p,selector)=>{try{await p.waitForFunction(s=>document.activeElement?.matches(s),selector,{timeout:8000})}catch(e){throw Error(selector+' focus failed: '+JSON.stringify(await p.evaluate(()=>({active:document.activeElement?.outerHTML.slice(0,500),screen:document.querySelector('#ui').dataset.activeScreen,heading:document.querySelector('#dialog-title')?.outerHTML,visibility:document.querySelector('#dialog-title')?getComputedStyle(document.querySelector('#dialog-title')).visibility:'missing',inert:document.querySelector('#dialog-title')?.closest('[inert]')?.outerHTML.slice(0,200),flow:window.__game.ui.flow?.kind,method:window.__game.ui.input?.method}))))}}
const focusIs=(p,s)=>p.evaluate(s=>document.activeElement?.matches(s),s)
const tabTo=async (p,s,reverse=false)=>{
  for(let i=0;i<90;i++){
    if(await focusIs(p,s))return
    await p.keyboard.press(reverse?'Shift+Tab':'Tab')
    await p.waitForTimeout(20)
  }
  throw Error('Keyboard could not reach '+s)
}
const enter=async(p,s,key='Enter')=>{await tabTo(p,s);await p.keyboard.press(key)}
const namedModal=async(p,screen)=>{
  const modal=p.locator(`[data-screen="${screen}"] [role="dialog"]`)
  assert(await modal.getAttribute('aria-modal')==='true','missing modal attribute')
  const id=await modal.getAttribute('aria-labelledby')
  const name=id ? (await modal.locator('#'+id).textContent()).trim() : ''
  assert(name.trim().length>0,'dialog accessible name empty '+JSON.stringify({screen,id,name,html:await modal.evaluate(el=>el.outerHTML.slice(0,1500))}))
  assert(await p.locator('[aria-modal="true"]').count()===1,'multiple exposed dialogs')
  await p.getByRole('dialog',{name,exact:true}).waitFor({state:'visible',timeout:10000})
}
let browser
try{
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const cases=['ar','en'].flatMap(locale=>[[locale,1280,720],[locale,390,844]]).filter(([l,w])=>(!process.env.KEYBOARD_LOCALE||l===process.env.KEYBOARD_LOCALE)&&(!process.env.KEYBOARD_WIDTH||w===Number(process.env.KEYBOARD_WIDTH)))
  for(const [locale,width,height] of cases){
    const ctx=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600})
    await ctx.addInitScript(({locale,reducedMotion})=>localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Keyboard Test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion,hints:false,fontScale:1.3,islands:{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:5,done:true}}})),{locale,reducedMotion:process.env.KEYBOARD_MOTION!=='1'})
    const p=await ctx.newPage(), errors=[]
    p.on('pageerror',e=>{errors.push(String(e));console.error('PAGE ERROR', e.stack)})
    await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    const before=await p.evaluate(()=>JSON.stringify(window.__game.save.data))
    const titlePractice='[data-screen="title"] [data-action="practice-title"]'
    await enter(p,titlePractice,'Space')
    await active(p,'dialog'); await namedModal(p,'dialog');await focused(p,'#dialog-title')
    // The focus trap includes the read-aloud button, and wraps on both boundaries.
    await p.keyboard.press('Tab'); await focused(p,'.d-speak')
    await p.keyboard.press('Shift+Tab'); await focused(p,'[data-action="practice-exit"]')
    await p.keyboard.press('Tab'); await focused(p,'.d-speak')
    for(let i=0;i<26;i++){
      await p.keyboard.press('Tab')
      assert(await p.evaluate(()=>document.activeElement?.closest('[data-screen]')?.dataset.screen)==='dialog','focus escaped modal')
    }
    await enter(p,'[data-practice-topic="kindness"]','Space')
    assert(await p.locator('[data-practice-topic="kindness"]').getAttribute('aria-pressed')==='true','Space did not select topic')
    await enter(p,'[data-practice-length="short"]')
    await enter(p,'[data-action="practice-begin"]','Space')
    await namedModal(p,'dialog');await focused(p,'#dialog-title')
    const count=Number(await p.locator('.practice-progress').getAttribute('max'))
    assert(count>0&&count<5,'kindness short round expected')
    for(let i=0;i<count;i++){
      await enter(p,'[data-challenge="fake"]','Space')
      await focused(p,'.d-feedback .btn')
      assert(await p.locator('[data-challenge]:disabled').count()===2,'keyboard answer not recorded')
      assert(await p.locator('.d-feedback').getAttribute('aria-live')==='polite','feedback not live')
      await p.keyboard.press('Enter')
      await focused(p,'#dialog-title')
    }
    await namedModal(p,'dialog')
    await enter(p,'[data-action="practice-again"]','Space')
    await focused(p,'#dialog-title')
    await p.keyboard.press('Escape');await active(p,'title');await focused(p,titlePractice)
    // Map practice uses exact launcher and both scroll offsets, not just first option.
    const titleMap='[data-screen="title"] [data-action="map"]'
    const mapPractice='[data-action="practice-challenge"]'
    await enter(p,titleMap);await active(p,'map');await namedModal(p,'map');await tabTo(p,mapPractice)
    const scroll=await p.evaluate(()=>[...document.querySelectorAll('[data-screen="map"] .modal,[data-screen="map"] .map-list')].map(el=>el.scrollTop))
    assert(scroll.some(n=>n>0),'Map fixture failed to exercise scroll')
    await p.keyboard.press('Enter');await active(p,'dialog');await focused(p,'#dialog-title')
    await p.keyboard.press('Escape');await active(p,'map');await focused(p,mapPractice)
    const after=await p.evaluate(()=>[...document.querySelectorAll('[data-screen="map"] .modal,[data-screen="map"] .map-list')].map(el=>el.scrollTop))
    assert(after.every((n,i)=>Math.abs(n-scroll[i])<3),'map scroll not restored '+JSON.stringify({scroll,after}))
    // A review button is reconstructed every map render; restore this same island action.
    const review='[data-action="map-review-moments"][data-island="0"]'
    await tabTo(p,review,true);await p.keyboard.press('Space');await active(p,'dialog');await namedModal(p,'dialog');await focused(p,'#dialog-title')
    await p.keyboard.press('Escape');await active(p,'map');await focused(p,review)
    await p.keyboard.press('Escape');await active(p,'title');await focused(p,titleMap)
    const guide='[data-screen="title"] [data-action="guide"]'
    await enter(p,guide);await active(p,'guide');await namedModal(p,'guide')
    const summary='.guide-island-reference details:first-child summary'
    await tabTo(p,summary)
    const wasOpen=await p.locator(summary).evaluate(el=>el.parentElement.open)
    await p.keyboard.press('Space')
    assert(await p.locator(summary).evaluate(el=>el.parentElement.open)!==wasOpen,'native summary Space failed')
    const instructions=p.locator('[data-screen="guide"] .control-instructions')
    const text=await instructions.innerText()
    assert(locale==='ar'?text.includes('أزرار الاتجاهات')&&text.includes('النصف الشمال'):text.includes('direction pad')&&text.includes('Drag on the left'),'bilingual direction instructions missing')
    await p.keyboard.press('Escape');await active(p,'title');await focused(p,guide)
    const settings='[data-screen="title"] [data-action="settings"]'
    await enter(p,settings);await active(p,'settings');await namedModal(p,'settings')
    const range='[data-screen="settings"] input[name="sensitivity"]'
    await tabTo(p,range)
    const value=Number(await p.locator(range).inputValue())
    await p.keyboard.press('ArrowUp')
    assert(Number(await p.locator(range).inputValue())>value,'native range arrow intercepted')
    await p.keyboard.press('ArrowDown')
    assert(Math.abs(Number(await p.locator(range).inputValue())-value)<0.001,'native range reverse arrow failed')
    await p.keyboard.press('Escape');await active(p,'title');await focused(p,settings)
    assert(await p.evaluate(()=>JSON.stringify(window.__game.save.data))===before,'keyboard practice or controls changed save unexpectedly')
    assert(!errors.length,errors.join(';'))
    assert(await p.evaluate(()=>document.querySelector('#game').tabIndex)<0,'canvas unexpectedly tabbable')
    const touchInfo=await p.locator('#touch-directions').textContent()
    assert(touchInfo.trim().length>0 && await p.locator('.touch[aria-describedby="touch-directions"]').count()===1,'missing accessible touch instructions')
    await ctx.close()
    console.log(`${locale}-${width}x${height}: real keyboard title-to-practice-to-exit, modal wrap/read-aloud/heading/name/feedback, precise map and reconstructed review launcher & scroll restore, summary Space and range arrows, both controls languages, unchanged synthetic save; no errors`)
  }
}finally{await browser?.close();server.kill('SIGTERM')}
