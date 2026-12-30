import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { ObjectiveBeacon } from '../src/game/objective-beacon'

const target = (x = 3, y = 1, z = -4, kind = 'decision') => ({ pos: new THREE.Vector3(x, y, z), kind })

function resourcesOf(beacon: ObjectiveBeacon): Array<{ dispose(): void }> {
  const resources = new Set<{ dispose(): void }>()
  beacon.root.traverse(object => {
    if (object instanceof THREE.Mesh) {
      resources.add(object.geometry)
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) resources.add(material)
    }
  })
  return [...resources]
}

describe('ObjectiveBeacon', () => {
  it('shows valid targets, hides menus/invalid positions, and pins the root x/z exactly', () => {
    const beacon = new ObjectiveBeacon()
    const camera = new THREE.PerspectiveCamera()
    expect(beacon.root.visible).toBe(false)

    beacon.update(target(12.5, 2.25, -9.75), camera, 1 / 60, false)
    expect(beacon.root.visible).toBe(true)
    expect(beacon.root.position.x).toBe(12.5)
    expect(beacon.root.position.z).toBe(-9.75)
    expect(Number.isFinite(beacon.root.position.y)).toBe(true)

    beacon.update(null, camera, 1 / 60, false)
    expect(beacon.root.visible).toBe(false)
    beacon.update({ pos: new THREE.Vector3(Number.NaN, 2, 1), kind: 'quiz' }, camera, 1 / 60, false)
    expect(beacon.root.visible).toBe(false)
    beacon.update({ pos: new THREE.Vector3(100, 2, 0), kind: 'quiz' }, camera, 1 / 60, false)
    expect(beacon.root.visible).toBe(false)
    beacon.dispose()
  })

  it('keeps bob and pulse still when reduced motion is enabled', () => {
    const beacon = new ObjectiveBeacon()
    const camera = new THREE.PerspectiveCamera()
    const waypoint = target(2, 4, -2, 'activity')

    beacon.update(waypoint, camera, 0.5, true)
    const position = beacon.root.position.clone()
    const scale = beacon.root.children[0].scale.clone()
    beacon.update(waypoint, camera, 0.5, true)

    expect(beacon.root.position.x).toBe(2)
    expect(beacon.root.position.z).toBe(-2)
    expect(beacon.root.position.y).toBe(4.12)
    expect(beacon.root.position.equals(position)).toBe(true)
    expect(beacon.root.children[0].scale.equals(scale)).toBe(true)
    expect(beacon.root.children[0].scale.x).toBe(1)
    beacon.dispose()
  })

  it('clamps abnormal frame times without putting transforms out of bounds', () => {
    const beacon = new ObjectiveBeacon()
    const camera = new THREE.PerspectiveCamera()
    const waypoint = target()
    for (const seconds of [Number.NaN, Number.POSITIVE_INFINITY, -1, 600, 1 / 60]) {
      beacon.update(waypoint, camera, seconds, false)
      expect(Number.isFinite(beacon.root.position.x)).toBe(true)
      expect(Number.isFinite(beacon.root.position.y)).toBe(true)
      expect(Number.isFinite(beacon.root.position.z)).toBe(true)
      expect(Number.isFinite(beacon.root.children[0].scale.x)).toBe(true)
    }
    beacon.dispose()
  })

  it('billboards around the chevron centre without swinging its anchor off the stem', () => {
    const beacon = new ObjectiveBeacon()
    const camera = new THREE.PerspectiveCamera()
    const waypoint = target(2, 4, -2)
    camera.rotation.set(0.8, 1.2, 0)
    beacon.update(waypoint, camera, 0, true)
    beacon.root.updateMatrixWorld(true)
    const chevron = beacon.root.getObjectByName('objective-beacon-chevron')!
    const centre = chevron.getWorldPosition(new THREE.Vector3())
    expect(centre.x).toBeCloseTo(waypoint.pos.x)
    expect(centre.z).toBeCloseTo(waypoint.pos.z)
    expect(centre.y).toBeCloseTo(waypoint.pos.y + 0.12 + 1.82)
    expect(chevron.quaternion.equals(camera.quaternion)).toBe(true)
    beacon.dispose()
  })

  it('recolors kind changes in place without rebuilding the marker', () => {
    const beacon = new ObjectiveBeacon()
    const camera = new THREE.PerspectiveCamera()
    beacon.update(target(1, 1, 1, 'decision'), camera, 0, true)
    const children = beacon.root.children[0].children.slice()
    const material = (children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
    const firstColor = material.color.getHex()

    beacon.update(target(1, 1, 1, 'boss'), camera, 0, true)
    expect(beacon.root.children[0].children).toEqual(children)
    expect((children[0] as THREE.Mesh).material).toBe(material)
    expect(material.color.getHex()).not.toBe(firstColor)
    expect(material.depthTest).toBe(true)
    expect(material.depthWrite).toBe(true)
    beacon.dispose()
  })

  it('disposes each geometry and the shared material exactly once', () => {
    const beacon = new ObjectiveBeacon()
    const resources = resourcesOf(beacon)
    const spies = resources.map(resource => vi.spyOn(resource, 'dispose'))

    beacon.dispose()
    beacon.dispose()

    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1)
  })
})

describe('unobtrusive arrival marker', () => {
  it('keeps a small static ring near the player and restores the full marker when leaving', () => {
    const beacon = new ObjectiveBeacon()
    const camera = new THREE.PerspectiveCamera()
    const waypoint = target(1, 1, 1)
    const stem = beacon.root.getObjectByName('objective-beacon-stem')!
    const arrow = beacon.root.getObjectByName('objective-beacon-chevron')!
    const ring = beacon.root.getObjectByName('objective-beacon-ring') as THREE.Mesh
    const material = ring.material as THREE.MeshStandardMaterial
    const player = waypoint.pos.clone().add(new THREE.Vector3(0.5, 0, 0))
    beacon.update(waypoint, camera, 0.1, false, player)
    const position = beacon.root.position.clone()
    expect(beacon.root.visible).toBe(true)
    expect(stem.visible).toBe(false)
    expect(arrow.visible).toBe(false)
    expect(ring.visible).toBe(true)
    expect(material.emissiveIntensity).toBe(0.2)
    expect(beacon.root.children[0].scale.x).toBe(0.7)
    beacon.update(waypoint, camera, 0.1, false, player)
    expect(beacon.root.position.equals(position)).toBe(true)
    beacon.update(waypoint, camera, 0.1, true, player)
    expect(beacon.root.position.equals(position)).toBe(true)
    beacon.update(waypoint, camera, 0.1, true, player.add(new THREE.Vector3(5,0,0)))
    expect(stem.visible).toBe(true)
    expect(arrow.visible).toBe(true)
    expect(material.emissiveIntensity).toBe(0.55)
    expect(beacon.root.children[0].scale.x).toBe(1)
    beacon.dispose()
  })
})
