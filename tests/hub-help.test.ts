import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Game } from '../src/game/game'
import { CONFIG } from '../src/game/config'

describe('stationary hub help', () => {
  function fixture() {
    const g = Object.assign(Object.create(Game.prototype), {
      mode:'playing', practiceStage:null, bossPhase:false, tutorial:null, near:null, hubIdle:0,
      player:{grounded:true,velocity:{x:0,z:0},dashing:false}, input:{move:{x:0,y:0}}
    })
    const pos = new THREE.Vector3(0, CONFIG.player.radius+CONFIG.player.halfHeight, 9)
    const tick = (action=false, point=pos) => g.updateHubHelp(0.1,point,action)
    for(let i=0;i<29;i++) tick()
    expect(g.hubHelpReady).toBe(false)
    tick()
    expect(g.hubHelpReady).toBe(true)
    return {g,tick,pos}
  }
  it('hides on movement, action, airborne, station, off the hub, or higher-priority tutorial',()=>{
    for (const change of [
      (g:any)=>{g.input.move.x=1},
      (g:any)=>{g.player.velocity.z=.2},
      (g:any)=>{g.player.grounded=false},
      (g:any)=>{g.player.dashing=true},
      (g:any)=>{g.near={}},
      (g:any)=>{g.tutorial='move'},
      (g:any)=>{g.bossPhase=true},
      (g:any)=>{g.practiceStage='jump'},
      (g:any)=>{g.mode='paused'},
    ]) {
      const {g,tick}=fixture();change(g);tick();expect(g.hubHelpReady).toBe(false)
    }
    const {g,tick,pos}=fixture()
    tick(true);expect(g.hubHelpReady).toBe(false)
    for(let i=0;i<30;i++)tick()
    tick(false,pos.clone().setX(16));expect(g.hubHelpReady).toBe(false)
  })
})
