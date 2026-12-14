import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { FollowCamera } from '../src/game/camera'
import { CONFIG } from '../src/game/config'

let physics: Physics
let player: RAPIER.Collider
let camera: FollowCamera
const target = new THREE.Vector3(0, 0, 0)
const look = { x: 0, y: 0 }
const focusY = CONFIG.camera.height * 0.45

beforeEach(async () => {
  await initPhysics()
  physics = new Physics(0)
  player = physics.world.createCollider(RAPIER.ColliderDesc.ball(0.42).setTranslation(0, 0, 0))
  camera = new FollowCamera(physics, player)
  camera.pitch = 0
  camera.reset(target, 0)
})

afterEach(() => physics.dispose())

function wall(center: THREE.Vector3, size: THREE.Vector3): RAPIER.Collider {
  return physics.addStaticBox(center, size)
}

describe('FollowCamera collision protection', () => {
  it('catches an offset wall edge that the centre ray misses', () => {
    const clearZ = camera.camera.position.z
    // The centre ray is x=0; this narrow column is only intersected by the positive-right sweep ray.
    wall(new THREE.Vector3(0.4, focusY, 3.5), new THREE.Vector3(0.3, 2, 0.3))
    physics.step(1 / 60)

    camera.update(target, look, 1 / 60)

    expect(camera.camera.position.z).toBeLessThan(clearZ - 1)
    expect(camera.camera.position.z).toBeLessThan(3.5 - 0.15)
  })

  it('keeps the camera before a close wall instead of applying a large global minimum', () => {
    wall(new THREE.Vector3(0, focusY, 0.3), new THREE.Vector3(2, 2, 0.2))
    physics.step(1 / 60)

    camera.update(target, look, 1 / 60)

    // The wall begins at z=0.2; the camera stays on the player side of it.
    expect(camera.camera.position.z).toBeGreaterThanOrEqual(0.02)
    expect(camera.camera.position.z).toBeLessThan(0.2)
  })

  it('ignores sensors while still stopping at the first solid obstacle', () => {
    const sensor = physics.world.createCollider(
      RAPIER.ColliderDesc.ball(0.7).setTranslation(0, focusY, 1).setSensor(true),
    )
    wall(new THREE.Vector3(0, focusY, 3.5), new THREE.Vector3(2, 2, 0.3))
    physics.step(1 / 60)

    camera.update(target, look, 1 / 60)

    expect(sensor.isSensor()).toBe(true)
    expect(camera.camera.position.z).toBeGreaterThan(2.8)
    expect(camera.camera.position.z).toBeLessThan(3.5)
  })

  it('excludes the player collider from the sweep', () => {
    // A player-sized solid collider around the focus must not collapse the boom.
    player.setTranslation({ x: 0, y: focusY, z: 0 })
    physics.step(1 / 60)
    camera.update(target, look, 1 / 60)
    expect(camera.camera.position.z).toBeCloseTo(CONFIG.camera.distance, 5)
  })

  it('recovers outward smoothly after an obstruction is removed', () => {
    const obstacle = wall(new THREE.Vector3(0, focusY, 3), new THREE.Vector3(2, 2, 0.3))
    physics.step(1 / 60)
    camera.update(target, look, 1 / 60)
    const blocked = camera.camera.position.z
    physics.world.removeCollider(obstacle, false)
    physics.step(1 / 60)

    camera.update(target, look, 1 / 60)
    const recovering = camera.camera.position.z
    expect(recovering).toBeGreaterThan(blocked)
    expect(recovering).toBeLessThan(CONFIG.camera.distance)

    for (let i = 0; i < 120; i += 1) camera.update(target, look, 1 / 60)
    expect(camera.camera.position.z).toBeCloseTo(CONFIG.camera.distance, 2)
  })

  it('does not let shake move a blocked camera through the wall', () => {
    wall(new THREE.Vector3(0, focusY, 0.55), new THREE.Vector3(2, 2, 0.2))
    physics.step(1 / 60)
    camera.update(target, look, 1 / 60)
    const blocked = camera.camera.position.clone()

    camera.addShake(1)
    camera.update(target, look, 1 / 60)

    expect(camera.camera.position.distanceTo(blocked)).toBeCloseTo(0, 8)
    expect(camera.camera.position.z).toBeLessThan(0.45)
  })
})

describe('FollowCamera framing and safety', () => {
  it('raises the portrait aim slightly without changing the tuned boom distance', () => {
    const landscapeY = camera.camera.position.y
    camera.camera.aspect = 0.5
    camera.update(target, look, 0, true)

    expect(camera.camera.position.y).toBeGreaterThan(landscapeY)
    expect(camera.camera.position.z).toBeCloseTo(CONFIG.camera.distance, 5)
  })

  it('keeps finite camera state for invalid look, target, and frame time input', () => {
    camera.update(
      new THREE.Vector3(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
      { x: Number.NaN, y: Number.POSITIVE_INFINITY },
      Number.POSITIVE_INFINITY,
    )
    camera.update(target, { x: Number.NEGATIVE_INFINITY, y: Number.NaN }, Number.NaN)

    expect(Number.isFinite(camera.yaw)).toBe(true)
    expect(Number.isFinite(camera.pitch)).toBe(true)
    expect(camera.camera.position.toArray().every(Number.isFinite)).toBe(true)
    expect(camera.camera.matrixWorld.elements.every(Number.isFinite)).toBe(true)
  })

  it('suppresses pending shake completely in reduced-motion mode', () => {
    camera.addShake(1)
    camera.update(target, look, 1 / 60, false, true)
    const quiet = camera.camera.position.clone()
    camera.update(target, look, 1 / 60, false, true)

    expect(camera.camera.position.distanceTo(quiet)).toBeCloseTo(0, 8)
  })
})
