// Local production build, English/Arabic and emulated mobile/desktop. No real player account.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const port=6600+Math.floor(Math.random()*400), url=`http://127.0.0.1:${port}/`
const out=process.env.ISLAND_REFERENCE_SHOTS_DIR||'shots/island-reference'
mkdirSync(out,{recursive:true})
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
let browser
const active=(p,s)=>p.waitForSelector(`#ui[data-active-screen="${s}"] [data-screen="${s}"].is-active`)
const snapshot=p=>p.evaluate(()=>JSON.stringify(window.__game.save.data))
try {
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [locale,width,height] of ['ar','en'].flatMap(locale=>[[locale,1280,720],[locale,390,844]])){
    const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600})
    const page=await context.newPage(), errors=[], requests=[]
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('request',req=>{if(req.url().includes('/api/account'))requests.push(req.url())})
    await context.addInitScript(locale=>localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Nexo Test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.3,islands:{mail:{shields:[],letters:[0,2],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:-1,done:false}}})),locale)
    await page.goto(url);await page.waitForFunction(()=>window.__game?.game,null,{timeout:60000})
    await page.locator('[data-screen="title"] [data-action="guide"]').click();await active(page,'guide')
    const before=await snapshot(page), cards=page.locator('.guide-island-reference details')
    assert(await cards.count()===9,'expected nine reference cards')
    const firstCount=locale==='ar'?'٢':'2'
    const zeroCount=locale==='ar'?'٠':'0'
    for(let i=0;i<9;i++){
      const card=cards.nth(i)
      const summary=card.locator('summary')
      await summary.scrollIntoViewIfNeeded();await summary.click()
      assert(await card.getAttribute('open')!==null,'accordion did not open')
      const terms=await card.locator('dt').allTextContents(), meanings=await card.locator('dd').allTextContents(), tips=await card.locator('.guide-letter-tips li').allTextContents()
      assert(terms.length===2 && meanings.length===2 && terms.every(Boolean) && meanings.every(Boolean),'missing glossary definitions')
      assert(tips.length===4 && tips.every(Boolean),'missing actual scenario tips')
      assert((await card.locator('.guide-letter-count').innerText()).includes(i===0?firstCount:zeroCount),'wrong collection count')
      const lastTip=card.locator('.guide-letter-tips li').last()
      await lastTip.scrollIntoViewIfNeeded()
      assert(await lastTip.isVisible(),'last tip hidden')
      if(i===0)await page.screenshot({path:`${out}/${locale}-${width}-guide.png`})
      await summary.click();assert(await card.getAttribute('open')===null,'accordion did not close')
    }
    assert(await page.locator('.screen-guide .score-limits').count()===1,'learning-only note missing')
    let overflow=await page.locator('.screen-guide .modal').evaluate(e=>e.scrollWidth>e.clientWidth+2)
    assert(!overflow,'guide horizontally overflowing')
    assert(await snapshot(page)===before,'reference browsing mutated save')
    await page.locator('[data-screen="guide"] [data-action="back"]').click();await active(page,'title')
    await page.locator('[data-screen="title"] [data-action="play"]').click();await active(page,'hud')
    await page.evaluate(()=>{const {ui,game}=window.__game;game.mode='dialog';ui.openStation(game.world.stations.find(s=>s.kind==='quiz'&&s.island===0))})
    await page.waitForSelector('.dialog-card[data-kind="quiz"]')
    const count=await page.evaluate(()=>window.__game.ui.flow.qs.length)
    for(let i=0;i<count;i++){
      const opts=await page.evaluate(()=>{const f=window.__game.ui.flow;return f.qs[f.at].opts})
      await page.locator(`.opt[data-opt="${opts.findIndex(o=>o.correct===(i>0))}"]`).click()
      await page.locator('[data-action="flow-next"]').click()
    }
    assert(await page.locator('.dialog-card .score-limits').isVisible(),'quiz score note missing')
    await page.locator('.dialog-card [data-action="flow-close"]').click()
    await page.waitForSelector('.dialog-card[data-kind="island-done"]')
    const checklist=page.locator('.learn-box input[type="checkbox"]'), afterQuiz=await snapshot(page)
    assert(await checklist.count()===4 && await checklist.first().getAttribute('data-nav')!==null,'reflection checklist missing')
    assert(await checklist.first().evaluate(e=>e.labels[0].innerText.length>0),'unchecked item label missing')
    await checklist.first().scrollIntoViewIfNeeded()
    if(width>=600){await checklist.first().focus();await page.keyboard.press('Space')}else await checklist.first().check()
    await checklist.nth(2).check()
    assert(await checklist.first().isChecked() && await checklist.nth(2).isChecked(),'checkbox failed')
    await checklist.first().uncheck()
    assert(await snapshot(page)===afterQuiz,'reflection checkbox mutated save/XP')
    assert(await page.locator('.dialog-card .score-limits').isVisible(),'completion score note absent')
    assert(!await page.locator('.dialog-card').evaluate(e=>e.scrollWidth>e.clientWidth+2),'checklist horizontal overflow')
    await checklist.nth(2).scrollIntoViewIfNeeded()
    await page.screenshot({path:`${out}/${locale}-${width}-checklist.png`})
    await page.locator('.dialog-card [data-action="flow-close"]').click();await active(page,'hud')
    assert(!errors.length,errors.join('; '));assert(!requests.length,'unexpected account request')
    console.log(`${locale} ${width}x${height}: nine expandable reference cards; 18 bilingual terms; 36 authored tips; exact synthetic letter counts; quiz + completion score notice; optional keyboard/touch checklist; no extra save/XP, account API or horizontal overflow`)
    await context.close()
  }
} finally {await browser?.close();server.kill('SIGTERM')}
