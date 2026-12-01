import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { ISLANDS } from '../src/game/content'
import type { DistrictProgress, DistrictStop } from '../src/game/district'
import { DISTRICT_LAYOUT, DISTRICT_SITE } from '../src/game/districtWorld'
import { THEMES } from '../src/game/themes'
import { World } from '../src/game/world'

let physics: Physics
let world: World
const root = () => world.scene.getObjectByName('nexo-district')!
const station = (stop: DistrictStop) => world.stations.find(s => s.kind === 'district' && s.stop === stop)!
const state = (done = false): DistrictProgress => ({ clues: done ? 3 : 0, tram: done, workshop: done, library: done, crossing: done, studio: done, garden: done, clinic: done, club: done, keyshop: done })

beforeEach(async () => {
  await initPhysics()
  physics = new Physics()
  world = new World(physics, 256)
  physics.step(1 / 60)
})
afterEach(() => {
  physics.dispose()
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  world.scene.traverse(object => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
    list.forEach(material => materials.add(material))
    if (object instanceof THREE.InstancedMesh) object.dispose()
  })
  geometries.forEach(geometry => geometry.dispose())
  materials.forEach(material => material.dispose())
})

function floorAt(x: number, z: number) {
  const hit = physics.world.castRay(new RAPIER.Ray({ x, y: 0.5, z }, { x: 0, y: -1, z: 0 }), 2, true)
  return hit ? 0.5 - hit.timeOfImpact : null
}

function blocked(x: number, z: number) {
  let blocked = false
  physics.world.intersectionsWithShape({ x, y: 1, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(0.5), () => { blocked = true; return false })
  return blocked
}

describe('connected physical NEXO district', () => {
  it('registers exactly twelve unique well-separated ground interactions for nine venues', () => {
    const stops = world.stations.filter(s => s.kind === 'district')
    expect(stops).toHaveLength(12)
    expect(new Set(stops.map(s => s.stop)).size).toBe(12)
    expect(Object.keys(DISTRICT_LAYOUT)).toHaveLength(12)
    expect(DISTRICT_SITE).toMatchObject({ x: 180, z: 0, width: 58, depth: 56, top: 0 })
    for (const [index, s] of stops.entries()) {
      const [x, z] = DISTRICT_LAYOUT[s.stop!]
      expect(s.pos.toArray()).toEqual([180 + x, 1, z])
      expect(s.island).toBe(-1)
      expect(s.mesh.parent).toBe(root())
      expect(s.mesh.position.toArray()).toEqual([x, 0, z])
      expect(s.pos.x).toBeGreaterThan(152)
      expect(s.pos.x).toBeLessThan(208)
      expect(Math.abs(s.pos.z)).toBeLessThan(27)
      expect(floorAt(s.pos.x, s.pos.z)).toBeCloseTo(0, 5)
      expect(blocked(s.pos.x, s.pos.z)).toBe(false)
      for (const other of stops.slice(index + 1)) expect(s.pos.distanceTo(other.pos)).toBeGreaterThanOrEqual(6)
    }
    expect(world.districtSpawn.toArray()).toEqual([157, 1.2, 12])
    expect(floorAt(157, 12)).toBeCloseTo(0, 5)
  })

  it('has one continuous static floor and a jump-free connected route to every station and shop interior', () => {
    for (let x = 153; x <= 207; x += 3) for (let z = -26; z <= 26; z += 3) expect(floorAt(x, z)).not.toBeNull()
    const reached = new Set<string>()
    const queue: [number, number][] = [[157, 12]]
    for (let i = 0; i < queue.length; i += 1) {
      const [x, z] = queue[i]
      const key = `${x},${z}`
      if (reached.has(key) || x < 153 || x > 207 || Math.abs(z) > 26 || blocked(x, z)) continue
      reached.add(key)
      queue.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1])
    }
    for (const s of world.stations.filter(s => s.kind === 'district')) {
      expect(reached.has(`${s.pos.x},${s.pos.z}`), s.stop).toBe(true)
      const facade = s.mesh.userData.facade
      if (facade?.x !== undefined) {
        expect(facade.entranceWidth).toBeGreaterThanOrEqual(3)
        expect(reached.has(`${180 + facade.x},${facade.z}`), `${s.stop} interior`).toBe(true)
      }
    }
    // Boundary blocks excursions, not a mission or an alley.
    expect(blocked(151.3, 0)).toBe(true)
    expect(blocked(208.7, 0)).toBe(true)
    expect(blocked(180, 27.7)).toBe(true)
    expect(blocked(180, -27.7)).toBe(true)
  })

  it('is isolated from the classic islands and hidden independently of all three themes', () => {
    const classicStations = world.stations.filter(s => s.kind !== 'district').map(s => [s.kind, s.island, s.pos.clone(), s.mesh])
    const count = physics.world.colliders.len()
    expect(root().visible).toBe(false)
    for (const island of ISLANDS) expect(151 - (island.x + island.r)).toBeGreaterThan(30)
    for (const theme of [THEMES.neon, THEMES.paper, THEMES.story]) {
      world.applyTheme(theme)
      expect(root().visible).toBe(false)
      expect(world.stations.filter(s => s.kind === 'district').every(s => !s.mesh.visible)).toBe(true)
      world.setDistrictActive(true)
      expect(root().visible).toBe(true)
      expect(world.stations.filter(s => s.kind === 'district').every(s => s.mesh.visible)).toBe(true)
      world.setDistrictActive(false)
      expect(root().visible).toBe(false)
      expect(physics.world.colliders.len()).toBe(count)
    }
    expect(world.spawn.toArray()).toEqual([0, 1.2, 9])
    expect(world.stations.filter(s => s.kind !== 'district').map(s => [s.kind, s.island, s.pos.clone(), s.mesh])).toEqual(classicStations)
    expect(world.islandAt(world.districtSpawn)).toBe(-1)
  })

  it('contains distinct named residents, waiting riders, open awnings and themed venue silhouettes', () => {
    for (const name of ['younes', 'station-master', 'farida', 'rafeeq-owl', 'salma', 'tram', 'origami-bridge']) expect(root().getObjectByName(`district-${name}`), name).toBeTruthy()
    const cap = root().getObjectByName('younes-cap') as THREE.Mesh
    expect((cap.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('d8a52d')
    expect(root().getObjectByName('district-younes')!.parent).toBe(station('notice').mesh)
    expect(root().getObjectByName('district-station-master')!.parent).toBe(station('conductor').mesh)
    expect(root().getObjectByName('district-farida')!.parent).toBe(station('workshop').mesh)
    expect(root().getObjectByName('district-rafeeq-owl')!.parent).toBe(station('library').mesh)
    for (const stop of ['workshop', 'library', 'crossing', 'studio', 'garden', 'clinic', 'club', 'keyshop']) expect(root().getObjectByName(`district-${stop}-silhouette`)).toBeTruthy()
    for (let i = 1; i <= 3; i += 1) expect(root().getObjectByName(`district-waiting-rider-${i}`)!.position.y).toBe(0)
  })

  it('restores visible completion, boards three riders, unfolds the bridge and opens portal books without rebuilding', () => {
    const objects: THREE.Object3D[] = []
    root().traverse(object => objects.push(object))
    const count = physics.world.colliders.len()
    world.setDistrictProgress(state())
    const before = [1, 2, 3].map(i => root().getObjectByName(`district-waiting-rider-${i}`)!.position.clone())
    world.setDistrictActive(true)
    world.setDistrictProgress(state(true))
    for (let i = 1; i <= 3; i += 1) {
      const rider = root().getObjectByName(`district-waiting-rider-${i}`)!
      expect(rider.position.equals(before[i - 1])).toBe(false)
      expect(rider.position.y).toBe(0.65)
      expect(rider.userData.boarded).toBe(true)
    }
    expect(root().getObjectByName('district-repairable-sign')!.rotation.z).toBe(0)
    for (const stop of Object.keys(DISTRICT_LAYOUT)) expect(root().getObjectByName(`district-completion-${stop}`)!.userData.completed).toBe(true)
    expect(root().getObjectByName('district-portal-book-1')!.userData.portalOpen).toBe(true)
    world.animateDistrict(0.2, false)
    world.animateDistrict(0, true)
    root().getObjectByName('district-origami-bridge')!.children.forEach(wing => expect(wing.rotation.z).toBe(0))
    expect(root().getObjectByName('district-portal-book-1')!.position.y).toBe(0)
    world.animateDistrict(20, false)
    expect(root().getObjectByName('district-portal-book-1')!.position.y).toBe(0)
    const after: THREE.Object3D[] = []
    root().traverse(object => after.push(object))
    expect(after).toEqual(objects)
    expect(physics.world.colliders.len()).toBe(count)
    world.setDistrictProgress(state())
    expect(root().getObjectByName('district-repairable-sign')!.rotation.z).toBe(Math.PI / 2)
    expect(root().getObjectByName('district-waiting-rider-1')!.position.toArray()).toEqual([-6, 0, 6.5])
  })

  it('switches actual story, paper and neon art as well as repainting architecture, preserving character identity', () => {
    world.setDistrictActive(true)
    const body = root().getObjectByName('district-architecture-wall') as THREE.InstancedMesh
    const material = body.material as THREE.MeshStandardMaterial
    const colors = new Set<string>()
    for (const theme of [THEMES.story, THEMES.paper, THEMES.neon]) {
      world.applyTheme(theme)
      colors.add(material.color.getHexString())
      for (const id of ['story', 'paper', 'neon']) expect(root().getObjectByName(`district-art-${id}`)!.visible).toBe(id === theme.id)
      expect(root().visible).toBe(true)
      expect((root().getObjectByName('younes-cap') as THREE.Mesh).material).not.toBe(material)
    }
    expect(colors.size).toBe(3)
    expect(root().getObjectByName('district-neon-junction-1')).toBeTruthy()
    expect(root().getObjectByName('district-art-paper')!.children).toHaveLength(3)
    expect(root().getObjectByName('district-art-story')!.children).toHaveLength(2)
  })
})
