// Synthetic guest only; actual title, map, guide and completed-review controls.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const port = 5600 + Math.floor(Math.random()*500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.MAP_REVIEW_SHOTS_DIR || 'shots/map-review'
mkdirSync(out,{recursive:true})
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
let browser
const active=(page,screen)=>page.waitForSelector(`#ui[data-active-screen="${screen}"] [data-screen="${screen}"].is-active`)
const click=(page,selector)=>page.locator(selector).click()
const snapshot=page=>page.evaluate(()=>JSON.stringify(window.__game.save.data))
try{
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [locale,width,height] of ['ar','en'].flatMap(l=>[[l,1280,720],[l,390,844]])){
    const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600})
    const page=await context.newPage(), errors=[]
    page.on('pageerror',e=>errors.push(String(e)))
    await context.addInitScript(locale=>localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Nexo Test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.3,islands:{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:3,done:true}}})),locale)
    await page.goto(url)
    await page.waitForFunction(()=>window.__game?.game,null,{timeout:60000})
    await click(page,'[data-screen="title"] [data-action="map"]');await active(page,'map')
    const before=await snapshot(page)
    assert(await page.locator('.map-help').isVisible(),'first map help unavailable')
    await page.screenshot({path:`${out}/${locale}-${width}-help.png`})
    await click(page,'[data-action="map-help-dismiss"]')
    assert(!await page.locator('.map-help').isVisible(),'help not dismissible')
    await click(page,'[data-action="map-help-show"]')
    assert(await page.locator('.map-help').isVisible(),'help not restorable')
    await click(page,'[data-action="map-help-dismiss"]')
    assert(await page.locator('[data-action="map-review-moments"]').count()===1,'completed moment access mismatch')
    assert(await page.locator('[data-action="map-review-quiz"]').count()===1,'completed quiz access mismatch')
    await page.locator('[data-action="map-review-moments"]').scrollIntoViewIfNeeded()
    await page.screenshot({path:`${out}/${locale}-${width}-map.png`})
    await click(page,'[data-action="map-review-moments"]');await active(page,'dialog')
    const seen=new Set()
    const solveDecision=async i=>{
      const f=await page.evaluate(()=>{const x=window.__game.ui.flow;return {at:x.at,index:x.order[x.at],options:window.__game.ui.currentOptions()}})
      seen.add(f.index)
      if(i===0){
        await click(page,`.opt[data-opt="${f.options.findIndex(o=>!o.correct)}"]`)
        await click(page,'[data-action="flow-retry"]')
      }
      await click(page,`.opt[data-opt="${f.options.findIndex(o=>o.correct)}"]`)
      await click(page,'[data-action="flow-next"]')
    }
    for(let i=0;i<4;i++)await solveDecision(i)
    await active(page,'map')
    assert(seen.size===4 && await snapshot(page)===before,'moment replay mutated progression')
    assert(!await page.locator('.map-help').isVisible(),'map help dismissal lost')
    await click(page,'[data-action="map-review-quiz"]');await active(page,'dialog')
    assert(await page.locator('.quiz-timer').count()===0,'quiz review has speed timer')
    const solveQuiz=async wrong=>{
      const n=await page.evaluate(()=>window.__game.ui.flow.qs.length)
      for(let i=0;i<n;i++){
        const opts=await page.evaluate(()=>{const f=window.__game.ui.flow;return f.qs[f.at].opts})
        await click(page,`.opt[data-opt="${opts.findIndex(o=>o.correct===(i>=wrong))}"]`)
        await click(page,'[data-action="flow-next"]')
      }
    }
    await solveQuiz(1)
    assert(await page.locator('.quiz-review-item').count()===1,'missed review not shown')
    assert(await page.locator('[data-action="bonus"]').count()===0,'review exposed a reward')
    await page.screenshot({path:`${out}/${locale}-${width}-review.png`})
    await click(page,'[data-action="map-review-retry"]')
    await solveQuiz(0)
    assert(await page.locator('.quiz-review-item').count()===0,'perfect retry leaked review')
    assert(await page.locator('[data-action="bonus"]').count()===0,'perfect review exposed a reward')
    assert(await snapshot(page)===before,'quiz review mutated save/best/XP')
    if(width>=600)await page.keyboard.press('Escape');else await click(page,'[data-action="flow-close"]')
    await active(page,'map');await click(page,'[data-screen="map"] [data-action="back"]');await active(page,'title')
    await click(page,'[data-screen="title"] [data-action="guide"]');await active(page,'guide')
    assert(await page.locator('.guide-island-state').count()===9,'journey missing nine island states')
    assert((await page.locator('.guide-journey-totals').textContent()).includes(locale==='ar'?'١':'1'),'journey totals missing')
    assert(await snapshot(page)===before,'journey guide mutated save')
    assert(!errors.length,errors.join(';'))
    await page.screenshot({path:`${out}/${locale}-${width}-guide.png`})
    await context.close();console.log(`${locale} ${width}: dismiss/reopen help, four completed decision retries, quiz review wrong+perfect replay, no XP/best/save mutation, 9 guide rows, map/title return`)
  }
}finally{await browser?.close();server.kill('SIGTERM')}
