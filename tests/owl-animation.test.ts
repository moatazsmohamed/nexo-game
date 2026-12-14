import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { Owl } from '../src/game/characters'
import { COMPANIONS } from '../src/game/companions'

const target = new THREE.Vector3(2, 1, -3)
const node = (owl: Owl, name: string) => {
  const object = owl.root.getObjectByName(name)
  expect(object, name).toBeDefined()
  return object!
}
const tick = (owl: Owl, seconds: number, flying = true, reduced = false) => {
  for (let i = 0; i < Math.round(seconds * 60); i += 1) owl.update(1 / 60, target, 0, reduced, flying)
}

describe('articulated companion animation', () => {
  it('gives every owl companion two wide articulated wings, feathers, head, tail and feet', () => {
    // The robot is a machine on the same rig, so the owl anatomy checks skip it.
    for (const companion of COMPANIONS.filter(c => c.id !== 'robot')) {
      const owl = new Owl(companion.id)
      const left = node(owl, 'owl-wing-left')
      const right = node(owl, 'owl-wing-right')
      expect(node(owl, 'owl-wingtip-left').parent).toBe(left)
      expect(node(owl, 'owl-wingtip-right').parent).toBe(right)
      node(owl, 'owl-head')
      node(owl, 'owl-tail')
      node(owl, 'owl-foot-left')
      node(owl, 'owl-foot-right')
      let feathers = 0
      owl.root.traverse(object => { if (object.name === 'owl-primary-feather') feathers += 1 })
      expect(feathers).toBe(8)
      const box = new THREE.Box3().setFromObject(owl.root)
      expect(box.max.x - box.min.x).toBeGreaterThan(1.45)
      owl.dispose()
    }
  })

  it('builds the robot companion as a robot, not an owl', () => {
    const owl = new Owl('robot')
    const names: string[] = []
    owl.root.traverse(object => { if (object.name) names.push(object.name) })
    expect(names).toContain('robot-shell')
    expect(names).toContain('robot-visor')
    expect(names).toContain('robot-antenna-tip')
    expect(names).not.toContain('owl-wing-left')
    expect(names).not.toContain('owl-tail')
    owl.dispose()
  })
  it('mirrors strokes, bends wing tips with a delay, and keeps the visual horizontal root pinned', () => {
    const owl = new Owl()
    owl.snap(target)
    const left = node(owl, 'owl-wing-left')
    const right = node(owl, 'owl-wing-right')
    const tip = node(owl, 'owl-wingtip-left')
    const values = new Set<number>()
    for (let i = 0; i < 120; i += 1) {
      owl.update(1 / 60, target, 0, false)
      expect(left.rotation.z).toBeCloseTo(-right.rotation.z, 12)
      values.add(Math.round(left.rotation.z * 100))
      const rig = node(owl, 'owl-rig')
      expect(rig.position.x).toBe(0)
      expect(rig.position.z).toBe(0)
      expect(Math.abs(rig.position.y)).toBeLessThan(0.04)
    }
    expect(values.size).toBeGreaterThan(40)
    expect(Math.abs(tip.rotation.z - left.rotation.z)).toBeGreaterThan(0.01)
    owl.dispose()
  })
  it('perches exactly on the supplied shoulder anchor without adding a flight offset', () => {
    const owl = new Owl()
    owl.snap(target, 0, false)
    tick(owl, 1, false)
    expect(owl.root.position.distanceTo(target)).toBeLessThan(1e-10)
    expect(owl.root.userData.flightState).toBe('perched')
    expect(Math.abs(node(owl, 'owl-wing-left').rotation.y)).toBeGreaterThan(1)
    expect(node(owl, 'owl-foot-left').rotation.x).toBeCloseTo(0, 8)
    const moved = target.clone().add(new THREE.Vector3(1, 0.4, 0))
    owl.update(1 / 60, moved, 0.5, false, false)
    expect(owl.root.position.distanceTo(moved)).toBeLessThan(1e-10)
    owl.dispose()
  })
  it('opens and folds progressively rather than snapping between perch and flight', () => {
    const owl = new Owl()
    owl.snap(target, 0, false)
    const wing = node(owl, 'owl-wing-left')
    const old = wing.rotation.y
    const position = owl.root.position.clone()
    owl.update(1 / 60, target, 0, false, true)
    expect(Math.abs(wing.rotation.y - old)).toBeGreaterThan(0)
    expect(Math.abs(wing.rotation.y - old)).toBeLessThan(0.3)
    expect(owl.root.position.distanceTo(position)).toBeLessThan(0.3)
    tick(owl, 2)
    expect(Math.abs(wing.rotation.y)).toBeLessThan(0.2)
    tick(owl, 2, false)
    expect(Math.abs(wing.rotation.y)).toBeGreaterThan(1)
    owl.dispose()
  })
  it('preserves position and flap phase across companion changes and reuses unchanged models', () => {
    const owl = new Owl()
    owl.snap(target)
    tick(owl, 0.4)
    const first = node(owl, 'owl-wing-left')
    const phase = owl.root.userData.flapPhase
    const z = first.rotation.z
    const position = owl.root.position.clone()
    owl.setCompanion('rafeeq')
    expect(node(owl, 'owl-wing-left')).toBe(first)
    owl.setCompanion('sahra')
    expect(node(owl, 'owl-wing-left')).not.toBe(first)
    expect(node(owl, 'owl-wing-left').rotation.z).toBeCloseTo(z, 10)
    expect(owl.root.userData.flapPhase).toBe(phase)
    expect(owl.root.position.distanceTo(position)).toBe(0)
    owl.dispose()
  })
  it('keeps reduced-motion wing, eye and body poses quiet while following still works', () => {
    const owl = new Owl()
    owl.snap(target)
    tick(owl, 1, true, true)
    const wing = node(owl, 'owl-wing-left').rotation.clone()
    const rig = node(owl, 'owl-rig')
    tick(owl, 1, true, true)
    expect(node(owl, 'owl-wing-left').rotation.equals(wing)).toBe(true)
    expect(rig.position.lengthSq()).toBe(0)
    expect(node(owl, 'owl-eye-left').scale.y).toBe(1)
    const before = owl.root.position.clone()
    owl.update(1 / 60, target.clone().add(new THREE.Vector3(2, 0, 0)), 0, true)
    expect(owl.root.position.distanceTo(before)).toBeGreaterThan(0)
    owl.dispose()
  })
  it('is frame-rate stable at 30 and 120fps and wraps wing loops without pose jumps', () => {
    const owls = [new Owl(), new Owl()]
    for (const [index, fps] of [30, 120].entries()) {
      const owl = owls[index]
      owl.snap(target)
      for (let i = 0; i < fps * 2; i += 1) owl.update(1 / fps, target, 0, false)
    }
    expect(node(owls[0], 'owl-wing-left').rotation.z).toBeCloseTo(node(owls[1], 'owl-wing-left').rotation.z, 9)
    let previous = node(owls[0], 'owl-wing-left').rotation.z
    for (let i = 0; i < 600; i += 1) {
      owls[0].update(1 / 120, target, 0, false)
      const now = node(owls[0], 'owl-wing-left').rotation.z
      expect(Math.abs(now - previous)).toBeLessThan(0.14)
      previous = now
    }
    owls.forEach(owl => owl.dispose())
  })
  it('faces real flight travel, retains stopped heading, and snaps safely after teleport', () => {
    const owl = new Owl()
    owl.snap(target)
    for (let i = 1; i <= 120; i += 1) owl.update(1 / 60, target.clone().add(new THREE.Vector3(i / 20, 0, 0)), 0, false)
    expect(Math.sin(owl.root.rotation.y)).toBeLessThan(-0.9)
    const far = new THREE.Vector3(-100, 10, 300)
    owl.snap(far, 2.9)
    const heading = owl.root.rotation.y
    owl.update(1 / 60, far, -2.9, false)
    // A small change of desired side offset must not turn a stationary bird around.
    expect(Math.abs(owl.root.rotation.y - heading)).toBeLessThan(0.5)
    expect(owl.root.position.distanceTo(far)).toBeLessThan(2)
    owl.dispose()
  })
  it('handles abnormal frame times and disposes each shared geometry/material exactly once', () => {
    const owl = new Owl()
    for (const dt of [NaN, Infinity, -1, 0, 600, 1 / 60]) owl.update(dt, target, NaN, false)
    const resources = new Set<{ dispose(): void }>()
    owl.root.traverse(object => {
      for (const number of [...object.position.toArray(), ...object.rotation.toArray().slice(0, 3)]) expect(Number.isFinite(number)).toBe(true)
      if (object instanceof THREE.Mesh) {
        resources.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) resources.add(material)
      }
    })
    const spies = [...resources].map(resource => vi.spyOn(resource, 'dispose'))
    owl.dispose()
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1)
    owl.dispose()
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1)
  })
})
