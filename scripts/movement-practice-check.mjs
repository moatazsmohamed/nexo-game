// Actual built site, real keyboard/touch events in isolated Chromium contexts. Synthetic
// save only, and a single explicit position fixture for fall rescue (not traversal #66).
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port = 7000 + Math.floor(Math.random() * 400)
const url = 'http://127.0.0.1:' + port + '/'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {stdio:'ignore'})
const assert = (value, message) => { if (!value) throw new Error(message) }
const active = (p, s) => p.waitForSelector('#ui[data-active-screen="' + s + '"] [data-screen="' + s + '"].is-active')
const action = (p,s,a) => p.locator('[data-screen="'+s+'"] [data-action="'+a+'"]')
const stage = (p,s) => p.waitForFunction(s=>window.__game?.game.movementPractice?.stage===s,s,{timeout:30000})
let browser
try {
  for (let i=0;i<100;i++) {try{if((await fetch(url)).ok) break}catch{} await new Promise(r=>setTimeout(r,150))}
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for (const [locale,theme,mobile] of [['en','robots',false], ['ar','ocean',true]]) {
    if (process.env.PRACTICE_LOCALE && process.env.PRACTICE_LOCALE!==locale) continue
    const context=await browser.newContext({viewport:mobile?{width:320,height:760}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile,locale:locale==='ar'?'ar-EG':'en-GB',reducedMotion:'reduce'})
    await context.addInitScript(({locale,theme})=>localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,theme,started:true,playerName:'Movement test',xp:35,playSeconds:12,tutorialDone:false,muted:true,quality:'low',autoQuality:true,hints:false,reducedMotion:true,hero:locale==='ar'?'salma':'younes',fontScale:1.3})),{locale,theme})
    const p=await context.newPage(), errors=[]
    p.on('pageerror', e=>errors.push(String(e)))
    await p.goto(url);await active(p,'title')
    await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
    const initial=await p.evaluate(()=>JSON.stringify(window.__game.save.data))
    if(mobile) await action(p,'title','movement-practice').tap()
    else await action(p,'title','movement-practice').press('Enter')
    await active(p,'hud');await stage(p,'jump')
    await p.waitForFunction(()=>window.__game.game.player.grounded)
    const panel=p.locator('.movement-practice')
    assert(await panel.isVisible(),locale+': practice panel missing')
    assert(!await p.locator('.hud-player').isVisible(),locale+': campaign progress HUD visible')
    assert((await panel.innerText()).includes(locale==='ar'?'بدون توقيت':'No timer'),locale+': isolation explanation missing')
    assert((await p.locator('.movement-practice-status').innerText()).includes(locale==='ar'?'اقفز':'Jump'),locale+': initial guidance missing')
    const controls=await panel.evaluate(el=>({ w:el.clientWidth, scroll:el.scrollWidth, visible:[...el.querySelectorAll('button')].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height,x:b.getBoundingClientRect().x,right:b.getBoundingClientRect().right}))}))
    assert(controls.scroll<=controls.w+2 && controls.visible.every(b=>b.w>=44&&b.h>=43.5&&b.x>=0&&b.right<= (mobile?320:1280)),locale+': panel control clipping '+JSON.stringify(controls))
    const perform=async (kind)=>{
      if(mobile) await p.locator('[data-touch="'+kind+'"]').tap()
      else await p.keyboard.press(kind==='jump'?'Space':'KeyF')
    }
    await perform('jump');await stage(p,'dash')
    await p.waitForFunction(()=>window.__game.game.player.position.y>1.1)
    await p.waitForFunction(()=>window.__game.game.player.grounded)
    assert((await p.locator('.movement-practice-status').innerText()).includes(locale==='ar'?'اندفع':'Dash'),locale+': dash guidance missing')
    await perform('dash');await stage(p,'complete')
    assert((await p.locator('.movement-practice-status').innerText()).includes(locale==='ar'?'اكتملت':'Both moves complete'),locale+': complete guidance missing')
    // Fall fixture deliberately tests the actual recovery path, not a mock UI call.
    const rescued = await p.evaluate(()=>{const g=window.__game.game;g.player.teleport(g.world.spawn.clone().setY(-25));g.step(1/60);return g.movementPractice?.recovered===true && g.player.position.distanceTo(g.world.spawn)<.05})
    assert(rescued,locale+': failed recover')
    await p.waitForFunction(locale=>document.querySelector('.movement-practice-status').textContent.includes(locale==='ar'?'نقطة البداية':'safe start'),locale)
    assert((await p.locator('.movement-practice-status').innerText()).includes(locale==='ar'?'نقطة البداية':'safe start'),locale+': no localized rescue copy')
    await action(p,'hud','pause').click();await active(p,'pause')
    assert(!await action(p,'pause','map').isVisible(),locale+': campaign map reachable from rehearsal')
    await action(p,'pause','resume').click();await active(p,'hud');await stage(p,'complete')
    await action(p,'hud','movement-practice-restart').click();await stage(p,'jump')
    assert(await p.evaluate(()=>window.__game.game.movementPractice.dashReady===1),locale+': cooldown not reset')
    assert(await p.evaluate(()=>JSON.stringify(window.__game.save.data))===initial,locale+': rehearsal altered saved state')
    // Real game loop stays active for >10 seconds: no campaign play-time or quality persistence.
    if(!mobile) {
      const time=await p.evaluate(()=>window.__game.game.simTime)
      await p.waitForFunction(t=>window.__game.game.simTime>t+10.1,time,{timeout:60000})
      assert(await p.evaluate(()=>JSON.stringify(window.__game.save.data))===initial,locale+': rehearsal time leaked into save')
    }
    await action(p,'hud','quit').click();await active(p,'title')
    assert(await p.evaluate(()=>window.__game.game.movementPractice===null) && await p.evaluate(()=>JSON.stringify(window.__game.save.data))===initial,locale+': exit not isolated')
    assert(!errors.length,errors.join('; '))
    console.log(locale+'/'+theme+': real '+(mobile?'touch':'keyboard')+' jump + dash, completion, localized recovery, pause/resume, restart and exit; original entire save unchanged')
    await context.close()
  }
} finally {await browser?.close();server.kill('SIGTERM')}
