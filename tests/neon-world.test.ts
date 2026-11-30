import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics } from '../src/engine/physics'
import { ISLANDS } from '../src/game/content'
import { NeonScenery } from '../src/game/neonScenery'
import { NEON_SCENERY_PALETTE, THEMES } from '../src/game/themes'
import { bridgeEnds, rng, World } from '../src/game/world'

let physics: Physics
let world: World
const root = () => world.scene.getObjectByName('neon-scenery')!
const batch = (name: string) => root().getObjectByName(name) as THREE.InstancedMesh
const matrix = (mesh: THREE.InstancedMesh, index: number) => {
  const m = new THREE.Matrix4()
  mesh.getMatrixAt(index, m)
  return m
}
const active = (mesh: THREE.InstancedMesh, index: number) => Math.abs(matrix(mesh, index).determinant()) > 0
function dispose(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  object.traverse(o => {
    const mesh = o as THREE.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) materials.add(m)
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
  geometries.forEach(g => g.dispose())
  materials.forEach(m => m.dispose())
}
beforeEach(async () => {
  await initPhysics()
  physics = new Physics()
  world = new World(physics, 512)
})
afterEach(() => { physics.dispose(); dispose(world.scene) })

describe('static neon scenery', () => {
  it('batches a deterministic distant stepped city into three unlit, shadow-free meshes', () => {
    const city = ['neon-city-bodies', 'neon-city-window-strips', 'neon-city-beacons'].map(batch)
    expect(root().children).toHaveLength(5)
    expect(city[0].count).toBe(112) // 48 towers, 48 crowns, 16 beacon masts.
    expect(city[1].count).toBeGreaterThan(900)
    expect(city[2].count).toBeGreaterThan(100)
    root().traverse(o => {
      expect(o instanceof THREE.Light).toBe(false)
      expect(o instanceof THREE.LineSegments).toBe(false)
      if (o instanceof THREE.InstancedMesh) {
        expect(o.castShadow).toBe(false)
        expect(o.receiveShadow).toBe(false)
        expect(o.material).toBeInstanceOf(THREE.MeshBasicMaterial)
        expect(Array.from(o.instanceMatrix.array).every(Number.isFinite)).toBe(true)
        expect(o.boundingSphere!.radius).toBeGreaterThan(0)
      }
    })
    const heights = new Set<number>()
    for (let i = 0; i < city[0].count; i += 1) {
      const position = new THREE.Vector3().setFromMatrixPosition(matrix(city[0], i))
      expect(Math.hypot(position.x, position.z)).toBeGreaterThan(147)
      const height = new THREE.Vector3().setFromMatrixScale(matrix(city[0], i)).y
      if (height > 20) heights.add(height)
    }
    expect(heights.size).toBe(48)
    const other = new NeonScenery(ISLANDS.map(bridgeEnds), rng(2047))
    for (const mesh of city) {
      const copy = other.root.getObjectByName(mesh.name) as THREE.InstancedMesh
      expect(copy.instanceMatrix.array).toEqual(mesh.instanceMatrix.array)
    }
    dispose(other.root)
  })

  it('uses actual forward chevrons versus paired transverse bars on every bridge', () => {
    world.applyTheme(THEMES.neon)
    const arrows = batch('neon-open-chevrons')
    const bars = batch('neon-locked-crossbars')
    expect(arrows.geometry).not.toBe(bars.geometry)
    expect(arrows.geometry.attributes.position.count).toBe(6)
    expect(arrows.count).toBe(ISLANDS.length * 5)
    expect(bars.count).toBe(ISLANDS.length * 10)
    ISLANDS.forEach((island, index) => {
      for (let i = index * 5; i < index * 5 + 5; i += 1) {
        expect(active(arrows, i)).toBe(false)
        expect(active(bars, i * 2)).toBe(true)
        expect(active(bars, i * 2 + 1)).toBe(true)
      }
      world.setLocked(index, false)
      const { from, to } = bridgeEnds(island)
      const direction = to.clone().sub(from).normalize()
      const m = matrix(arrows, index * 5)
      expect(new THREE.Vector3(0, 0, 1).transformDirection(m).dot(direction)).toBeCloseTo(1, 6)
      const p = new THREE.Vector3().setFromMatrixPosition(m)
      expect(p.y - from.clone().lerp(to, 0.08).y).toBeCloseTo(0.06)
      for (let i = index * 5; i < index * 5 + 5; i += 1) {
        expect(active(arrows, i)).toBe(true)
        expect(active(bars, i * 2)).toBe(false)
        expect(active(bars, i * 2 + 1)).toBe(false)
      }
      world.setLocked(index, true)
      const bm = matrix(bars, index * 10)
      expect(new THREE.Vector3(1, 0, 0).transformDirection(bm).dot(direction)).toBeCloseTo(0, 6)
      expect(new THREE.Vector3().setFromMatrixScale(bm).x).toBeCloseTo(2.5)
    })
  })

  it('keeps guidance legible on low quality and does not animate the new geometry or neon gates', () => {
    world.applyTheme(THEMES.neon)
    world.mats.setOutlines(false)
    world.setLocked(0, false)
    const matrices = root().children.map(o => Array.from((o as THREE.InstancedMesh).instanceMatrix.array))
    const walls: THREE.Mesh[] = []
    world.scene.traverse(o => { if ((o as THREE.Mesh).material === world.mats.mat('barrier')) walls.push(o as THREE.Mesh) })
    for (const reducedMotion of [false, true]) world.update(2, world.spawn, reducedMotion)
    expect(root().children.map(o => Array.from((o as THREE.InstancedMesh).instanceMatrix.array))).toEqual(matrices)
    expect(walls.every(w => w.scale.y === 1)).toBe(true)
    for (const name of ['neon-open-chevrons', 'neon-locked-crossbars']) {
      const mesh = batch(name)
      const m = mesh.material as THREE.MeshBasicMaterial
      expect(mesh.visible).toBe(true)
      expect(m.transparent).toBe(false)
      expect(m.fog).toBe(false)
      expect(m.toneMapped).toBe(false)
      expect(m.opacity).toBe(1)
    }
    expect((batch('neon-open-chevrons').material as THREE.MeshBasicMaterial).color.getHexString()).toBe(NEON_SCENERY_PALETTE.cyan.slice(1))
  })

  it('reuses all resources and retains gate states through repeated theme switches without changing physics', () => {
    const objects: THREE.Object3D[] = []
    world.scene.traverse(o => objects.push(o))
    const meshes = root().children as THREE.InstancedMesh[]
    const resources = meshes.map(m => [m.geometry, m.material, m.instanceMatrix])
    world.setLocked(2, false)
    const colliders = physics.world.colliders.len()
    for (let i = 0; i < 8; i += 1) {
      for (const theme of [THEMES.neon, THEMES.paper, THEMES.story]) {
        world.applyTheme(theme)
        expect(root().visible).toBe(theme.id === 'neon')
        expect(active(batch('neon-open-chevrons'), 10)).toBe(true)
        expect(active(batch('neon-locked-crossbars'), 20)).toBe(false)
        expect(physics.world.colliders.len()).toBe(colliders)
      }
    }
    const after: THREE.Object3D[] = []
    world.scene.traverse(o => after.push(o))
    expect(after).toEqual(objects)
    meshes.forEach((m, i) => expect([m.geometry, m.material, m.instanceMatrix]).toEqual(resources[i]))
    world.setLocked(2, false)
    expect(physics.world.colliders.len()).toBe(colliders)
    world.setLocked(2, true)
    world.setLocked(2, true)
    expect(physics.world.colliders.len()).toBe(colliders + 1)
  })

  it('starts hidden and preserves story/paper bridge paints, sky, fog and original barrier animation', () => {
    expect(root().visible).toBe(false)
    for (const [theme, bridgeColor, barrierColor] of [
      [THEMES.story, '#fff7ec', '#ffcf6b'], [THEMES.paper, '#d9a866', '#c8402f'],
    ] as const) {
      world.applyTheme(THEMES.neon)
      world.applyTheme(theme)
      expect(root().visible).toBe(false)
      expect(world.mats.mat('bridge').color.getHexString()).toBe(bridgeColor.slice(1))
      expect(world.mats.mat('barrier').color.getHexString()).toBe(barrierColor.slice(1))
      expect((world.scene.background as THREE.Color).getHexString()).toBe(new THREE.Color(theme.horizon).getHexString())
      expect((world.scene.fog as THREE.Fog).far).toBe(theme.fogFar)
      const wall = world.scene.children.flatMap(o => o.children).find(o => (o as THREE.Mesh).material === world.mats.mat('barrier'))!
      world.update(0.1, world.spawn, false)
      expect(wall.scale.y).not.toBe(1)
    }
  })
})
