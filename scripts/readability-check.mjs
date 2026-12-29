// Actual Chromium DOM input and measurements on an isolated synthetic save.
// CSS viewport equivalent of 200% desktop zoom (1280×720 -> 640×360),
// plus mobile CDP page scale for actual visualViewport pinch zoom.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port=5900+Math.floor(Math.random()*300),url=`http://127.0.0.1:${port}/`
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
const active=(p,s)=>p.waitForSelector(`#ui[data-active-screen="${s}"] [data-screen="${s}"].is-active`)
const titleAction=(p,action)=>p.locator(`[data-screen="title"] [data-action="${action}"]`).click()
const save={version:2,started:true,playerName:'Readability',tutorialDone:true,muted:true,narration:false,quality:'low',autoQuality:false,reducedMotion:true,hints:false,fontScale:1.5,islands:{mail:{shields:[],letters:[],decisions:['mail-1','mail-2','mail-3','mail-4'],quizBest:5,done:true}}}
let browser
try {
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const cases=['ar','en'].flatMap(l=>[[l,320,568,1,'tap'],[l,640,360,2,'reflow'],[l,640,720,1,'pinch']]).filter(([l,w,h,d,k])=>(!process.env.READ_LOCALE||l===process.env.READ_LOCALE)&&(!process.env.READ_CASE||k===process.env.READ_CASE))
  for(const [locale,width,height,dpr,kind] of (process.env.READ_THEMES_ONLY?[]:cases)){
    const mobile=kind!=='reflow',ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
    await ctx.addInitScript(s=>localStorage.setItem('nexo.save',JSON.stringify(s)),{...save,locale})
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title');await p.evaluate(()=>document.fonts.ready)
    let cdp
    if(kind==='pinch'){
      cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2})
      await p.waitForFunction(()=>visualViewport.scale===2 && document.querySelector('#ui').clientWidth===Math.round(visualViewport.width))
    }
    let checked=0
    const audit=async(screen)=>{
      await active(p,screen)
      const {issues,targets,count}=await p.evaluate(screen=>{
        const root=document.querySelector(`[data-screen="${screen}"].is-active`), viewport=document.querySelector('#ui')
        const visible=el=>!el.closest('[hidden],.is-hidden,[inert]')&&getComputedStyle(el).visibility==='visible'&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0
        const issues=[],targets=[],rects=[]
        const nodes=[...root.querySelectorAll('button:not([disabled]), select, input:not([type="checkbox"]), summary')].filter(visible)
        for(const el of nodes){
          const r=el.getBoundingClientRect(), label=el.dataset.action||el.textContent.trim().slice(0,45)||el.getAttribute('aria-label')
          if(r.width<43.5||r.height<43.5)targets.push({label,w:r.width,h:r.height})
          if(r.left<viewport.getBoundingClientRect().left-2||r.right>viewport.getBoundingClientRect().right+2)issues.push({label,kind:'horizontal target',left:r.left,right:r.right})
          for(const other of rects)if(!el.contains(other.el)&&!other.el.contains(el)){
            const q=other.r
            if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>3 && Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>3)issues.push({label,kind:'overlapping controls',other:other.label})
          }
          rects.push({el,r,label})
          if(el.matches('button,summary')){
            const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
            while(walker.nextNode()){
              const text=walker.currentNode
              if(!text.textContent.trim()||!visible(text.parentElement)||text.parentElement.closest('.pick-check,.control-sr-only'))continue
              const range=document.createRange();range.selectNodeContents(text)
              for(const box of range.getClientRects())if(box.width>0&&(box.left<r.left-3||box.right>r.right+3||box.top<r.top-4||box.bottom>r.bottom+4))issues.push({label,kind:'clipped action text',text:text.textContent.trim().slice(0,35)})
            }
          }
        }
        for(const el of [root,...root.querySelectorAll('.modal,.title-block,.title-worlds,.map-list,.map-node,.settings-grid,.hero-roster,.cue-guide,.sensitivity-presets,.practice-config-options,.opts,.d-head,.keyboard-grid,.row,.companion-grid,.board,.report-table')].filter(visible)){
          if(el.scrollWidth>el.clientWidth+3)issues.push({label:el.className,kind:'overflow',w:el.clientWidth,scroll:el.scrollWidth})
        }
        return {issues,targets,count:nodes.length}
      },screen)
      assert(!issues.length,`${kind} ${locale} ${screen} layout ${JSON.stringify(issues)}`)
      assert(!targets.length,`${kind} ${locale} ${screen} targets ${JSON.stringify(targets)}`)
      checked+=count
    }
    await audit('title')
    for(const s of ['settings','map','guide','heroes','companions','app']){
      await titleAction(p,s);await audit(s)
      if(s==='guide'){
        if(kind==='pinch'){
          // Exercise real keyboard navigation with the zoomed visual viewport,
          // both reading directions, an expanded long disclosure and contrast.
          const summary=p.locator('.cue-guide summary')
          await summary.focus();await p.keyboard.press('Space')
          assert(await p.locator('.cue-guide').getAttribute('open')!==null,locale+' keyboard disclosure failed at 2x zoom')
          const contrast=await p.locator('.cue-guide').evaluate(el=>{
            const css=getComputedStyle(el),rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number)
            const lum=c=>rgb(c).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0)
            const a=lum(css.color),b=lum(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
          })
          assert(contrast>=4.5,locale+' cue contrast '+contrast)
          const before=await p.locator('.screen-guide .modal').evaluate(el=>el.scrollTop)
          await p.keyboard.press('Tab')
          await p.waitForFunction(()=>document.activeElement?.matches('.guide-island-reference summary'))
          await p.waitForFunction(top=>document.querySelector('.screen-guide .modal').scrollTop>top,before)
          await audit(s)
          await p.keyboard.press('Escape');await active(p,'title')
          await p.waitForFunction(()=>document.activeElement?.dataset.action==='guide')
          console.log(locale+': zoom 2× guide keyboard disclosure, focus/scroll/return, contrast '+contrast.toFixed(2)+':1')
          continue
        }
        await p.locator('.guide-island-reference summary').first().click();await audit(s)
      }
      // Back action is actually operated, not only measured.
      await p.locator(`[data-screen="${s}"] [data-action="back"]`).click();await active(p,'title')
    }
    await titleAction(p,'settings');await active(p,'settings')
    await p.locator('[data-screen="settings"] [data-action="account"]').click();await audit('account')
    await p.keyboard.press('Escape');await active(p,'settings');await p.keyboard.press('Escape');await active(p,'title')
    await titleAction(p,'practice-title');await audit('dialog')
    await p.locator('[data-practice-topic="kindness"]').click();await p.locator('[data-action="practice-begin"]').click();await audit('dialog')
    await p.locator('[data-challenge="fake"]').click();await audit('dialog')
    await p.keyboard.press('Escape');await active(p,'title')
    if(cdp)await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1})
    await titleAction(p,'play');await active(p,'hud')
    if(kind==='tap')await audit('hud')
    await p.keyboard.press('Escape');await active(p,'pause')
    if(cdp){await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});await p.waitForFunction(()=>visualViewport.scale===2 && document.querySelector('#ui').clientWidth===Math.round(visualViewport.width))}
    await audit('pause')
    // Return from the live pause menu then test the separate first-start hero picker.
    await p.locator('[data-screen="pause"] [data-action="quit"]').click();await active(p,'title')
    await p.evaluate(()=>window.__game.save.update({started:false,playerName:''}))
    await titleAction(p,'play');await audit('hero')
    await p.locator('[data-screen="hero"] [data-action="back"]').click();await active(p,'title')
    assert(!errors.length,errors.join(';'));await ctx.close(); console.log(`${locale} ${kind}: ${checked} measured action targets, no horizontal overflow or overlapping controls/clipped action text, real menu and practice navigation`)
  }
  if(!process.env.READ_CASE){
    for(const theme of ['story','neon','robots','paper','ocean'].filter(t=>!process.env.READ_THEME||t===process.env.READ_THEME)){
      const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'})
      await ctx.addInitScript(s=>localStorage.setItem('nexo.save',JSON.stringify(s)),{...save,locale:'en',theme})
      const p=await ctx.newPage();await p.goto(url);await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000});await active(p,'title')
      await titleAction(p,'settings');await active(p,'settings')
      const pairs=await p.evaluate(()=>{
        // Measure actual computed theme colors rather than asserting declared strings.
        const body=getComputedStyle(document.body), read=name=>body.getPropertyValue(name).trim()
        const rgb=s=>{const el=document.createElement('span');el.style.color=s;document.body.append(el);const c=getComputedStyle(el).color;el.remove();const m=c.match(/[\d.]+/g).map(Number);return m.slice(0,3)}
        const lum=c=>c.map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)
        const ratio=(a,b)=>{const x=lum(rgb(a)),y=lum(rgb(b));return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
        const combinations = [
          ['--panel-text','--panel'],['--panel-text','--panel-2'],['--ink-soft','--panel'],['--ink-soft','--panel-2'],
          ['--accent-text','--panel'],['--accent-text','--panel-2'],['--bad-text','--panel'],['--good-text','--panel'],
          ['--accent-ink','--accent'],['--accent-2-ink','--accent-2'],['--good-ink','--good'],['--bad-ink','--bad'],['--boss-text','--panel-2']
        ]
        const results=combinations.map(([a,b])=>({pair:`${a}/${b}`,ratio:ratio(read(a),read(b))}))
        const audit=(sel,bg)=>{const el=document.querySelector(sel);if(!el)throw Error('Missing contrast target '+sel);results.push({pair:sel,ratio:ratio(getComputedStyle(el).color,read(bg))})}
        audit('[data-screen="settings"] legend','--panel')
        audit('[data-screen="settings"] .d-note','--panel')
        audit('[data-screen="settings"] .btn-danger','--panel')
        return results
      })
      assert(pairs.every(p=>p.ratio>=4.5),`${theme} contrast failed ${JSON.stringify(pairs.filter(p=>p.ratio<4.5))}`)
      console.log(`${theme}: ${pairs.length} text color pairs, minimum ${Math.min(...pairs.map(p=>p.ratio)).toFixed(2)}:1`)
      await ctx.close()
    }
  }
} finally {await browser?.close();server.kill('SIGTERM')}
