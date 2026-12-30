// Local production build in genuine Chromium. Synthetic guest XP/controller/pointer
// fixtures only; physical hardware, native AT and real user data are not tested.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port=7500+Math.floor(Math.random()*300), url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(v,m)=>{if(!v)throw Error(m)}
const active=(p,s)=>p.waitForSelector('#ui[data-active-screen="'+s+'"] [data-screen="'+s+'"].is-active',{timeout:60000})
const action=(p,s,a)=>p.locator('[data-screen="'+s+'"] [data-action="'+a+'"]')
const help=(p,visible)=>p.waitForFunction(visible=>document.querySelector('.hint').classList.contains('is-active')===visible,visible,{timeout:60000})
let browser
try {
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [locale,mobile] of [['en',false],['ar',true]]) {
    if(process.env.HUB_LOCALE&&process.env.HUB_LOCALE!==locale)continue
    const ctx=await browser.newContext({viewport:mobile?{width:320,height:760}:{width:640,height:450},isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'})
    await ctx.addInitScript(locale=>{
      localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Hub fixture',tutorialDone:true,xp:0,muted:true,quality:'low',autoQuality:false,reducedMotion:false,hints:true,narration:false}))
      const pad={index:0,id:'fixture-pad',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))}
      const fixture={pad,present:false}
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>fixture.present?[pad]:[]})
      Object.defineProperty(document,'pointerLockElement',{get:()=>null})
      HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.resolve()
      window.__hubFixture=fixture
    },locale)
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url);await active(p,'title');await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
    if(mobile)await action(p,'title','play').tap();else await action(p,'title','play').click()
    await active(p,'hud')
    const progress=()=>p.evaluate(()=>JSON.stringify({xp:window.__game.save.data.xp,islands:window.__game.save.data.islands,achievements:window.__game.save.data.achievements}))
    const before=await progress()
    await help(p,true)
    const hint=p.locator('.hint')
    assert((await hint.innerText()).includes(mobile?'كلم':'Press E'),locale+': wrong stationary instruction '+await hint.innerText())
    const box=await hint.boundingBox()
    assert(box.x>=0&&box.x+box.width<= (mobile?320:640)+1,locale+': hint clipped')
    if(mobile) {
      await p.locator('[data-touch="jump"]').tap();await help(p,false);await help(p,true)
      assert((await hint.innerText()).includes('كلم'),'Arabic touch hint not restored')
    } else {
      await p.keyboard.down('KeyA');await help(p,false);await p.keyboard.up('KeyA');await help(p,true)
      await p.evaluate(()=>{const f=window.__hubFixture;f.present=true;f.pad.axes[0]=.7})
      await p.waitForFunction(()=>window.__game.input.method==='gamepad'&&window.__game.input.move.x>.5)
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
      await p.waitForFunction(()=>window.__game.input.move.x===0)
      await p.waitForTimeout(300)
      assert(await p.evaluate(()=>window.__game.input.move.x===0),'held stick reactivated after blur')
      await p.evaluate(()=>{const f=window.__hubFixture;f.pad.axes[0]=0})
      await help(p,true);assert((await hint.innerText()).includes('Press Y'),'controller hint missing')
      await p.evaluate(()=>{const f=window.__hubFixture;f.pad.axes[0]=.8})
      await p.waitForFunction(()=>window.__game.input.move.x>.5)
      await p.evaluate(()=>{window.__hubFixture.present=false})
      await active(p,'pause')
      await p.evaluate(()=>{const f=window.__hubFixture;f.pad.id='replacement';f.present=true;f.pad.axes[0]=.8;f.pad.buttons[0].pressed=true;f.pad.buttons[9].pressed=true})
      await p.waitForTimeout(300)
      assert(await p.evaluate(()=>window.__game.input.move.x===0&&!window.__game.input.held('jump')&&document.querySelector('#ui').dataset.activeScreen==='pause'),'held replacement leaked controls')
      await p.evaluate(()=>{const f=window.__hubFixture;f.pad.axes[0]=0;f.pad.buttons[0].pressed=false;f.pad.buttons[9].pressed=false})
      await p.waitForFunction(()=>window.__game.input.padRecovery===false)
      await p.evaluate(()=>window.__hubFixture.pad.buttons[9].pressed=true)
      await active(p,'hud');await p.evaluate(()=>window.__hubFixture.pad.buttons[9].pressed=false)
      await help(p,true)
    }
    assert(await progress()===before,'help/recovery changed learning progress')
    await action(p,'hud','pause').click();await active(p,'pause')
    await action(p,'pause','settings').click();await active(p,'settings')
    await p.locator('button[data-setting="hints"]').click()
    assert(await p.evaluate(()=>window.__game.save.data.hints===false),'hint setting not changed')
    await p.keyboard.press('Escape');await active(p,'pause')
    await action(p,'pause','resume').click();await active(p,'hud')
    await p.waitForFunction(()=>window.__game.game.hubHelpReady,null,{timeout:60000})
    await help(p,false)
    console.log(locale+': localized idle help, input interruption and opt-out; no learning progress change')
    if(!mobile) {
      // Synthetic XP and companion selection trigger the real renderer's update loop,
      // without pretending a level was earned. Verify all real quality presets.
      for(const quality of ['low','medium','high']) {
        await p.evaluate(quality=>window.__game.game.setQuality(quality),quality)
        assert(await p.evaluate(q=>window.__game.game.renderer.currentQuality===q,quality),'preset not applied')
        for(const id of ['rafeeq','robot']) {
          await p.evaluate(id=>{const {game,save}=window.__game;game.setCompanion(id);save.update({xp:0})},id)
          await p.waitForFunction(()=>{const o=window.__game.game.owl;return o.root.userData.flightState==='perched'&&o.flightMix<.04},null,{timeout:60000})
          const snapshot=()=>p.evaluate(id=>{const o=window.__game.game.owl,part=o.root.getObjectByName(id==='robot'?'robot-arm-left':'owl-wing-left');return {uuid:o.root.uuid,phase:o.root.userData.flapPhase,pose:part?.rotation.toArray().slice(0,3),mix:o.flightMix,pos:o.root.position.toArray()}},id)
          const perched=await snapshot()
          assert(perched.pose?.every(Number.isFinite)&&perched.pos.every(Number.isFinite),'nonfinite/missing perch pose')
          await p.evaluate(()=>window.__game.save.update({xp:1000}))
          await p.waitForFunction(()=>{const o=window.__game.game.owl;return o.root.userData.flightState==='flying'&&o.flightMix>.96},null,{timeout:60000})
          const flying=await snapshot()
          assert(flying.uuid===perched.uuid&&flying.pose?.every(Number.isFinite)&&flying.pos.every(Number.isFinite)&&JSON.stringify(flying.pose)!==JSON.stringify(perched.pose),'flight transition did not animate')
          await p.waitForFunction(phase=>Math.abs(window.__game.game.owl.root.userData.flapPhase-phase)>.1,flying.phase,{timeout:60000})
          await p.evaluate(()=>window.__game.save.update({xp:0}))
          await p.waitForFunction(()=>window.__game.game.owl.flightMix<.04,null,{timeout:60000})
          assert((await snapshot()).uuid===perched.uuid,'return transition rebuilt root')
          console.log(quality+'/'+id+': rendered perch, flight motion and return')
        }
      }
    }
    assert(!errors.length,errors.join('; '));await ctx.close()
  }
}finally{await browser?.close();server.kill('SIGTERM')}
