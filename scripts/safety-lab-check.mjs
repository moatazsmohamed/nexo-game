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
const cases = process.env.SAFETY_LAB_TIMED_ONLY === '1' ? [] : ['ar','en'].flatMap(locale => [[locale,1280,720],[locale,390,844]]).filter(([locale,width])=>(!process.env.SAFETY_LAB_LOCALE || process.env.SAFETY_LAB_LOCALE===locale) && (!process.env.SAFETY_LAB_WIDTH || Number(process.env.SAFETY_LAB_WIDTH)===width))
const source = async locale => {
  // The challenge block contains only checked-in object literals; read the independent fixture
  // without relying on TS's discontinued transpileModule interface in native TypeScript 7.
  const source = readFileSync(`src/game/content.${locale}.ts`, 'utf8')
  const block = source.match(/export const CHALLENGE: ChallengeMessage\[\] = (\[[\s\S]*?\n\])/)
  assert(block,'challenge fixtures missing')
  return runInNewContext(block[1], Object.create(null), {timeout:1000,codeGeneration:{strings:false,wasm:false}})
}
const practiceSource = async locale => {
  const base = await source(locale)
  const file = readFileSync('src/game/practice-catalog.ts', 'utf8')
  const metadata = file.match(/const TIMED_CARD_METADATA:[^=]+ = (\[[\s\S]*?\n\])/)
  const extras = file.match(new RegExp('export const EXTRA_PRACTICE_' + locale.toUpperCase() + ': PracticeCard\\[\\] = (\\[[\\s\\S]*?\\n\\])'))
  assert(metadata && extras, 'practice catalog fixtures missing')
  const parse = raw => runInNewContext(raw, Object.create(null), {timeout:1000, codeGeneration:{strings:false,wasm:false}})
  const attrs = parse(metadata[1])
  const actions = file.match(/export const PRACTICE_ACTIONS:[^=]+ = (\{[\s\S]*?\n\})/)
  assert(actions,'practice actions missing')
  const actionMap = parse('('+actions[1]+')')
  return [...base.map((card,index)=>({...card,...attrs[index]})), ...parse(extras[1])].map(card=>({...card,action:actionMap[card.id][locale]}))
}
const snapshot = page => page.evaluate(() => {
  const d = window.__game.save.data
  return JSON.stringify({ xp:d.xp,badges:d.badges,challengeBest:d.challengeBest,islands:d.islands,answered:d.answered,correct:d.correct,activities:d.activities })
})
async function setup(locale,width,height,unlocked) {
  const context = await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,...(unlocked&&process.env.SAFETY_LAB_DELAY_PORTRAIT==='1'?{serviceWorkers:'block'}:{})})
  const page = await context.newPage()
  const errors = []
  const accountRequests = []
  page.on('pageerror',err=>errors.push(String(err)))
  page.on('request', request=>{if(request.url().includes('/api/accounts')) accountRequests.push(request.url())})
  await context.addInitScript(({locale,unlocked})=> {
    localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Nexo Test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.3,
      islands:unlocked?{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:5,done:true}}:{}}))
  },{locale,unlocked})
  await page.goto(url)
  await page.waitForFunction(()=>window.__game?.game,null,{timeout:60000})
  return {context,page,errors,accountRequests}
}
const active = (page,screen) => page.waitForSelector(`#ui[data-active-screen="${screen}"] [data-screen="${screen}"].is-active`)
const click = (page,selector) => page.locator(selector).click()
// Decorative guardian initials are aria-hidden and later replaced by lazy portrait images.
// Compare the actual island name, not a transient concatenation of its decorative initials.
const mapName = (page, index) => page.locator('[data-map-island="'+index+'"] .map-info b').evaluate(el=>{
  const copy=el.cloneNode(true)
  for(const decoration of copy.querySelectorAll('[aria-hidden="true"]'))decoration.remove()
  return copy.textContent.trim()
})
async function choose(page,cards,wrong=false) {
  const text = await page.locator('.challenge-msg .d-question').innerText()
  const item = cards.find(c=>c.text===text)
  assert(item, 'unexpected message')
  const picked = wrong ? !item.fake : item.fake
  await click(page,`[data-challenge="${picked?'fake':'real'}"]`)
  const feedback = page.locator(`.d-feedback .fb-${wrong?'wrong':'right'} p`).first()
  await feedback.waitFor()
  assert(await feedback.innerText()===item.lesson,'scenario feedback did not match visible message')
  if(item.action){
    assert(await page.locator('.practice-explanation').innerText()===item.lesson,'why explanation missing')
    assert((await page.locator('.practice-next-action').innerText()).includes(item.action),'safe action missing')
    assert((await page.locator('.practice-assessment').innerText()).includes(item.fake ? (item.action.match(/[\u0600-\u06ff]/)?'مش دليل إن الرسالة مزيفة':'not proof of fraud') : (item.action.match(/[\u0600-\u06ff]/)?'مش دليل على الأمان':'not proof of safety')),'uncertainty missing')
  }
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
    const cards=await practiceSource(locale)
    const {context,page,errors,accountRequests}=await setup(locale,width,height,false)
    // Real title entry opens map before any island is completed.
    await click(page,'[data-screen="title"] [data-action="map"]')
    await active(page,'map')
    const before=await snapshot(page)
    assert(await page.locator('[data-map-island]').count()===9,'map missing islands')
    assert(await page.locator('.map-recommendation').innerText() !== '', 'next recommendation missing')
    assert((await page.locator('.map-recommendation').innerText()).includes(await mapName(page,0)),'first recommendation mismatch')
    assert(await page.locator('[data-map-prerequisite="0"]').count()===8,'locked prerequisites not aligned')
    assert(await page.locator('[data-map-island="0"] [data-star-requirement]').count()===3,'star requirements missing')
    await page.screenshot({path:`${out}/${name}-map.png`})
    await click(page,'[data-action="practice-challenge"]')
    await active(page,'dialog')
    await page.locator('[data-action="practice-begin"]').waitFor()
    assert(await page.locator('[data-practice-topic]').count()===6,'topic selector missing')
    const caution=locale==='ar'?'مش دليل':'cannot prove'
    const harmCaution=locale==='ar'?'ممكن تكون مؤذية':'can be harmful'
    assert((await page.locator('.practice-caution').innerText()).includes(caution),'explicit text-alone caution missing')
    assert((await page.locator('.practice-caution').innerText()).includes(harmCaution),'real-message harm caution missing')
    for(const topic of ['all','phishing','account','privacy','source','kindness']){
      const count=topic==='all'?cards.length:cards.filter(card=>card.category===topic).length
      const display=locale==='ar'?count.toLocaleString('ar-EG'):String(count)
      assert((await page.locator(`[data-practice-topic="${topic}"]`).getAttribute('aria-label')).includes(display),'topic count accessible label mismatch')
    }
    await page.screenshot({path:`${out}/${name}-config.png`})
    await click(page,'[data-action="practice-begin"]')
    assert(!await page.locator('.challenge-timer').count(),'practice renders timer')
    assert(!await page.locator('.screen-hud.is-active').count(),'title-map practice should not display an uninitialized gameplay HUD')
    await page.waitForTimeout(5700) // deliberately exceed the original timed mode's 5 seconds
    assert(await page.locator('[data-challenge]:enabled').count()===2,'practice incorrectly timed out')
    await page.screenshot({path:`${out}/${name}-practice.png`})
    const seen=new Set()
    const missed=[]
    assert(await page.locator('.practice-progress').getAttribute('max')===String(cards.length),'practice meter total wrong')
    await page.waitForFunction(()=>document.activeElement.id==='dialog-title')
    for(let i=0;i<cards.length;i++){
      const item=await choose(page,cards,i<2)
      if(i<2) missed.push(item)
      if(item.islandId) assert((await page.locator('[data-practice-island]').getAttribute('data-practice-island'))===item.islandId,'practice lesson island mapping missing')
      assert(await page.locator('.practice-progress').evaluate(el=>el.value)===i+1,'practice progress did not track answered cards')
      assert(await page.locator('.practice-classification').count()===1,'correct classification absent')
      assert((await page.locator('.practice-caution').innerText()).includes(caution),'caution missing on fictional message')
      seen.add(item.text)
      if(i===0){
        await page.locator('.d-feedback .fb').scrollIntoViewIfNeeded()
        await page.screenshot({path:`${out}/${name}-feedback.png`})
      }
      await click(page,'[data-action="flow-next"]')
    }
    assert(seen.size===30,'practice did not traverse all scenarios')
    await page.locator('[data-action="practice-again"]').waitFor()
    assert(await snapshot(page)===before,'practice changed score or progression')
    assert(await page.evaluate(()=>window.__game.ui.flow.correct)===28,'practice score wrong')
    assert(await page.locator('.practice-review-item').count()===2,'missed review should show two distinct cards')
    for(const item of missed){
      const review=page.locator('.practice-review-item').filter({hasText:item.text})
      assert(await review.count()===1 && (await review.innerText()).includes(item.lesson) && (await review.innerText()).includes(item.action),'recap lacks scenario lesson or action')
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
    assert(await page.locator('.practice-progress').getAttribute('max')===String(cards.length),'practice selection failed to reset')
    assert(await page.evaluate(()=>window.__game.ui.flow.at)===0,'practice retry did not reset')
    await click(page,'[data-action="practice-exit"]')
    await active(page,'map')
    assert(await snapshot(page)===before,'early exit changed progress')
    await click(page,'[data-screen="map"] [data-action="back"]')
    await active(page,'title')
    // Entry directly from title, keyboard shortcut when available, exit to original screen.
    await click(page,'[data-screen="title"] [data-action="practice-title"]')
    await active(page,'dialog')
    await page.locator('[data-action="practice-begin"]').waitFor()
    await click(page,'[data-practice-topic="kindness"]')
    await click(page,'[data-practice-length="short"]')
    const kindnessCount=cards.filter(card=>card.category==='kindness').length
    assert(await page.locator('[data-practice-topic="kindness"]').getAttribute('aria-pressed')==='true','kindness filter not selected')
    assert(kindnessCount<5,'kindness corpus should test short-round fewer-than-five boundary')
    await click(page,'[data-action="practice-begin"]')
    assert(await page.locator('.practice-progress').getAttribute('max')===String(kindnessCount),'short round exceeded small category')
    for(let i=0;i<kindnessCount;i++){
      const item=await choose(page,cards)
      assert(item.category==='kindness','kindness filter leaked other category')
      await click(page,'[data-action="flow-next"]')
    }
    await click(page,'[data-action="practice-exit"]')
    await active(page,'title')
    await click(page,'[data-screen="title"] [data-action="practice-title"]')
    await active(page,'dialog')
    await click(page,'[data-practice-topic="source"]')
    await click(page,'[data-practice-length="short"]')
    await page.screenshot({path:`${out}/${name}-short-config.png`})
    await click(page,'[data-action="practice-begin"]')
    assert(await page.locator('.practice-progress').getAttribute('max')==='5','short round did not cap to five')
    const shortSeen=new Set()
    if(width>=600){
      await page.locator('.challenge-msg .d-question').waitFor({state:'visible'})
      const itemText=await page.locator('.challenge-msg .d-question').textContent()
      const item=cards.find(card=>card.text===itemText)
      assert(item && item.category==='source','direct short entry message incorrect: '+JSON.stringify(itemText))
      shortSeen.add(item.id)
      await page.keyboard.press(item.fake?'Digit1':'Digit2')
      await page.locator('.d-feedback .fb-right').waitFor()
      assert(await page.locator('.practice-progress').evaluate(el=>el.value)===1,'keyboard answer not recorded')
      await click(page,'[data-action="flow-next"]')
    }else {
      const first=await choose(page,cards)
      assert(first.category==='source','short mode leaked category')
      shortSeen.add(first.id)
      await click(page,'[data-action="flow-next"]')
    }
    for(let i=1;i<5;i++){
      const item=await choose(page,cards)
      assert(item.category==='source','short mode leaked category')
      shortSeen.add(item.id)
      await click(page,'[data-action="flow-next"]')
    }
    assert(await page.evaluate(()=>window.__game.ui.flow.correct)===5,'short round score wrong')
    assert(shortSeen.size===5,'short round repeated a practice card')
    await click(page,'[data-action="practice-again"]')
    assert(await page.locator('.practice-progress').getAttribute('max')==='5','replay lost selected round')
    if(width>=600) await page.keyboard.press('Escape')
    else await click(page,'[data-action="practice-exit"]')
    await active(page,'title')
    assert(await snapshot(page)===before,'direct practice changed progression')
    assert(await page.evaluate(()=>localStorage.getItem('nexo.account'))===null && accountRequests.length===0,'guest practice used account storage or API')
    assert(!errors.length,errors.join(';'))
    await context.close()
    console.log(`${name}: all 30 messages including 12 new permission/privacy/AI/purchase/kindness/recovery cases, island mappings; no timeout, 28/30 result, practice review, targeted 2/2 retry, kindness and source topic rounds (up to 5), progress and classification, title shortcut/return, no saves/XP or guest account calls, no overflow or page errors; explicit why, action, uncertainty, recommendation, prerequisites and star details`)
  }
  // Separate synthetic completed-island fixture verifies original timed scoring and timeout.
  if(process.env.SAFETY_LAB_SKIP_TIMED !== '1') {
  const cards=await source('en')
  const {context,page,errors}=await setup('en',1280,720,true)
  // Regression reproducer for the original assertion's optional asynchronous portrait race.
  // Hold only the local portrait chunk until the recommendation is checked, then release.
  let releasePortrait
  if(process.env.SAFETY_LAB_DELAY_PORTRAIT==='1'){
    const gate=new Promise(resolve=>{releasePortrait=resolve})
    await page.route('**/assets/guardian-portraits-*.js',async route=>{await gate;await route.continue()})
  }
  await click(page,'[data-screen="title"] [data-action="play"]')
  await active(page,'hud')
  await page.keyboard.press('Escape')
  await active(page,'pause')
  await click(page,'[data-screen="pause"] [data-action="map"]')
  await active(page,'map')
  try {
    const expected=await mapName(page,1)
    const recommendation=await page.locator('.map-recommendation').innerText()
    assert(expected.length>0&&recommendation.includes(expected),'completed first island did not advance recommendation')
    if(releasePortrait){
      const visibleName=await page.locator('[data-map-island="1"] .map-info b').innerText()
      const fallback=await page.locator('[data-map-island="1"] .guardian-face').innerText()
      assert(fallback.length===1&&visibleName.includes(fallback)&&visibleName!==expected,'local portrait fallback not deliberately present')
      assert(!recommendation.includes(visibleName),'old assertion unexpectedly accepts decorative initials')
      console.log('Map recommendation: verified correct island with decorative initials deliberately delayed; old raw-text assertion would fail')
    }
  } finally { releasePortrait?.() }
  assert(await page.locator('[data-map-prerequisite="1"]').count()===7,'later prerequisites not advanced')
  const completedStar = page.locator('[data-map-island="0"] [data-star-requirement="1"]')
  const perfectStar = page.locator('[data-map-island="0"] [data-star-requirement="2"]')
  await completedStar.scrollIntoViewIfNeeded()
  await completedStar.waitFor({state:'visible'})
  assert((await completedStar.textContent()).includes('Earned'),'completed legacy star missing')
  assert((await perfectStar.textContent()).includes('Earned'),'perfect quiz star missing')
  await page.screenshot({path:`${out}/en-completed-map.png`})
  await click(page,'[data-action="practice-challenge"]')
  await active(page,'dialog')
  await click(page,'[data-action="practice-begin"]')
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
  }
} finally { await browser?.close();server.kill('SIGTERM') }
