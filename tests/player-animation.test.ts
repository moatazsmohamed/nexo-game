import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics } from '../src/engine/physics'
import { Player, type PlayerIntent } from '../src/game/player'

let physics: Physics
let player: Player
const neutral: PlayerIntent = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, dashPressed: false }
const walking: PlayerIntent = { ...neutral, moveX: 1 }

beforeEach(async () => {
  await initPhysics()
  physics = new Physics()
  player = new Player(physics, new THREE.Vector3(0, 2, 0), [])
})

afterEach(() => physics.dispose())

function animate(seconds = 1 / 60, time = 0, reducedMotion = false): void {
  player.animate(seconds, time, false, null, reducedMotion)
}

function visualRoot(): THREE.Object3D {
  return player.root.children[0]
}

function stepAndAnimate(intent: PlayerIntent, time: number): void {
  player.grounded = true
  player.step(1 / 60, intent, 0, [])
  // The test has no floor; keep the cosmetic state grounded while exercising the resolved move.
  player.grounded = true
  animate(1 / 60, time)
}

describe('articulated player animation', () => {
  it('exposes stable named joints and alternates arms and legs from resolved travel', () => {
    for (const name of ['body', 'head', 'arm-left', 'arm-right', 'forearm-left', 'forearm-right', 'thigh-left', 'thigh-right', 'shin-left', 'shin-right', 'feet-left', 'feet-right']) {
      const joint = player.root.getObjectByName(name)
      expect(joint, name).toBeTruthy()
      expect(joint?.userData.joint).toBeTruthy()
    }

    let alternatingFrame = false
    for (let i = 0; i < 70; i += 1) {
      stepAndAnimate(walking, i / 60)
      const leftArm = player.root.getObjectByName('arm-left')!
      const rightArm = player.root.getObjectByName('arm-right')!
      const leftThigh = player.root.getObjectByName('thigh-left')!
      const rightThigh = player.root.getObjectByName('thigh-right')!
      if (Math.abs(leftArm.rotation.x) > 0.02 && Math.abs(leftThigh.rotation.x) > 0.02) {
        alternatingFrame = leftArm.rotation.x * rightArm.rotation.x < 0 && leftThigh.rotation.x * rightThigh.rotation.x < 0
        if (alternatingFrame) break
      }
    }
    expect(alternatingFrame).toBe(true)
  })

  it('folds knees backward rather than hyperextending them toward the toes', () => {
    let bent = false
    for (let i = 0; i < 120; i += 1) {
      stepAndAnimate({ ...walking, sprint: true }, i / 60)
      for (const side of ['left', 'right']) {
        const knee = player.root.getObjectByName(`shin-${side}`)!
        expect(knee.rotation.x).toBeLessThanOrEqual(0)
        if (knee.rotation.x < -0.04) bent = true
      }
    }
    expect(bent).toBe(true)
  })

  it('keeps neutral soles aligned with the capsule bottom', () => {
    player.grounded = true
    animate(0, 0)
    player.root.updateMatrixWorld(true)
    const feet = player.root.getObjectByName('feet-left')!
    const bounds = new THREE.Box3().setFromObject(feet)
    expect(bounds.min.y - player.root.position.y).toBeCloseTo(-0.92, 2)
  })

  it('keeps the scarf at the neck and the light on the chest after reparenting the body', () => {
    player.root.updateMatrixWorld(true)
    const point = new THREE.Vector3()
    player.root.getObjectByName('scarf')!.getWorldPosition(point)
    expect(point.y - player.root.position.y).toBeCloseTo(0.06, 8)
    player.root.getObjectByName('chest-glow')!.getWorldPosition(point)
    expect(point.y - player.root.position.y).toBeCloseTo(-0.18, 8)
  })

  it('does not run in place from retained velocity when resolved movement is idle', () => {
    player.grounded = true
    for (let i = 0; i < 20; i += 1) animate(1 / 60, i / 60)
    const arm = player.root.getObjectByName('arm-left')!
    const leg = player.root.getObjectByName('thigh-left')!

    player.velocity.set(100, 0, 0)
    for (let i = 0; i < 20; i += 1) animate(1 / 60, 1 + i / 60)

    expect(Math.abs(arm.rotation.x)).toBeLessThan(0.002)
    expect(Math.abs(leg.rotation.x)).toBeLessThan(0.002)
  })

  it('decays a stale fixed-step gait while render continues during a pause', () => {
    stepAndAnimate(walking, 0)
    const arm = player.root.getObjectByName('arm-left')!
    const leg = player.root.getObjectByName('thigh-left')!
    for (let i = 0; i < 90; i += 1) animate(1 / 60, 1 + i / 60)
    expect(Math.abs(arm.rotation.x)).toBeLessThan(0.01)
    expect(Math.abs(leg.rotation.x)).toBeLessThan(0.01)
  })

  it('keeps start/stop and airborne transitions finite and continuous', () => {
    for (let i = 0; i < 30; i += 1) stepAndAnimate(walking, i / 60)
    let previous = player.root.getObjectByName('arm-left')!.rotation.x
    player.grounded = false
    player.velocity.y = 8
    for (let i = 0; i < 30; i += 1) {
      animate(1 / 60, 1 + i / 60)
      const current = player.root.getObjectByName('arm-left')!.rotation.x
      expect(Number.isFinite(current)).toBe(true)
      expect(Math.abs(current - previous)).toBeLessThan(0.35)
      previous = current
    }
    player.grounded = true
    for (let i = 0; i < 30; i += 1) {
      animate(1 / 60, 2 + i / 60)
      const current = player.root.getObjectByName('arm-left')!.rotation.x
      expect(Math.abs(current - previous)).toBeLessThan(0.35)
      previous = current
    }
  })

  it('clamps abnormal frame time and keeps the visual tree finite', () => {
    player.grounded = true
    player.animate(Number.NaN, Number.POSITIVE_INFINITY, false, null)
    player.animate(Number.POSITIVE_INFINITY, Number.NaN, false, null)
    player.animate(10_000, 10_000, false, null)
    player.root.traverse(object => {
      expect(Number.isFinite(object.position.x)).toBe(true)
      expect(Number.isFinite(object.position.y)).toBe(true)
      expect(Number.isFinite(object.position.z)).toBe(true)
      expect(Number.isFinite(object.rotation.x)).toBe(true)
      expect(Number.isFinite(object.rotation.y)).toBe(true)
      expect(Number.isFinite(object.rotation.z)).toBe(true)
      expect(Number.isFinite(object.scale.x)).toBe(true)
      expect(Number.isFinite(object.scale.y)).toBe(true)
      expect(Number.isFinite(object.scale.z)).toBe(true)
    })
  })

  it('quietens idle and secondary motion in reduced-motion mode', () => {
    player.grounded = true
    for (let i = 0; i < 30; i += 1) animate(1 / 60, i / 60, true)
    const model = visualRoot()
    const scarf = player.root.getObjectByName('scarf')!
    const ponytail = player.root.getObjectByName('ponytail')
    expect(model.position.x).toBe(0)
    expect(model.position.z).toBe(0)
    expect(model.position.y).toBe(0)
    expect(scarf.rotation.x).toBeCloseTo(0, 4)
    if (ponytail) expect(ponytail.rotation.x).toBeCloseTo(0, 4)
  })

  it('reuses the same hero model and resets a replacement rig without local drift', () => {
    const model = visualRoot()
    player.animate(1 / 60, 1, false, null)
    player.setHero('boy')
    expect(visualRoot()).toBe(model)
    player.setHero('girl')
    expect(visualRoot()).toBe(model)
    expect(model.position.x).toBe(0)
    expect(model.position.z).toBe(0)
    expect(model.rotation.x).toBe(0)
    expect(model.rotation.y).toBe(0)
    expect(model.rotation.z).toBe(0)
    expect(player.root.getObjectByName('ponytail')).toBeTruthy()
  })
})
