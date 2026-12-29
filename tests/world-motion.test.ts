import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { World } from '../src/game/world'

describe('scenery motion invariant across world layouts', () => {
  it('freezes decorations without preventing light tracking; restores ordinary motion', () => {
    const cloud = new THREE.Object3D(), spinner = new THREE.Object3D(), barrier = new THREE.Object3D()
    cloud.userData.speed = 2; spinner.userData.spin = 1; barrier.add(new THREE.Object3D())
    const sun = { position: new THREE.Vector3(), target: {position:new THREE.Vector3()} }
    const world = {time:0,clouds:[cloud],spinners:[spinner],barriers:[{mesh:barrier}],sun}
    const focus = new THREE.Vector3(1,2,3)
    World.prototype.update.call(world as unknown as World,.2,focus,true)
    expect(cloud.position.x).toBe(0); expect(spinner.rotation.y).toBe(0); expect(barrier.children[0].scale.y).toBe(1); expect(sun.target.position).toEqual(focus)
    World.prototype.update.call(world as unknown as World,.2,focus,false)
    expect(cloud.position.x).toBe(.4); expect(spinner.rotation.y).toBe(.2); expect(barrier.children[0].scale.y).not.toBe(1)
    World.prototype.update.call(world as unknown as World,.2,focus,true)
    expect(cloud.position.x).toBe(.4); expect(spinner.rotation.y).toBe(.2); expect(barrier.children[0].scale.y).toBe(1)
  })
})
