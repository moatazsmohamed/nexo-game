// Local production build; two languages x desktop/mobile; entirely synthetic local saves.
// All practice entry, answers, retries and exits use the actual visible game UI.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { runInNewContext } from 'node:vm'
const port = 4921 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SAFETY_LAB_SHOTS_DIR || 'shots/safety-lab'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
const assert = (ok, message) => { if (!ok) throw Error(message) }
let browser
const cases = process.env.SAFETY_LAB_TIMED_ONLY === '1' ? [] : ['ar','en'].flatMap(locale => [[locale,1280,720],[locale,390,844]])
const source = async locale => {
  // The challenge block contains only checked-in object literals; read the independent fixture
  // without relying on TS's discontinued transpileModule interface in native TypeScript 7.
  const source = readFileSync(`src/game/content.${locale}.ts`, 'utf8')
  const block = source.match(/export const CHALLENGE: ChallengeMessage\[\] = (\[[\s\S]*?\n\])/)
  assert(block,'challenge fixtures missing')
  return runInNewContext(block[1], Object.create(null), {timeout:1000,codeGeneration:{strings:false,wasm:false}})
}
const snapshot = page => page.evaluate(() => {
  const d = window.__game.save.data
  return JSON.stringify({ xp:d.xp,badges:d.badges,challengeBest:d.challengeBest,islands:d.islands,answered:d.answered,correct:d.correct,activities:d.activities })
})
async function setup(locale,width,height,unlocked) {
  const context = await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600})
  const page = await context.newPage()
  const errors = []
  page.on('pageerror',err=>errors.push(String(err)))
  await context.addInitScript(({locale,unlocked})=> {
    localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Nexo Test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.3,
      islands:unlocked?{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:5,done:true}}:{}}))
  },{locale,unlocked})
  await page.goto(url)
  await page.waitForFunction(()=>window.__game?.game,null,{timeout:60000})
  return {context,page,errors}
}
const active = (page,screen) => page.waitForSelector(`#ui[data-active-screen="${screen}"] [data-screen="${screen}"].is-active`)
const click = (page,selector) => page.locator(selector).click()
async function choose(page,cards,wrong=false) {
  const text = await page.locator('.challenge-msg .d-question').innerText()
  const item = cards.find(c=>c.text===text)
  assert(item, 'unexpected message')
  const picked = wrong ? !item.fake : item.fake
  await click(page,`[data-challenge="${picked?'fake':'real'}"]`)
  const feedback = page.locator(`.d-feedback .fb-${wrong?'wrong':'right'} p`).first()
  await feedback.waitFor()
  assert(await feedback.innerText()===item.lesson,'scenario feedback did not match visible message')
  assert(await page.locator('[data-challenge]:disabled').count()===2,'answered options must be disabled')
  const card = page.locator('.dialog-card')
  assert(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'dialog overflowed horizontally')
  return item
}
try {
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{} await new Promise(r=>setTimeout(r,200))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [locale,width,height] of cases){
    const name=`${locale}-${width}x${height}`
    const cards=await source(locale)
    const {context,page,errors}=await setup(locale,width,height,false)
    // Real title entry opens map before any island is completed.
    await click(page,'[data-screen="title"] [data-action="map"]')
    await active(page,'map')
    const before=await snapshot(page)
    await click(page,'[data-action="practice-challenge"]')
    await active(page,'dialog')
    assert(!await page.locator('.challenge-timer').count(),'practice renders timer')
    assert(!await page.locator('.screen-hud.is-active').count(),'title-map practice should not display an uninitialized gameplay HUD')
    await page.waitForTimeout(5700) // deliberately exceed the original timed mode's 5 seconds
    assert(await page.locator('[data-challenge]:enabled').count()===2,'practice incorrectly timed out')
    await page.screenshot({path:`${out}/${name}-practice.png`})
    const seen=new Set()
    const missed=[]
    assert(await page.locator('.practice-progress').getAttribute('max')==='12','practice meter total wrong')
    await page.waitForFunction(()=>document.activeElement.id==='dialog-title')
    for(let i=0;i<cards.length;i++){
      const item=await choose(page,cards,i<2)
      if(i<2) missed.push(item)
      assert(await page.locator('.practice-progress').evaluate(el=>el.value)===i+1,'practice progress did not track answered cards')
      assert(await page.locator('.practice-classification').count()===1,'correct classification absent')
      seen.add(item.text)
      if(i===0){
        await page.locator('.d-feedback .fb').scrollIntoViewIfNeeded()
        await page.screenshot({path:`${out}/${name}-feedback.png`})
      }
      await click(page,'[data-action="flow-next"]')
    }
    assert(seen.size===12,'practice did not traverse all scenarios')
    await page.locator('[data-action="practice-again"]').waitFor()
    assert(await snapshot(page)===before,'practice changed score or progression')
    assert(await page.evaluate(()=>window.__game.ui.flow.correct)===10,'practice score wrong')
    assert(await page.locator('.practice-review-item').count()===2,'missed review should show two distinct cards')
    for(const item of missed){
      const review=page.locator('.practice-review-item').filter({hasText:item.text})
      assert(await review.count()===1 && (await review.innerText()).includes(item.lesson),'recap lacks scenario lesson')
    }
    await page.screenshot({path:`${out}/${name}-result.png`})
    await click(page,'[data-action="practice-missed"]')
    assert(await page.locator('.practice-progress').getAttribute('max')==='2','targeted retry should have two cards')
    const targeted=new Set()
    for(let i=0;i<2;i++){
      const item=await choose(page,cards)
      targeted.add(item.text)
      await click(page,'[data-action="flow-next"]')
    }
    assert(missed.every(item=>targeted.has(item.text)),'targeted retry changed selected cards')
    assert(await page.locator('.practice-review-item').count()===0,'perfect retry leaked old review')
    assert(await page.locator('[data-action="practice-missed"]').count()===0,'perfect round has retry missed')
    assert(await page.evaluate(()=>window.__game.ui.flow.correct)===2,'targeted perfect score wrong')
    const resultTitle=await page.locator('#dialog-title').innerText()
    assert(locale==='ar' ? resultTitle.includes('٢') : resultTitle.includes('2'),'perfect result lacked numeric total')
    await click(page,'[data-action="practice-again"]')
    assert(await page.locator('.practice-progress').getAttribute('max')==='12','practice all failed to reset')
    assert(await page.evaluate(()=>window.__game.ui.flow.at)===0,'practice retry did not reset')
    await click(page,'[data-action="practice-exit"]')
    await active(page,'map')
    assert(await snapshot(page)===before,'early exit changed progress')
    await click(page,'[data-screen="map"] [data-action="back"]')
    await active(page,'title')
    // Entry directly from title, keyboard shortcut when available, exit to original screen.
    await click(page,'[data-screen="title"] [data-action="practice-title"]')
    await active(page,'dialog')
    if(width>=600){
      await page.locator('.challenge-msg .d-question').waitFor({state:'visible'})
      const itemText=await page.locator('.challenge-msg .d-question').textContent()
      const item=cards.find(card=>card.text===itemText)
      assert(item,'direct entry message unavailable: '+JSON.stringify(itemText))
      await page.keyboard.press(item.fake?'Digit1':'Digit2')
      await page.locator('.d-feedback .fb-right').waitFor()
      assert(await page.locator('.practice-progress').evaluate(el=>el.value)===1,'keyboard answer not recorded')
      await page.keyboard.press('Escape')
    }else await click(page,'[data-action="practice-exit"]')
    await active(page,'title')
    assert(await snapshot(page)===before,'direct practice changed progression')
    assert(!errors.length,errors.join(';'))
    await context.close()
    console.log(`${name}: all 12 messages and lessons; no timeout, 10/12 result, practice review, targeted 2/2 retry, progress and classification, title shortcut/return, no saves/XP, no overflow or page errors`)
  }
  // Separate synthetic completed-island fixture verifies original timed scoring and timeout.
  const cards=await source('en')
  const {context,page,errors}=await setup('en',1280,720,true)
  await click(page,'[data-screen="title"] [data-action="play"]')
  await active(page,'hud')
  await page.keyboard.press('Escape')
  await active(page,'pause')
  await click(page,'[data-screen="pause"] [data-action="map"]')
  await active(page,'map')
  await click(page,'[data-action="practice-challenge"]')
  await active(page,'dialog')
  assert(await page.locator('.screen-hud.is-active').count()===1,'gameplay-map practice should retain the initialized backdrop')
  await click(page,'[data-action="practice-exit"]')
  await active(page,'map')
  await click(page,'[data-action="challenge"]')
  await active(page,'dialog')
  await page.locator('.challenge-msg .d-question').waitFor({state:'visible'})
  const text=await page.locator('.challenge-msg .d-question').textContent()
  const item=cards.find(c=>c.text===text)
  assert(item,'unexpected timed message: '+JSON.stringify(text))
  await page.locator('.d-feedback .fb-wrong p').waitFor({timeout:15000})
  assert(await page.locator('.d-feedback .fb-wrong p').innerText()===item.lesson,'timed timeout lacks scenario lesson')
  await click(page,'[data-action="flow-next"]')
  for(let i=1;i<cards.length;i++){await choose(page,cards);await click(page,'[data-action="flow-next"]')}
  await page.locator('[data-action="challenge-again"]').waitFor()
  const timed=JSON.parse(await snapshot(page))
  assert(timed.challengeBest===11 && timed.xp===110 && timed.badges.includes('challenge-ace'),'timed reward changed')
  assert(!errors.length,errors.join(';'))
  await context.close()
  console.log('Timed challenge: real 5-second timeout, specific lesson, 11 correct, 110 XP and achievement preserved')
} finally { await browser?.close();server.kill('SIGTERM') }
