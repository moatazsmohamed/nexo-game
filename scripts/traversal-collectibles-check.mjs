// Actual built Chromium game, isolated guest state. Route steering uses synthetic
// analog input through Input and Game.step (accelerated fixed steps, not teleports).
// No claim of a physical gamepad/device or a human real-time campaign playthrough.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port=7000+Math.floor(Math.random()*300), url='http://127.0.0.1:'+port+'/'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'})
const assert=(v,m)=>{if(!v)throw Error(m)}
const modes={story:'lantern',neon:'signal',paper:'post',robots:'robot',ocean:'dolphin'}
let browser
try {
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [theme,station] of Object.entries(modes)) {
    if(process.env.TRAVERSAL_THEME&&theme!==process.env.TRAVERSAL_THEME)continue
    const mobile=theme==='story'||theme==='ocean', locale=mobile?'ar':'en'
    const context=await browser.newContext({viewport:mobile?{width:320,height:760}:{width:640,height:450},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
    await context.addInitScript(({theme,locale})=>localStorage.setItem('nexo.save',JSON.stringify({version:2,theme,locale,started:true,playerName:'Traversal fixture',tutorialDone:true,xp:0,hints:false,muted:true,quality:'low',autoQuality:false,reducedMotion:true})),{theme,locale})
    const p=await context.newPage(), errors=[]
    p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url)
    await p.waitForFunction(()=>!!window.__game?.game,null,{timeout:60000})
    await p.waitForSelector('#ui[data-active-screen="title"] [data-screen="title"].is-active')
    const start=p.locator('[data-screen="title"] [data-action="play"]')
    if(mobile)await start.tap();else await start.press('Enter')
    await p.waitForSelector('#ui[data-active-screen="hud"] [data-screen="hud"].is-active')
    const result=await p.evaluate(({station,theme})=>{
      const {game:g,save,input}=window.__game, {world,player,cam}=g
      const places=world.islandPlaces
      const before=player.position
      if(before.distanceTo(world.spawn)>.6)throw Error('unexpected starting position')
      // Explicit synthetic complete save enables gates and keeps pre-collected items
      // restored instead of awarding points on the regression route.
      save.update({islands:Object.fromEntries(places.map(place=>[place.id,{done:true,shields:[0,1,2,3,4,5,6,7],letters:[0,1,2],quizBest:0,decisions:place.decisions.map(d=>d.id)}]))})
      g.restore()
      const fixture=JSON.stringify(save.data.islands),xp=save.data.xp
      if(g.shields.group.children.length!==72||g.goldLetters.group.children.length!==27||g.shields.remaining().length!==0||g.goldLetters.remaining().length!==0)throw Error('actual collectible restoration incorrect')
      if(!g.trackStation('activity-'+station))throw Error('hub station not selected')
      const xyz=(x,z)=>world.spawn.clone().set(x,0,z)
      const polar=(a,r)=>xyz(Math.cos(a)*r,Math.sin(a)*r)
      const tick=(x=0,y=0)=>{
        const old=player.position
        const yaw=cam.yaw
        input.setTouchMove(x*Math.cos(yaw)-y*Math.sin(yaw),-x*Math.sin(yaw)-y*Math.cos(yaw))
        input.update()
        g.step(1/60)
        input.endFrame()
        const pos=player.position
        if(pos.y<-.2||pos.distanceTo(old)>=.4)throw Error('fall/discontinuous step '+pos.toArray())
      }
      const walk=(goal)=>{
        for(let i=0;i<1500;i++){
          const pos=player.position, dx=goal.x-pos.x,dz=goal.z-pos.z,dist=Math.hypot(dx,dz)
          if(dist<.12){for(let j=0;j<30;j++)tick();return}
          const scale=Math.min(1,dist/.8)/dist
          tick(dx*scale,dz*scale)
        }
        throw Error('blocked '+goal.toArray()+' from '+player.position.toArray())
      }
      for(let i=0;i<30;i++)tick()
      let a=Math.atan2(player.position.z,player.position.x),arrivalChecks=0,returnChecks=0,beaconChecks=0
      walk(polar(a,5.2))
      for(const [index,isl] of places.entries()){
        const next=Math.atan2(isl.z,isl.x),delta=Math.atan2(Math.sin(next-a),Math.cos(next-a)),steps=Math.ceil(Math.abs(delta)/.22)
        for(let k=1;k<=steps;k++)walk(polar(a+delta*k/steps,5.2))
        a=next
        const from=polar(a,14.4),to=polar(a,Math.hypot(isl.x,isl.z)-isl.r+.6).setY(isl.top)
        const middle=from.clone().lerp(to,.5)
        walk(from);walk(middle);walk(polar(a,Math.hypot(isl.x,isl.z)-isl.r+2.9))
        if(world.islandAt(player.position)!==index||!player.grounded||Math.hypot(player.position.x-isl.x,player.position.z-isl.z)>=isl.r-1||Math.abs(player.position.y-isl.top-.94)>.5)throw Error('wrong island arrival '+index)
        arrivalChecks++
        walk(to);walk(middle)
        if(index===0){
          g.render(1,0)
          const root=g.beacon.root, arrow=root.getObjectByName('objective-beacon-chevron')
          if(!root.visible||!arrow.visible||Math.hypot(root.position.x-from.x,root.position.z-from.z)>.1)throw Error('distant return beacon')
          beaconChecks++
          // Real walk to a point on the deck in interaction distance of its hub marker.
          const close=from.clone().lerp(to,1/Math.hypot(to.x-from.x,to.z-from.z))
          walk(close)
          g.render(1,0)
          const old=root.position.clone(), scale=root.children[0].scale.x
          g.render(1,.1)
          if(!root.visible||arrow.visible||root.getObjectByName('objective-beacon-stem').visible||scale!==.7||!root.position.equals(old))throw Error('near marker obstructs view or animates')
          beaconChecks++
        }
        walk(from);walk(polar(a,5.2))
        if(Math.hypot(player.position.x,player.position.z)>=13||!player.grounded)throw Error('bad return '+index)
        returnChecks++
      }
      input.reset()
      if(JSON.stringify(save.data.islands)!==fixture||save.data.xp!==xp)throw Error('restored fixture re-collected or changed progression')
      return {theme,arrivalChecks,returnChecks,beaconChecks,shields:world.shields.length,letters:world.letters.length}
    },{station,theme})
    assert(result.arrivalChecks===9&&result.returnChecks===9&&result.beaconChecks===2&&result.shields===72&&result.letters===27,JSON.stringify(result))
    assert(!errors.length,errors.join('; '))
    console.log(theme+'/'+locale+': '+JSON.stringify(result)+' uninterrupted real physics, restored collectible IDs unchanged')
    await context.close()
  }
}finally{await browser?.close();server.kill('SIGTERM')}
