// Synthetic local saves only. Browser input / viewport emulation, not device/screen-reader evidence.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port = 5620 + Math.floor(Math.random() * 300), url = `http://127.0.0.1:${port}/`
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'], {stdio:'ignore'})
const assert = (ok, msg) => { if (!ok) throw Error(msg) }
const active = (p,s) => p.waitForSelector(`#ui[data-active-screen="${s}"] [data-screen="${s}"].is-active`)
const selector = (action) => `[data-screen="settings"] [data-binding="${action}"]`
let browser
try {
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
  browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
  const cases = ['ar','en'].flatMap(locale => [[locale,1280,720],[locale,390,844]]).filter(([l,w])=>(!process.env.PREF_LOCALE||l===process.env.PREF_LOCALE)&&(!process.env.PREF_WIDTH||w===Number(process.env.PREF_WIDTH)))
  for (const [locale,width,height] of (process.env.PREF_THEMES_ONLY ? [] : cases)) {
    const ctx = await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,reducedMotion:'no-preference'})
    await ctx.addInitScript(({locale})=>{if(!localStorage.getItem('nexo.save'))localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Nexo Test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:false,hints:false,fontScale:1.5,islands:{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:3,done:true}}}))},{locale})
    const p=await ctx.newPage(), errors=[];p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    await p.locator('[data-screen="title"] [data-action="settings"]').click();await active(p,'settings')
    const jump=p.locator(selector('jump')), up=p.locator(selector('up'))
    assert(await jump.inputValue()==='Space','legacy migration wrong')
    assert(await jump.locator('option[value="KeyW"]').isDisabled(),'conflicting key not disabled')
    await jump.selectOption('KeyQ');await up.selectOption('KeyT')
    assert(await jump.inputValue()==='KeyQ' && await up.inputValue()==='KeyT','remap not selected')
    assert(await jump.locator('option[value="KeyT"]').isDisabled(),'duplicate assignment not disabled')
    assert(await jump.evaluate(el=>el.getBoundingClientRect().height)>=44,'select tap target under 44px')
    const motion=p.locator('[data-screen="settings"] [data-setting="reducedMotion"]')
    const q=p.locator('[data-screen="settings"] [data-setting="untimedQuiz"]')
    await motion.click();await q.click(); assert(await motion.getAttribute('aria-pressed')==='true' && await q.getAttribute('aria-pressed')==='true','settings not activated')
    assert(await p.locator('[data-screen="settings"] .modal').evaluate(el=>getComputedStyle(el).animationName)==='none','modal animation still active')
    await p.reload();await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    assert(await p.evaluate(()=>window.__game.save.data.keyboardBindings.jump==='KeyQ' && window.__game.save.data.untimedQuiz && window.__game.game.reducedMotion),'persistence failed')
    await p.locator('[data-screen="title"] [data-action="play"]').click();await active(p,'hud')
    // Actual key events exercise the runtime (not synthetic events). Remapped movement, jump and retained arrows.
    await p.keyboard.down('w');await p.waitForTimeout(100);assert(await p.evaluate(()=>window.__game.input.move.y)===0,'old W still moves');await p.keyboard.up('w')
    await p.keyboard.down('t');await p.waitForFunction(()=>window.__game.input.move.y>0);await p.keyboard.up('t')
    await p.keyboard.down('Space');await p.waitForTimeout(100);assert(!await p.evaluate(()=>window.__game.input.held('jump')),'old jump still held');await p.keyboard.up('Space')
    await p.keyboard.down('q');await p.waitForFunction(()=>window.__game.input.held('jump'));await p.keyboard.up('q')
    await p.keyboard.down('ArrowUp');await p.waitForFunction(()=>window.__game.input.move.y>0);await p.keyboard.up('ArrowUp')
    const before=await p.evaluate(()=>window.__game.save.data.xp)
    // Existing UI station entry with synthetic completed decisions; real DOM answers afterwards.
    await p.evaluate(()=>{const {ui,game}=window.__game;game.mode='dialog';ui.openStation(game.world.stations.find(s=>s.kind==='quiz'&&s.island===0))})
    await p.waitForSelector('.dialog-card[data-kind="quiz"]')
    assert(await p.locator('.quiz-timer').count()===0 && await p.locator('.untimed-quiz-note').isVisible(),'timer still present')
    const correct=await p.evaluate(()=>window.__game.ui.flow.qs[0].opts.findIndex(o=>o.correct))
    await p.locator(`.opt[data-opt="${correct}"]`).click()
    assert(await p.evaluate(()=>window.__game.ui.flow.speed)===0,'speed bonus still applied')
    assert(await p.evaluate(()=>window.__game.save.data.xp)===before+60,'base XP changed')
    assert(await p.locator('.d-feedback .fb').evaluate(el=>getComputedStyle(el).animationName)==='none','success still animates')
    await p.evaluate(()=>{const ui=window.__game.ui;ui.popup('fixture',{x:40,y:60},'info');ui.location(0)})
    assert(await p.locator('.popup').last().evaluate(el=>getComputedStyle(el).animationName)==='none','popup animation still active')
    assert(await p.locator('.banner').evaluate(el=>getComputedStyle(el).opacity)==='1','reduced banner disappears')
    await p.waitForTimeout(3200)
    assert(await p.locator('.popup').count()===0 && !await p.locator('.banner').evaluate(el=>el.classList.contains('show')),'static feedback cleanup failed')
    await p.reload();await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    await p.locator('[data-screen="title"] [data-action="settings"]').click();await active(p,'settings')
    await p.locator('[data-screen="settings"] [data-action="reset-keys"]').click()
    assert(await jump.inputValue()==='Space' && await up.inputValue()==='KeyW' && await q.getAttribute('aria-pressed')==='true','reset altered unrelated preference')
    assert(await p.evaluate(()=>window.__game.save.data.xp)===before+60,'bindings reset altered progress')
    assert(!errors.length,errors.join(';'));await ctx.close()
    console.log(`${locale}-${width}x${height}: safe remap and reload, actual key events, untimed base XP, static feedback and cleanup, default reset; no page errors`)
  }
  if (process.env.PREF_THEMES_ONLY || (!process.env.PREF_LOCALE && !process.env.PREF_WIDTH)) {
    for (const theme of ['story','neon','robots','paper','ocean'].filter(t=>!process.env.PREF_THEME||t===process.env.PREF_THEME)) {
      const ctx=await browser.newContext({viewport:{width:1000,height:700},reducedMotion:'reduce'})
      await ctx.addInitScript(theme=>localStorage.setItem('nexo.save',JSON.stringify({version:2,locale:'en',theme,started:true,playerName:'Motion Audit',tutorialDone:true,muted:true,reducedMotion:false,quality:'low',autoQuality:false})),theme)
      const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)))
      await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
      assert(await p.evaluate(()=>document.body.dataset.theme)===theme,'wrong world loaded')
      assert(await p.evaluate(()=>window.__game.game.reducedMotion),'system preference ignored')
      await p.locator('[data-screen="title"] [data-action="settings"]').click();await active(p,'settings')
      const animations=await p.evaluate(()=>[...document.querySelectorAll('[data-screen="settings"].is-active,[data-screen="settings"].is-active *')].filter(el=>getComputedStyle(el).animationName!=='none'||getComputedStyle(el).transitionDuration.split(',').some(d=>parseFloat(d)>0)).length)
      assert(animations===0,`motion in ${theme} settings`)
      await p.keyboard.press('Escape');await active(p,'title')
      await p.locator('[data-screen="title"] [data-action="play"]').click();await active(p,'hud')
      const snapshot=()=>p.evaluate(()=>{const w=window.__game.game.world;return {clouds:w.clouds.map(c=>c.position.x),spinners:w.spinners.map(c=>c.rotation.y),barriers:w.barriers.filter(b=>b.mesh.visible).map(b=>b.mesh.children[0].scale.y)}})
      const first=await snapshot();assert(first.clouds.length>0 && first.spinners.length>0,'empty world audit fixture');await p.waitForTimeout(500)
      const last=await snapshot();assert(JSON.stringify(first)===JSON.stringify(last),`decorative animation in ${theme}`)
      assert(!errors.length,errors.join(';'));await ctx.close();console.log(`${theme}: system reduced motion honored, modal CSS and actual world cloud/spinner/barrier decorations static`)
    }
  }
}finally{await browser?.close();server.kill('SIGTERM')}
