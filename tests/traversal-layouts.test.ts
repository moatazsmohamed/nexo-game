import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { initPhysics, Physics } from '../src/engine/physics'
import { World, bridgeEnds, HUB } from '../src/game/world'
import { LAYOUTS, type LayoutId } from '../src/game/layouts'
import { Player, type PlayerIntent } from '../src/game/player'
import { CONFIG } from '../src/game/config'
const still: PlayerIntent = {moveX:0,moveY:0,sprint:false,jumpPressed:false,jumpHeld:false,dashPressed:false}
const point = (a:number,r:number) => new THREE.Vector3(Math.cos(a)*r,0,Math.sin(a)*r)
describe('continuous actual player traversal', () => {
  it.each(Object.keys(LAYOUTS) as LayoutId[])('%s: all unlocked bridges out and back on real physics', async layout => {
    await initPhysics()
    const physics = new Physics(CONFIG.player.gravity)
    const world = new World(physics,256,layout)
    const player = new Player(physics,world.spawn,[])
    try {
      // Fresh isolated progression fixture only: remove the actual gates, never reposition the player.
      world.islandPlaces.forEach((_,i)=>world.setLocked(i,false))
      const tick=(intent:PlayerIntent=still)=>{
        const before=player.position
        player.step(1/60,intent,0,[]);physics.step(1/60)
        const after=player.position
        expect(after.y).toBeGreaterThan(-0.2)
        expect(after.distanceTo(before)).toBeLessThan(0.4)
      }
      for(let i=0;i<35;i++)tick()
      const walk=(goal:THREE.Vector3)=>{
        for(let i=0;i<1200;i++) {
          const p=player.position
          const d=new THREE.Vector3(goal.x-p.x,0,goal.z-p.z)
          const dist=d.length()
          if(dist<0.12){for(let j=0;j<30;j++)tick();return}
          d.multiplyScalar(Math.min(1,dist/0.8)/dist)
          tick({...still,moveX:d.x,moveY:-d.z})
        }
        throw Error('blocked target '+goal.toArray()+' from '+player.position.toArray())
      }
      let a=Math.PI/2
      walk(point(a,5.2))
      for(const [index,isl] of world.islandPlaces.entries()){
        const next=Math.atan2(isl.z,isl.x)
        let delta=Math.atan2(Math.sin(next-a),Math.cos(next-a))
        const steps=Math.ceil(Math.abs(delta)/0.22)
        for(let k=1;k<=steps;k++)walk(point(a+delta*k/steps,5.2))
        a=next
        const {from,to}=bridgeEnds(isl)
        walk(from)
        const midpoint=from.clone().lerp(to,.5)
        walk(midpoint)
        const dir=new THREE.Vector3(isl.x,0,isl.z).normalize()
        const arrival=to.clone().addScaledVector(dir,2.3)
        walk(arrival)
        expect(world.islandAt(player.position)).toBe(index)
        expect(player.grounded).toBe(true)
        expect(Math.hypot(player.position.x-isl.x,player.position.z-isl.z)).toBeLessThan(isl.r-1)
        expect(player.position.y).toBeCloseTo(isl.top+CONFIG.player.radius+CONFIG.player.halfHeight+0.02,0)
        walk(to);walk(midpoint);walk(from);walk(point(a,5.2))
        expect(Math.hypot(player.position.x,player.position.z)).toBeLessThan(HUB.r-2)
        expect(player.grounded).toBe(true)
      }
    }finally{physics.dispose()}
  },120000)
})
