import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Owl } from '../src/game/characters'
import { COMPANIONS } from '../src/game/companions'

const target = new THREE.Vector3(2, 1, -3)
const node = (owl: Owl, name: string) => {
  const object = owl.root.getObjectByName(name)
  expect(object, name).toBeDefined()
  return object!
}
const forwardDot = (owl: Owl, targetPoint: THREE.Vector3) => {
  const head = node(owl, 'owl-head')
  const position = new THREE.Vector3()
  const quaternion = new THREE.Quaternion()
  head.getWorldPosition(position)
  head.getWorldQuaternion(quaternion)
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion)
  return forward.dot(targetPoint.clone().sub(position).normalize())
}
const tick = (owl: Owl, seconds: number, reducedMotion = false, flying = true) => {
  for (let i = 0; i < Math.round(seconds * 60); i += 1) owl.update(1 / 60, target, 0, reducedMotion, flying)
}

describe('owl reactions and attention', () => {
  it('lets fall interrupt jump, while repeated success celebrations are cooled down', () => {
    const owl = new Owl()
    owl.snap(target)
    owl.react('jump')
    tick(owl, 0.16)
    const jumpWing = node(owl, 'owl-wing-left').rotation.z
    owl.react('fall')
    tick(owl, 0.12)
    const fallWing = node(owl, 'owl-wing-left').rotation.z
    expect(owl.root.userData.owlReaction).toBe('fall')
    expect(fallWing).not.toBeCloseTo(jumpWing, 5)

    owl.dispose()
    const successOwl = new Owl()
    successOwl.snap(target)
    successOwl.react('success')
    tick(successOwl, 0.12)
    const firstSuccess = node(successOwl, 'owl-eye-left').scale.y
    successOwl.react('success')
    tick(successOwl, 0.12)
    expect(node(successOwl, 'owl-eye-left').scale.y).toBeGreaterThan(firstSuccess)
    successOwl.dispose()
  })

  it('crossfades a live success pose when fall takes priority', () => {
    const owl = new Owl()
    owl.snap(target)
    owl.react('success')
    tick(owl, 0.28)
    const before = node(owl, 'owl-wing-left').rotation.z
    owl.react('fall')
    owl.update(1 / 60, target, 0, false)
    const after = node(owl, 'owl-wing-left').rotation.z
    expect(owl.root.userData.owlReaction).toBe('fall')
    expect(Math.abs(after - before)).toBeLessThan(0.16)
    owl.dispose()
  })

  it('looks toward a nearby station with bounded head angles and smoothly releases attention', () => {
    const owl = new Owl()
    owl.snap(target, 0, false)
    const head = node(owl, 'owl-head')
    const station = target.clone().add(new THREE.Vector3(4, 2, 1))
    const beforeDot = forwardDot(owl, station)
    owl.setAttention(station)
    tick(owl, 0.8, false, false)
    expect(forwardDot(owl, station)).toBeGreaterThan(beforeDot + 0.2)
    expect(head.rotation.y).toBeLessThan(-0.05)
    expect(Math.abs(head.rotation.y)).toBeLessThanOrEqual(0.59)
    expect(Math.abs(head.rotation.x)).toBeLessThanOrEqual(0.37)

    const heldYaw = head.rotation.y
    owl.setAttention(null)
    owl.update(1 / 60, target, 0, false, false)
    expect(Math.abs(head.rotation.y)).toBeLessThan(Math.abs(heldYaw))
    tick(owl, 1.2, false, false)
    expect(Math.abs(head.rotation.y)).toBeLessThan(0.12)
    owl.dispose()

    const turned = new Owl()
    const facing = 0.9
    turned.snap(target, facing, false)
    const rotatedRight = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), facing)
    const rotatedStation = target.clone().add(rotatedRight.multiplyScalar(3))
    const rotatedBefore = forwardDot(turned, rotatedStation)
    turned.setAttention(rotatedStation)
    for (let i = 0; i < 48; i += 1) turned.update(1 / 60, target, facing, false, false)
    expect(forwardDot(turned, rotatedStation)).toBeGreaterThan(rotatedBefore + 0.2)
    turned.dispose()
  })

  it('keeps reaction motion quiet under reduced motion while still allowing attention', () => {
    const owl = new Owl()
    owl.snap(target)
    owl.setAttention(target.clone().add(new THREE.Vector3(3, 1, 0)))
    owl.react('success')
    tick(owl, 0.25, true)
    const rig = node(owl, 'owl-rig')
    const wing = node(owl, 'owl-wing-left').rotation.clone()
    const eye = node(owl, 'owl-eye-left').scale.y
    expect(rig.position.x).toBe(0)
    expect(rig.position.z).toBe(0)
    expect(rig.position.y).toBe(0)
    expect(Math.abs(node(owl, 'owl-head').rotation.y)).toBeLessThan(0.59)
    expect(eye).toBeLessThan(1)
    tick(owl, 0.8, true)
    expect(node(owl, 'owl-wing-left').rotation.equals(wing)).toBe(true)
    owl.dispose()
  })

  it('keeps all twelve procedural companions in place through reactions and expiration', () => {
    expect(COMPANIONS).toHaveLength(12)
    for (const companion of COMPANIONS) {
      const owl = new Owl(companion.id)
      owl.snap(target, 0.4, false)
      owl.setAttention(target.clone().add(new THREE.Vector3(-2, 1, 2)))
      owl.react('land')
      tick(owl, 0.2, false, false)
      const rig = node(owl, 'owl-rig')
      expect(rig.position.x).toBe(0)
      expect(rig.position.z).toBe(0)
      expect(Math.abs(rig.position.y)).toBeLessThan(0.04)
      tick(owl, 1.2, false, false)
      expect(owl.root.userData.owlReaction).toBe('none')
      expect(rig.position.x).toBe(0)
      expect(rig.position.z).toBe(0)
      owl.dispose()
    }
  })

  it('clears stale attention and reactions on snap without disturbing travel phase', () => {
    const owl = new Owl()
    owl.snap(target)
    tick(owl, 0.4)
    owl.setAttention(target.clone().add(new THREE.Vector3(3, 2, 0)))
    owl.react('success')
    tick(owl, 0.16)
    const phase = owl.root.userData.flapPhase
    owl.snap(new THREE.Vector3(-6, 2, 9), -0.7, false)
    expect(owl.root.userData.owlReaction).toBe('none')
    expect(owl.root.position.toArray()).toEqual([-6, 2, 9])
    expect(owl.root.userData.flapPhase).toBe(phase)
    expect(node(owl, 'owl-head').rotation.toArray()).toEqual([0, 0, 0, 'XYZ'])
    owl.react('fall')
    tick(owl, 0.1, false, false)
    expect(owl.root.userData.owlReaction).toBe('fall')
    owl.dispose()
  })
})
