// Real Chromium on the built local application; all saves, positions, and unlocks are synthetic.
// Test-only position sampling checks route and actual rendered marker at the deck; #66 requires
// true traversal, and is explicitly not covered by this fixture.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port = 6600 + Math.floor(Math.random()*300)
const url = 'http://127.0.0.1:' + port + '/'
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'], {stdio:'ignore'})
const assert = (value,message) => { if(!value) throw new Error(message) }
const active = (p,s) => p.waitForSelector('#ui[data-active-screen="'+s+'"] [data-screen="'+s+'"].is-active')
const action = (p,s,a) => p.locator('[data-screen="'+s+'"] [data-action="'+a+'"]')
const themes = {story:'lantern', neon:'signal', paper:'post', robots:'robot', ocean:'dolphin'}
let browser
try {
  for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
  browser=await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined, args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [theme, activity] of Object.entries(themes).filter(([theme]) => !process.env.STATION_THEME || process.env.STATION_THEME===theme)) {
    const locale = ['story','paper','ocean'].includes(theme) ? 'ar' : 'en'
    const mobile = theme==='story'||theme==='neon'
    const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},locale:locale==='ar'?'ar-EG':'en-GB',reducedMotion:'reduce'})
    await ctx.addInitScript(({theme,locale})=>localStorage.setItem('nexo.save',JSON.stringify({version:2,theme,locale,started:true,playerName:'Station test',tutorialDone:true,muted:true,quality:'low',autoQuality:false,hints:false,reducedMotion:true,fontScale:1.3})),{theme,locale})
    const p=await ctx.newPage(), errors=[]
    p.on('pageerror',e=>errors.push(String(e)))
    await p.goto(url)
    await p.waitForFunction(()=>window.__game?.game,null,{timeout:60000})
    await active(p,'title')
    await action(p,'title','map').press('Enter');await active(p,'map')
    const map = await p.locator('[data-map-station]').evaluateAll(els=>els.map(e=>e.dataset.mapStation).sort())
    const spawned = await p.evaluate(()=>window.__game.game.world.stations.map(s=>s.kind==='boss'?'boss':s.kind==='activity'?'activity-'+s.activity:'island-'+s.island+'-'+s.kind).sort())
    assert(map.length===24 && new Set(map).size===24 && JSON.stringify(map)===JSON.stringify(spawned),theme+': map/physical stations mismatch '+JSON.stringify({map,spawned}))
    const offered = await p.locator('[data-track-station]').evaluateAll(els=>els.map(e=>e.dataset.trackStation).sort())
    assert(JSON.stringify(offered)===JSON.stringify(['activity-'+activity,'island-0-decision']),theme+': incorrect initial eligibility '+offered)
    const initial = await p.evaluate(()=>JSON.stringify(window.__game.save.data))
    const button=p.locator('[data-track-station="activity-'+activity+'"]')
    await button.press('Enter')
    assert(await button.getAttribute('aria-pressed')==='true',theme+': station selection not marked')
    await p.waitForFunction(id=>document.activeElement?.dataset.trackStation===id,'activity-'+activity)
    assert(initial===await p.evaluate(()=>JSON.stringify(window.__game.save.data)),theme+': map tracking mutated save')
    const layout=await p.locator('.map-list').evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,controls:[...el.querySelectorAll('[data-track-station]')].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}))}))
    assert(layout.scroll<=layout.client+3 && layout.controls.every(b=>b.w>=44&&b.h>=43.5),theme+': clipped map controls '+JSON.stringify(layout))
    await p.keyboard.press('Escape');await active(p,'title')
    await action(p,'title','play').press('Enter');await active(p,'hud')
    await p.waitForFunction(id=>window.__game.game.journeyHud().trackedStation===id,'activity-'+activity)
    const check=await p.evaluate(({activity,theme})=>{
      const {game,save,input}=window.__game
      const {world,player,cam}=game, places=world.islandPlaces
      const before=JSON.stringify(save.data.islands), xp=save.data.xp
      const activityStation=world.stations.find(s=>s.activity===activity)
      if(!activityStation||game.target(player.position).labelKey!=='station.'+activity)throw new Error('selected station missing from hub route')
      // Isolated complete save to verify eligibility for every real station without scoring.
      save.update({islands:Object.fromEntries(places.map(place=>[place.id,{done:true,shields:[],letters:[],quizBest:0,decisions:place.decisions.map(d=>d.id)}]))})
      game.restore()
      const fixture=JSON.stringify(save.data.islands)
      for(const station of world.stations) {
        if(station.kind==='activity'&&station.theme!==theme)continue
        const id=station.kind==='boss'?'boss':station.kind==='activity'?'activity-'+station.activity:'island-'+station.island+'-'+station.kind
        if(!game.trackStation(id))throw new Error('eligible station route rejected '+id)
        const center=station.island>=0?player.position.clone().set(places[station.island].x,places[station.island].top+1,places[station.island].z):world.spawn
        const target=game.target(center)
        if(!target||target.pos.distanceTo(station.pos)>1e-5)throw new Error('incorrect station route '+id)
      }
      game.trackStation('activity-'+activity)
      let samples=0, rendered=0
      for(const [index,place] of places.entries()) {
        const dir=world.spawn.clone().set(place.x,0,place.z).normalize()
        const from=dir.clone().multiplyScalar(14.4), to=dir.clone().multiplyScalar(Math.hypot(place.x,place.z)-place.r+0.6).setY(place.top)
        const length=Math.hypot(to.x-from.x,to.z-from.z)
        for(const fraction of [.85,.5,.25,.65/length]){
          const point=from.clone().lerp(to,fraction).add(world.spawn.clone().set(0,1.2,0))
          const target=game.target(point)
          if(target.kind!=='hub'||target.island!==index||target.pos.distanceTo(from)>1e-5||target.pos.clone().sub(point).dot(dir)>=0)throw new Error('wrong backward route '+index+'/'+fraction)
          samples++
        }
        // Real renderer and marker, not only a pure route result; force a safe test fixture position.
        const position=from.clone().lerp(to,.65/length).setY(.65/length*place.top+1.2)
        player.teleport(position);cam.reset(position)
        game.render(1,0)
        const marker=game.beacon.root, c=game.compass()
        if(!marker.visible||Math.hypot(marker.position.x-from.x,marker.position.z-from.z)>1e-5||c.kind!=='hub'||c.island!==index)throw new Error('rendered beacon mismatch '+index)
        rendered++
        const hub=from.clone().addScaledVector(dir,-.2).setY(1.2)
        if(game.target(hub).pos.distanceTo(activityStation.pos)>1e-5)throw new Error('plaza handoff mismatch '+index)
      }
      // Trigger the real rescue branch with one synthetic fall; no scoring fixture is altered.
      player.safe.copy(world.spawn)
      player.teleport(world.spawn.clone().setY(-20))
      game.step(1/60)
      const rescued=player.position.distanceTo(world.spawn)<.05&&input.move.x===0&&input.move.y===0
      return {samples,rendered,rescued,untouched:JSON.stringify(save.data.islands)===fixture&&save.data.xp===xp,original:before!==fixture}
    },{activity,theme})
    assert(check.samples===36&&check.rendered===9&&check.rescued&&check.untouched&&check.original,theme+': acceptance '+JSON.stringify(check))
    const notice=p.locator('.toast-rescue')
    await notice.waitFor({state:'visible'})
    const msg=await notice.innerText()
    assert(msg.includes(locale==='ar'?'مكان آمن':'safe again')&&msg.includes(locale==='ar'?'البوصلة':'compass'),theme+': bad localized orientation '+msg)
    assert(await notice.locator('..').getAttribute('role')==='status',theme+': rescue feedback lacks live region')
    assert(!errors.length,errors.join('; '))
    console.log(theme+'/'+locale+': all 24 stations match map, guarded station routing, 36 backward samples, 9 rendered return beacons, localized rescue, unchanged scoring')
    await ctx.close()
  }
}finally{await browser?.close();server.kill('SIGTERM')}
