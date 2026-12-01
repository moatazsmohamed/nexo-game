import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics } from '../src/engine/physics'
import type { Hero } from '../src/engine/heroes'
import { Player } from '../src/game/player'
import { CONFIG } from '../src/game/config'
import { releaseAvatarResources } from '../src/game/heroModel'

const heroes: Hero[] = ['boy', 'girl', 'farida', 'younes', 'salma']
let physics: Physics
let player: Player
const avatar = () => player.root.getObjectByName('player-avatar') as THREE.Group
function meshes(model: THREE.Object3D): THREE.Mesh[] {
  const result: THREE.Mesh[] = []
  model.traverse(object => { if (object instanceof THREE.Mesh) result.push(object) })
  return result
}
function resources(model: THREE.Object3D) {
  const all = meshes(model)
  return {
    geometries: [...new Set(all.map(mesh => mesh.geometry))],
    materials: [...new Set(all.flatMap(mesh => Array.isArray(mesh.material) ? mesh.material : [mesh.material]))],
  }
}
function color(object: THREE.Object3D | undefined): string {
  return ((object as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHexString()
}

beforeEach(async () => {
  await initPhysics()
  physics = new Physics()
  player = new Player(physics, new THREE.Vector3(2, 5, -3), [])
})
afterEach(() => {
  releaseAvatarResources(player.root)
  releaseAvatarResources(player.shadowMesh)
  physics.dispose()
  vi.restoreAllMocks()
})

describe('five visual-only playable avatars', () => {
  it.each(heroes)('%s has stable diagnostics, original limbs and no textures or lights', hero => {
    player.setHero(hero)
    const model = avatar()
    expect(model.userData.hero).toBe(hero)
    expect(model.parent).toBe(player.root)
    expect(model.getObjectByName('arm-left')?.position.toArray()).toEqual([-0.38, -0.08, 0])
    expect(model.getObjectByName('arm-right')?.position.toArray()).toEqual([0.38, -0.08, 0])
    expect(model.getObjectByName('leg-left')?.position.toArray()).toEqual([-0.15, -0.6, 0])
    expect(model.getObjectByName('leg-right')?.position.toArray()).toEqual([0.15, -0.6, 0])
    model.traverse(object => expect(object instanceof THREE.Light).toBe(false))
    resources(model).materials.forEach(mat => {
      Object.values(mat).forEach(value => expect(value instanceof THREE.Texture).toBe(false))
    })
    player.grounded = true
    player.velocity.set(5, 0, 2)
    player.facing = 0.7
    player.animate(1 / 60, 1, false, 0)
    expect(model.rotation.y).toBe(0.7)
    expect(Math.abs(model.getObjectByName('arm-left')!.rotation.x)).toBeGreaterThan(0)
    expect(model.getObjectByName('arm-left')!.rotation.x).toBeCloseTo(-model.getObjectByName('leg-left')!.rotation.x)
  })

  it.each(['boy', 'girl'] as const)('keeps the original %s geometry, palette and hair signature', hero => {
    player.setHero(hero)
    const all = meshes(avatar())
    const torso = all[0]
    expect(torso.geometry.type).toBe('CapsuleGeometry')
    expect((torso.geometry as THREE.CapsuleGeometry).parameters).toMatchObject({ radius: 0.34, height: 0.34 })
    expect(torso.position.toArray()).toEqual([0, -0.28, 0])
    expect(color(torso)).toBe(hero === 'boy' ? '1f6f86' : '6a3fb5')
    expect(all[1].geometry.type).toBe('TorusGeometry')
    expect(color(all[1])).toBe(hero === 'boy' ? 'e0622d' : 'f2c94c')
    expect(all[1].rotation.x).toBe(Math.PI / 2)
    expect(color(all[3])).toBe('c98a5e')
    expect(all[3].position.toArray()).toEqual([0, 0.42, 0])
    expect((all[2].material as THREE.MeshStandardMaterial).emissiveIntensity).toBe(2)
    if (hero === 'boy') {
      expect(all.filter(mesh => mesh.geometry.type === 'IcosahedronGeometry')).toHaveLength(9)
      expect(all.some(mesh => mesh.geometry.type === 'ConeGeometry')).toBe(false)
    } else {
      const tail = all.find(mesh => mesh.geometry.type === 'ConeGeometry')!
      expect(tail.position.toArray()).toEqual([0, 0.55, 0.4])
      expect(tail.rotation.x).toBe(-2.4)
      expect(color(tail)).toBe('2a1a12')
    }
  })

  it('gives Farida two curly puff buns, aqua round frames, teal overalls and a back blueprint', () => {
    player.setHero('farida')
    const model = avatar()
    expect(color(model.getObjectByName('head'))).toBe('ad7049')
    expect(color(model.getObjectByName('torso'))).toBe('168b8d')
    expect(model.getObjectByName('puff-bun-left')!.position.x).toBeLessThan(0)
    expect(model.getObjectByName('puff-bun-right')!.position.x).toBeGreaterThan(0)
    const glasses = model.getObjectByName('aqua-spectacles')!
    expect(glasses.children.filter(child => child.name === 'round-frame')).toHaveLength(2)
    expect(color(glasses.getObjectByName('round-frame'))).toBe('70e6df')
    expect(model.getObjectByName('back-blueprint')!.position.z).toBeGreaterThan(0.35)
  })

  it('gives Younes short black coils, a mustard brimmed cap, navy vest and a back map satchel', () => {
    player.setHero('younes')
    const model = avatar()
    expect(color(model.getObjectByName('head'))).toBe('70452f')
    expect(color(model.getObjectByName('short-coils'))).toBe('1d1714')
    expect(color(model.getObjectByName('torso'))).toBe('243957')
    expect(color(model.getObjectByName('cap-brim'))).toBe('dcab36')
    expect(model.getObjectByName('explorer-cap')).toBeDefined()
    expect(model.getObjectByName('back-map-satchel')!.position.z).toBeGreaterThan(0.35)
    expect(model.getObjectByName('map-route')).toBeDefined()
  })

  it('gives Salma a hair-free plum hijab, long terracotta tunic and a cream paper crane on her back', () => {
    player.setHero('salma')
    const model = avatar()
    expect(color(model.getObjectByName('head'))).toBe('aa7454')
    expect(color(model.getObjectByName('hijab-back'))).toBe('71386d')
    expect(color(model.getObjectByName('torso'))).toBe('c96e54')
    expect(model.getObjectByName('plum-hijab')).toBeDefined()
    expect(model.getObjectByName('tunic-hem')!.position.y).toBe(-0.6)
    expect(model.getObjectByName('back-origami-crane')!.position.z).toBeGreaterThan(0.35)
    expect(color(model.getObjectByName('crane-wing-left'))).toBe('fff0d4')
    expect(model.getObjectByName('crane-wing-right')).toBeDefined()
    model.traverse(object => expect(object.name).not.toMatch(/hair|coil|puff/))
  })

  it('keeps body, capsule, root/model transforms and motion state unchanged across all swaps', () => {
    const body = player.body
    const collider = player.collider
    const model = avatar()
    player.velocity.set(3, 4, 5)
    player.facing = 1.2
    player.grounded = true
    model.position.set(0, 0.07, 0)
    model.rotation.set(-0.12, 1.2, 0, 'YXZ')
    model.scale.set(0.9, 1.1, 0.9)
    model.visible = false
    const matrix = model.clone(false)
    const rotation = model.rotation.clone()
    for (const hero of heroes) {
      player.setHero(hero)
      expect(player.body).toBe(body)
      expect(player.collider).toBe(collider)
      expect(collider.radius()).toBeCloseTo(CONFIG.player.radius)
      expect(collider.halfHeight()).toBeCloseTo(CONFIG.player.halfHeight)
      expect(player.position.toArray()).toEqual([2, 5, -3])
      expect(player.root.position.toArray()).toEqual([2, 5, -3])
      expect(player.velocity.toArray()).toEqual([3, 4, 5])
      expect(player.facing).toBe(1.2)
      expect(player.grounded).toBe(true)
      expect(avatar()).toBe(model)
      expect(model.position.equals(matrix.position)).toBe(true)
      expect(model.rotation.equals(rotation)).toBe(true)
      expect(model.scale.equals(matrix.scale)).toBe(true)
      expect(model.visible).toBe(false)
    }
  })
})

describe('avatar GPU resource ownership', () => {
  it.each(heroes)('same-id %s is a true no-op', hero => {
    player.setHero(hero)
    const model = avatar()
    const children = [...model.children]
    const owned = resources(model)
    const spies = [...owned.geometries, ...owned.materials].map(resource => vi.spyOn(resource, 'dispose'))
    player.setHero(hero)
    expect(model.children).toEqual(children)
    expect(resources(model)).toEqual(owned)
    spies.forEach(spy => expect(spy).not.toHaveBeenCalled())
  })

  it('releases every replaced unique geometry/material once, but not new resources, shadow or siblings', () => {
    const sibling = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
    player.root.add(sibling)
    const untouched = [...resources(player.shadowMesh).geometries, ...resources(player.shadowMesh).materials, sibling.geometry, sibling.material]
      .map(resource => vi.spyOn(resource, 'dispose'))
    for (const hero of ['farida', 'younes', 'salma', 'girl', 'boy'] as Hero[]) {
      const oldChildren = [...avatar().children]
      const old = resources(avatar())
      const spies = [...old.geometries, ...old.materials].map(resource => vi.spyOn(resource, 'dispose'))
      player.setHero(hero)
      spies.forEach(spy => expect(spy).toHaveBeenCalledTimes(1))
      oldChildren.forEach(child => expect(child.parent).toBeNull())
      const fresh = resources(avatar())
      fresh.geometries.forEach(resource => expect(old.geometries).not.toContain(resource))
      fresh.materials.forEach(resource => expect(old.materials).not.toContain(resource))
      untouched.forEach(spy => expect(spy).not.toHaveBeenCalled())
      player.setHero(hero)
      spies.forEach(spy => expect(spy).toHaveBeenCalledTimes(1))
    }
  })
})
