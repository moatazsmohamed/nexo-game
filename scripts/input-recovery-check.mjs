// Real Chromium menu/game flow on synthetic guest state. Controllers and pointer
// lock are browser API doubles, so this does not claim physical hardware support.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port=6400+Math.floor(Math.random()*300), url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const active=(p,s)=>p.waitForSelector('#ui[data-active-screen="'+s+'"] [data-screen="'+s+'"].is-active')
const action=(p,s,a)=>p.locator('[data-screen="'+s+'"] [data-action="'+a+'"]')
let browser
try{
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const locale of ['ar','en'].filter(l=>!process.env.RECOVERY_LOCALE||l===process.env.RECOVERY_LOCALE)){
    const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'})
    await ctx.addInitScript(locale=>{
      if(!localStorage.getItem('nexo.save')) localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Recovery test',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.3}))
      const pad={index:0,id:'test-pad',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))}
      let locked=null
      const fixture={pad,present:false,rejectLock:false,lockRequests:0}
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>fixture.present?[pad]:[]})
      Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>locked})
      HTMLCanvasElement.prototype.requestPointerLock=function(){
        fixture.lockRequests++
        if(fixture.rejectLock){document.dispatchEvent(new Event('pointerlockerror'));return Promise.reject(Error('Unavailable'))}
        locked=this;document.dispatchEvent(new Event('pointerlockchange'));return Promise.resolve()
      }
      document.exitPointerLock=()=>{locked=null;document.dispatchEvent(new Event('pointerlockchange'))}
      window.__recoveryFixture=fixture
    },locale)
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    await action(p,'title','guide').click();await active(p,'guide')
    const guide=p.locator('.cue-guide')
    const summary=guide.locator('summary')
    await summary.focus();await p.keyboard.press('Space')
    assert(await guide.getAttribute('open')!==null,'guide disclosure failed')
    const cues=await guide.locator('li').allTextContents()
    assert(cues.length===28&&cues.every(t=>t.trim().length>10&&!t.startsWith('cue.')),'missing translated cues')
    await p.keyboard.press('Space');assert(await guide.getAttribute('open')===null,'cue guide did not close')
    await p.keyboard.press('Space');assert(await guide.getAttribute('open')!==null,'cue guide did not reopen')
    await p.keyboard.press('Escape');await active(p,'title')
    await p.waitForFunction(()=>document.activeElement?.dataset.action==='guide')
    await action(p,'title','settings').click();await active(p,'settings')
    await p.waitForFunction(()=>document.activeElement?.closest('.screen-settings'))
    const preset=val=>p.locator('[data-setting="sensitivity"] [data-value="'+val+'"]')
    for(const value of ['0.5','1','1.8']){
      await preset(value).press('Space')
      await p.waitForFunction(value=>document.querySelector('[data-setting="sensitivity"] [data-value="'+value+'"]').getAttribute('aria-pressed')==='true',value,{timeout:8000})
      assert((await p.evaluate(()=>window.__game.input.sensitivity))===Number(value),'runtime sensitivity not changed')
      assert(await p.locator('input[name="sensitivity"]').inputValue()===value,'range not synced')
    }
    await p.locator('input[name="sensitivity"]').focus();await p.keyboard.press('ArrowLeft')
    const custom=await p.evaluate(()=>window.__game.save.data.sensitivity)
    assert(![0.5,1,1.8].includes(custom),'custom value not retained')
    assert(await p.locator('[data-setting="sensitivity"] [aria-pressed="true"]').count()===0,'custom value selected a preset')
    await p.reload();await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    assert(await p.evaluate(()=>window.__game.input.sensitivity)===custom,'custom sensitivity did not persist after reload')
    await action(p,'title','play').click();await active(p,'hud')
    // The semantic gate cue is visible even with a muted audio bus.
    await p.evaluate(()=>window.__game.ui.audio.play('gate'))
    await p.waitForFunction(()=>Array.from(document.querySelectorAll('.toast')).some(e=>/new route|طريق جديد/.test(e.textContent)))
    const before=await p.evaluate(()=>({xp:window.__game.save.data.xp, islands:JSON.stringify(window.__game.save.data.islands)}))
    await p.evaluate(()=>{const f=window.__recoveryFixture;f.present=true;f.pad.axes[2]=.9})
    await p.waitForFunction(()=>window.__game.input.method==='gamepad')
    await p.evaluate(()=>{window.__recoveryFixture.present=false})
    await active(p,'pause')
    const notice=p.locator('.input-recovery')
    assert(await notice.isVisible(),'missing disconnect notice')
    await p.evaluate(()=>{const f=window.__recoveryFixture;f.present=true;f.pad.axes[2]=.8;f.pad.buttons[0].pressed=true;f.pad.buttons[9].pressed=true})
    await p.waitForTimeout(350)
    assert((await p.locator('#ui').getAttribute('data-active-screen'))==='pause','held reconnect resumed unexpectedly')
    assert(await p.evaluate(()=>window.__game.input.move.x===0&&window.__game.input.move.y===0&&!window.__game.input.held('jump')),'held reconnect leaked input')
    const lost=await notice.innerText()
    await p.evaluate(()=>{const f=window.__recoveryFixture;f.pad.axes[2]=0;f.pad.buttons[0].pressed=false;f.pad.buttons[9].pressed=false})
    await p.waitForFunction(text=>document.querySelector('.input-recovery').textContent!==text,lost)
    assert(await notice.isVisible(),'missing ready notice')
    await action(p,'pause','guide').click();await active(p,'guide')
    await guide.locator('summary').focus()
    if(await guide.getAttribute('open')===null) await p.keyboard.press('Space')
    assert((await guide.locator('li').allTextContents()).join('|')===cues.join('|'),'cue instructions changed or missing in pause')
    await p.keyboard.press('Escape');await active(p,'pause')
    await p.waitForFunction(()=>document.activeElement?.dataset.action==='guide')
    const locks=await p.evaluate(()=>window.__recoveryFixture.lockRequests)
    await p.evaluate(()=>window.__recoveryFixture.pad.buttons[9].pressed=true)
    await active(p,'hud')
    await p.evaluate(()=>window.__recoveryFixture.pad.buttons[9].pressed=false)
    assert(await p.evaluate(()=>window.__recoveryFixture.lockRequests)===locks,'controller requested mouse capture')
    // Switch to keyboard, explicitly acquire simulated mouse capture, then lose it.
    await p.keyboard.press('w')
    await p.mouse.click(900,550)
    await p.waitForFunction(()=>document.pointerLockElement!==null)
    await p.evaluate(()=>document.exitPointerLock())
    await active(p,'pause')
    assert((await notice.innerText())!==lost,'pointer loss notice missing')
    await p.evaluate(()=>window.__recoveryFixture.rejectLock=true)
    await action(p,'pause','resume').click();await active(p,'hud')
    await p.waitForFunction(()=>[...document.querySelectorAll('.toast')].some(e=>/unavailable|مش متاح/.test(e.textContent)))
    assert(await p.evaluate(()=>document.pointerLockElement===null),'rejected pointer capture unexpectedly active')
    const after=await p.evaluate(()=>({xp:window.__game.save.data.xp,islands:JSON.stringify(window.__game.save.data.islands)}))
    assert(JSON.stringify(before)===JSON.stringify(after),'controller/camera recovery changed learning progress')
    assert(!errors.length,errors.join(';'))
    await ctx.close();console.log(locale+': 28 repeatable cue instructions, keyboard focus return, presets and reload, neutral reconnect, paused recovery, pointer loss/denial; synthetic API fixture')
  }
}finally{await browser?.close();server.kill('SIGTERM')}
