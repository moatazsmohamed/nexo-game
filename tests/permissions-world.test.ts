import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { CONFIG } from '../src/game/config'
import { ISLANDS, LETTERS_PER_ISLAND, SHIELDS_PER_ISLAND } from '../src/game/content'
import { FollowCamera } from '../src/game/camera'
import { THEMES } from '../src/game/themes'
import { bridgeEnds, HUB, World } from '../src/game/world'

let physics: Physics
let world: World
const index = 8
const island = () => ISLANDS[index]
const flatDirection = (a: THREE.Vector3, b: THREE.Vector3) => b.clone().sub(a).setY(0).normalize()
function ray(origin: THREE.Vector3, direction: THREE.Vector3, distance: number) {
  return physics.world.castRay(new RAPIER.Ray(origin, direction), distance, true)
}
beforeEach(async () => {
  await initPhysics()
  physics = new Physics(CONFIG.player.gravity)
  world = new World(physics, 512)
  physics.step(1 / 60)
})
afterEach(() => {
  physics.dispose()
  // Tests create no renderer; release the generated geometries/materials directly.
  world.scene.traverse(o => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    for (const material of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) material.dispose()
  })
})

describe('Permission Port procedural world', () => {
  it('uses the requested coordinates with nine gates and dynamic station/collectible totals', () => {
    expect(island()).toMatchObject({ id: 'permissions', x: -34, z: -47, r: 11, top: 3 })
    expect(world.gates).toHaveLength(9)
    expect(world.stations.filter(s => s.kind === 'decision')).toHaveLength(9)
    expect(world.stations.filter(s => s.kind === 'quiz')).toHaveLength(9)
    expect(world.shields).toHaveLength(9 * SHIELDS_PER_ISLAND)
    expect(world.letters).toHaveLength(9 * LETTERS_PER_ISLAND)
    expect(world.islandAt(new THREE.Vector3(-34, 4, -47))).toBe(index)
    const boss = world.stations.filter(s => s.kind === 'boss')
    expect(boss).toHaveLength(1)
    expect(boss[0].pos).toEqual(new THREE.Vector3(0, 1, 4.4))
  })

  it('keeps the ninth island and its radial bridge separated from old islands and bridges', () => {
    const isl = island()
    const { from, to } = bridgeEnds(isl)
    expect(Math.hypot(isl.x, isl.z)).toBeGreaterThan(HUB.r + isl.r + 6)
    const line = new THREE.Line3(from.clone().setY(0), to.clone().setY(0))
    for (const other of ISLANDS.slice(0, 8)) {
      expect(Math.hypot(isl.x - other.x, isl.z - other.z)).toBeGreaterThan(isl.r + other.r + 6)
      const center = new THREE.Vector3(other.x, 0, other.z)
      expect(line.closestPointToPoint(center, true, new THREE.Vector3()).distanceTo(center)).toBeGreaterThan(other.r + 3)
      expect(from.distanceTo(bridgeEnds(other).from)).toBeGreaterThan(4.4)
    }
  })

  it('creates a physical gate that clears completely when the ninth island unlocks', () => {
    const { from, to } = bridgeEnds(island())
    const dir = flatDirection(from, to)
    const origin = from.clone().addScaledVector(dir, 0.2).setY(1.5)
    expect(ray(origin, dir, 3)).not.toBeNull()
    world.setLocked(index, false)
    physics.step(1 / 60)
    expect(ray(origin, dir, 3)).toBeNull()
    world.setLocked(index, true)
    world.setLocked(index, true)
    physics.step(1 / 60)
    expect(ray(origin, dir, 3)).not.toBeNull()
  })

  it('has uninterrupted walkable bridge support and reachable golden-letter stone colliders', () => {
    const isl = island()
    world.setLocked(index, false)
    physics.step(1 / 60)
    const { from, to } = bridgeEnds(isl)
    const down = new THREE.Vector3(0, -1, 0)
    for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const deck = from.clone().lerp(to, t)
      const hit = ray(deck.clone().add(new THREE.Vector3(0, 3, 0)), down, 4)
      expect(hit).not.toBeNull()
      expect(hit!.timeOfImpact).toBeCloseTo(3, 1)
    }
    for (const spot of world.letters.filter(s => s.island === index)) {
      const hit = ray(spot.pos.clone(), down, 3)
      expect(hit).not.toBeNull()
      expect(hit!.timeOfImpact).toBeCloseTo(1, 3)
      const distance = Math.hypot(spot.pos.x - isl.x, spot.pos.z - isl.z)
      expect(distance).toBeCloseTo(isl.r + 2.6)
    }
  })

  it('keeps shield pickups and station interaction approaches outside the narrow lighthouse collider', () => {
    const landmark = world.scene.getObjectByName('permission-port')!
    expect(landmark).toBeDefined()
    for (const spot of world.shields.filter(s => s.island === index)) {
      expect(Math.hypot(spot.pos.x - landmark.position.x, spot.pos.z - landmark.position.z)).toBeGreaterThan(1.3 + CONFIG.player.radius)
    }
    for (const station of world.stations.filter(s => s.island === index)) {
      expect(Math.hypot(station.pos.x - landmark.position.x, station.pos.z - landmark.position.z)).toBeGreaterThan(CONFIG.run.reach + 1.3)
    }
    const hit = ray(landmark.position.clone().add(new THREE.Vector3(0, 3, 3)), new THREE.Vector3(0, 0, -1), 4)
    expect(hit).not.toBeNull()
    expect(hit!.timeOfImpact).toBeCloseTo(3 - 1.3)
  })

  it('repaints lighthouse materials in all themes and supports camera obstruction without nonfinite positions', () => {
    const landmark = world.scene.getObjectByName('permission-port')!
    const main = world.mats.mat('isl:permissions:main')
    let usesMain = false
    landmark.traverse(o => { if ((o as THREE.Mesh).material === main) usesMain = true })
    expect(usesMain).toBe(true)
    for (const theme of Object.values(THEMES)) {
      world.applyTheme(theme)
      expect(main.color.getHexString()).toBe(new THREE.Color(theme.roles['isl:permissions:main'].color).getHexString())
    }
    const target = landmark.position.clone().add(new THREE.Vector3(0, 1, 2))
    const collider = physics.addStaticCylinder(target, CONFIG.player.radius, 1.8)
    physics.step(1 / 60)
    const camera = new FollowCamera(physics, collider)
    camera.pitch = 0
    camera.reset(target, Math.PI)
    expect(camera.camera.position.distanceTo(target.clone().add(new THREE.Vector3(0, CONFIG.camera.height * 0.45, 0)))).toBeLessThan(CONFIG.camera.distance)
    expect(camera.camera.position.toArray().every(Number.isFinite)).toBe(true)
  })
})
