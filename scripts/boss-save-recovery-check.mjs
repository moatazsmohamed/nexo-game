// Local built browser smoke. Synthetic guest progress unlocks the boss; station/letter placement
// is a test convenience, actual Game.step/Boss.touch and keyboard/touch interactions drive phases.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const port=7400+Math.floor(Math.random()*300),url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(v,m)=>{if(!v)throw Error(m)}
let browser
async function open(raw,mobile) {
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1024,height:740},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  await context.addInitScript(raw=>{
    if(!sessionStorage.getItem('fixture-initialized')){
      localStorage.setItem('nexo.save',raw)
      sessionStorage.setItem('fixture-initialized','yes')
    }
  },raw)
  const page=await context.newPage(), errors=[], accountCalls=[]
  page.setDefaultTimeout(60_000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('request',r=>{if(r.url().includes('/api/'))accountCalls.push(r.url())})
  await page.goto(url)
  await page.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
  await page.waitForSelector('#ui[data-active-screen="title"] [data-screen="title"].is-active')
  return {context,page,errors,accountCalls}
}
async function boss(locale,mobile) {
  const initial=JSON.parse(readFileSync('tests/fixtures/saves/v2-eight-islands.json','utf8'))
  const {context,page:p,errors,accountCalls}=await open(JSON.stringify({...initial,locale,theme:'story',quality:'low',hints:false,muted:true,narration:false,autoQuality:false,reducedMotion:true}),mobile)
  assert(await p.evaluate(()=>window.__game.save.data.legacyBossUnlocked),'historical access lost')
  assert(await p.evaluate(()=>document.documentElement.lang)===locale,'locale mismatch')
  const play=p.locator('[data-screen="title"] [data-action="play"]')
  if(mobile)await play.tap();else await play.press('Enter')
  await p.waitForSelector('#ui[data-active-screen="hud"] [data-screen="hud"].is-active')
  await p.evaluate(()=>{
    const {game}=window.__game,st=game.world.stations.find(s=>s.kind==='boss')
    game.player.teleport(st.pos.clone().setY(st.pos.y+.5))
    for(let i=0;i<30;i++)game.step(1/60)
  })
  if(mobile)await p.locator('[data-touch="interact"]').tap({force:true});else await p.keyboard.press('KeyE')
  await p.waitForSelector('.dialog-card[data-kind="boss-intro"]',{timeout:60000})
  console.log(locale+' boss intro visible')
  await p.locator('[data-action="boss-go"]').click()
  await p.waitForSelector('.hud-boss.is-active')
  const count=await p.evaluate(()=>window.__game.game.boss.fakesLeft)
  assert(count===6,'fake gate not six')
  // Synthetic transport to real letter. No direct advancement of flags.
  async function touch(fake) {
    return await p.evaluate(fake=>{
      const {game}=window.__game,l=game.boss.letters.find(l=>l.fake===fake&&!l.popped)
      const text=l.text
      game.player.teleport(l.mesh.position.clone().setY(l.mesh.position.y+.6))
      game.step(1/60)
      return {text,left:game.boss.fakesLeft,phase:game.bossPhase}
    },fake)
  }
  let result=await touch(false)
  assert(result.left===6&&result.phase,'real letter advanced gate')
  let feedback=await p.locator('.boss-feedback').innerText()
  assert(feedback.includes(result.text)&&feedback.length>result.text.length+25,'missing real-letter guidance')
  result=await touch(true)
  assert(result.left===5&&result.phase,'first fake did not count')
  feedback=await p.locator('.boss-feedback').innerText()
  assert(feedback.includes(result.text)&&feedback.length>result.text.length+25,'missing fake-letter guidance')
  for(let i=0;i<5;i++)await touch(true)
  console.log(locale+' boss letter phase complete')
  await p.waitForSelector('.dialog-card[data-kind="boss-quiz"]')
  assert(await p.evaluate(()=>window.__game.game.boss.fakesLeft)===0,'shield gate early')
  for(let phase=0;phase<3;phase++){
    const right=await p.evaluate(()=>window.__game.ui.currentOptions().findIndex(o=>o.correct))
    const wrong=right===0?1:0
    await p.locator('.opt[data-opt="'+wrong+'"]').click()
    await p.waitForSelector('.fb-wrong .boss-answer-guidance')
    assert(await p.locator('.boss-shield .is-broken').count()===phase,'wrong answer broke shield')
    assert(await p.locator('[data-action="flow-next"]').count()===0,'wrong answer can progress')
    assert(await p.evaluate(()=>window.__game.save.data.bossDone)===false,'early victory')
    await p.locator('[data-action="flow-retry"]').click()
    assert(await p.locator('.opt:disabled').count()===0,'retry did not enable options')
    await p.locator('.opt[data-opt="'+right+'"]').click()
    await p.waitForSelector('.fb-right .boss-answer-guidance')
    assert(await p.locator('.boss-shield .is-broken').count()===phase+1,'correct shield feedback missing')
    await p.locator('[data-action="flow-next"]').click()
  }
  await p.waitForSelector('.dialog-card[data-kind="victory"]')
  assert(await p.evaluate(()=>window.__game.save.data.bossDone&&window.__game.save.data.badges.includes('boss')),'reward missing')
  assert(!errors.length&&!accountCalls.length,JSON.stringify({errors,accountCalls}))
  console.log(locale+' '+(mobile?'touch':'keyboard')+' boss: six fake gate, real/fake safe guidance, three wrong/retry/correct shields, earned victory')
  await context.close()
}
async function recovery(raw,reason,mobile) {
  const {context,page:p,errors,accountCalls}=await open(raw,mobile)
  assert(await p.locator('.save-recovery').isVisible(),'recovery notice missing')
  assert(await p.evaluate(()=>window.__game.save.recovery)===reason,'recovery reason mismatch')
  await p.evaluate(()=>window.__game.save.update({muted:true}))
  assert(await p.evaluate(()=>localStorage.getItem('nexo.save'))===raw,'raw original overwritten')
  await p.reload()
  await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
  assert(await p.locator('.save-recovery').isVisible(),'notice missing after reload')
  if(mobile)await p.locator('[data-action="save-recovery-accept"]').tap();else await p.locator('[data-action="save-recovery-accept"]').press('Enter')
  assert(!await p.locator('.save-recovery').isVisible(),'notice did not clear')
  assert(await p.evaluate(()=>JSON.parse(localStorage.getItem('nexo.save')).version)===2,'fresh record not written')
  await p.reload()
  await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
  assert(!await p.locator('.save-recovery').isVisible(),'fresh record not restored')
  assert(await p.evaluate(()=>window.__game.save.cloudRecoveryBlocked),'local-only hold missing after reload')
  assert(!errors.length&&!accountCalls.length,JSON.stringify({errors,accountCalls}))
  console.log(reason+' recovery: raw unchanged through update and reload; explicit replacement and fresh reload')
  await context.close()
}
try{
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  await boss('ar',true)
  await boss('en',false)
  await recovery('{broken','malformed',true)
  await recovery('{"version":2,"locale":"en","padding":"'+'x'.repeat(128*1024)+'"}','oversized',false)
} finally { await browser?.close();server.kill('SIGTERM') }
