// Actual Chromium DOM input on synthetic guest data. Speech engine is a deterministic
// browser API double; no installed voice, native audio, or physical notch claim.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port=6000+Math.floor(Math.random()*300)
const url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const active=(p,s)=>p.waitForSelector('#ui[data-active-screen="'+s+'"] [data-screen="'+s+'"].is-active')
let browser
try {
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const locale of ['ar','en'].filter(l=>!process.env.LANDSCAPE_LOCALE||l===process.env.LANDSCAPE_LOCALE)){
    const ctx=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    await ctx.addInitScript(locale=>{
      localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,started:true,playerName:'Landscape test',tutorialDone:true,muted:false,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.5,islands:{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:5,done:true}}}))
      const lang=locale==='ar'?'ar-EG':'en-GB'
      const mocks={calls:[],cancels:0,voices:[{lang,localService:false,name:'remote'},{lang,localService:true,name:'local'}],current:null}
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
        getVoices:()=>mocks.voices,
        speak:u=>{mocks.current=u;mocks.calls.push({text:u.text,lang:u.lang,voice:u.voice?.name})},
        cancel:()=>{mocks.cancels++;const old=mocks.current;mocks.current=null;old?.onerror?.({error:'canceled'})}
      }})
      window.SpeechSynthesisUtterance=class { constructor(text){this.text=text} }
      window.__narrationFixture=mocks
    },locale)
    const p=await ctx.newPage(),errors=[]
    p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
    // Simulate asymmetric notch/home-bar via the same env-backed CSS variables
    // in both RTL and LTR. Browser orientation and clipping are real.
    await p.evaluate(()=>{
      for(const [edge,val] of Object.entries({t:12,b:24,l:44,r:28}))document.documentElement.style.setProperty('--safe-'+edge,val+'px')
    })
    const before=await p.evaluate(()=>JSON.stringify(window.__game.save.data))
    async function audit(label) {
      const result=await p.evaluate(()=>{
        const card=document.querySelector('.dialog-card'),screen=document.querySelector('.screen-dialog'),r=card.getBoundingClientRect(),s=screen.getBoundingClientRect(),pad=getComputedStyle(screen)
        const safe={left:s.left+parseFloat(pad.paddingLeft),right:s.right-parseFloat(pad.paddingRight),top:s.top+parseFloat(pad.paddingTop),bottom:s.bottom-parseFloat(pad.paddingBottom)}
        const controls=[...card.querySelectorAll('button:not(:disabled)')].filter(e=>e.getBoundingClientRect().width>0)
        return {r:r.toJSON(),safe,overflow:card.scrollWidth-card.clientWidth,targets:controls.map(e=>({action:e.dataset.action||e.dataset.opt||e.dataset.challenge,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right})),scroll:card.scrollHeight-card.clientHeight}
      })
      assert(result.r.left>=result.safe.left-1&&result.r.right<=result.safe.right+1&&result.r.top>=result.safe.top-1&&result.r.bottom<=result.safe.bottom+1,label+' notch '+JSON.stringify(result))
      assert(result.overflow<=2,label+' horizontal overflow '+result.overflow)
      assert(result.targets.every(x=>x.w>=43.5&&x.h>=43.5&&x.left>=result.safe.left-1&&x.right<=result.safe.right+1),label+' inaccessible target '+JSON.stringify(result.targets))
      assert(result.scroll>0,label+' expected scrollable content on a short phone')
    }
    const click=sel=>p.locator(sel).click()
    const status=()=>p.locator('.d-narration-status').innerText()
    const fixture=()=>p.evaluate(()=>({calls:window.__narrationFixture.calls,cancels:window.__narrationFixture.cancels,current:!!window.__narrationFixture.current}))
    await click('[data-screen="title"] [data-action="practice-title"]');await active(p,'dialog')
    await audit('config')
    await click('[data-practice-topic="kindness"]');await click('[data-action="practice-begin"]');await audit('question')
    const question=await p.locator('.challenge-msg .d-question').innerText()
    await click('[data-action="speak"]')
    let state=await fixture()
    assert(state.calls.length===1&&state.calls[0].text.includes(question)&&state.calls[0].voice==='local','explicit read must use current text and local voice')
    assert((await status()).length>0,'reading status absent')
    await click('[data-action="speak-stop"]');assert(!(await fixture()).current&&(await status()).length>0,'stop failed')
    await click('[data-action="speak"]');state=await fixture();assert(state.calls.length===2&&state.calls[1].text===state.calls[0].text,'replay text mismatch')
    // Operate a real practice choice; the quiz review below tests a known wrong answer.
    await click('[data-challenge="fake"]');await audit('feedback')
    const feedback=p.locator('.d-feedback .fb')
    assert(await feedback.locator('.answer-state-icon svg').count()===1,'feedback icon absent')
    const feedbackLabel=await feedback.locator('.answer-state').innerText()
    assert(feedbackLabel.includes(locale==='ar'?'إجابة':'orrect'),'feedback status absent')
    await click('[data-action="speak"]')
    assert((await fixture()).calls.at(-1).text.includes(feedbackLabel),'replay omitted feedback status')
    await click('[data-action="flow-next"]')
    assert(!(await fixture()).current,'advancing left speech running')
    if(await p.locator('.challenge-msg .d-question').count()){
      await p.evaluate(()=>{window.__narrationFixture.voices=window.__narrationFixture.voices.filter(v=>!v.localService)})
      const count=(await fixture()).calls.length
      await click('[data-action="speak"]');assert((await fixture()).calls.length===count&&(await status()).includes(locale==='ar'?'محلي':'local voice'),'remote-only fallback failed')
    }
    await p.keyboard.press('Escape');await active(p,'title')
    assert(before===await p.evaluate(()=>JSON.stringify(window.__game.save.data)),'practice mutated save')
    // Actual map and quiz review: locked state and result markers survive monochrome.
    await click('[data-screen="title"] [data-action="map"]');await active(p,'map')
    const locked=p.locator('.map-node.is-locked .map-status').first()
    assert(await locked.locator('svg').count()===1&&(await locked.innerText()).length>0,'locked status missing')
    await click('[data-action="map-review-quiz"][data-island="0"]');await active(p,'dialog');await audit('quiz')
    const incorrect=await p.evaluate(()=>window.__game.ui.flow.qs[0].opts.findIndex(o=>!o.correct))
    await click('[data-opt="'+incorrect+'"]')
    await audit('quiz feedback')
    assert(await p.locator('.opt.is-wrong .opt-state').count()===1&&await p.locator('.opt.is-right .opt-state').count()===1,'answer labels absent')
    assert(await p.locator('.opt.is-right i svg').count()===1&&await p.locator('.opt.is-wrong i svg').count()===1,'answer icons absent')
    await click('[data-action="flow-next"]')
    await p.keyboard.press('Escape');await active(p,'map')
    assert(before===await p.evaluate(()=>JSON.stringify(window.__game.save.data)),'map review mutated save')
    assert(!errors.length,errors.join(';'))
    await ctx.close();console.log(locale+': landscape 844x390, asymmetric safe areas and 1.5 text; real lab/map quiz controls, explicit icon/text states; local-voice double replay/stop/cancel/remote fallback; save isolation')
  }
} finally {await browser?.close();server.kill('SIGTERM')}
