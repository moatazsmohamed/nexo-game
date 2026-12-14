import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { COMPANIONS, getCompanion } from '../src/game/companions'
import { Owl } from '../src/game/characters'

function meshes(owl: Owl): THREE.Mesh[] {
  const found: THREE.Mesh[] = []
  owl.root.traverse(object => {
    if (object instanceof THREE.Mesh) found.push(object)
  })
  return found
}

describe('owl companions', () => {
  it('catalogs Rafeeq plus eleven immediately available localized friends', () => {
    expect(COMPANIONS).toHaveLength(12)
    expect(new Set(COMPANIONS.map(companion => companion.id)).size).toBe(12)
    for (const companion of COMPANIONS) {
      expect(companion.name.ar).toBeTruthy()
      expect(companion.name.en).toBeTruthy()
      expect(companion.role.ar).toBeTruthy()
      expect(companion.role.en).toBeTruthy()
      expect(companion.description.ar).toBeTruthy()
      expect(companion.description.en).toBeTruthy()
      expect(companion.greeting.ar).toBeTruthy()
      expect(companion.greeting.en).toBeTruthy()
      expect(companion.tips.ar.length).toBeGreaterThan(0)
      expect(companion.tips.en.length).toBeGreaterThan(0)
      expect(companion.accessory).toBeTruthy()
      expect(companion.scale).toBeGreaterThan(0)
    }
    expect(getCompanion('stale-setting').id).toBe('rafeeq')
    expect(getCompanion(undefined).id).toBe('rafeeq')
  })

  it('gives each friend a visibly distinct procedural model signature', () => {
    const owls = COMPANIONS.map(companion => new Owl(companion.id))
    const signatures = owls.map(owl => {
      const model = meshes(owl)
      const colors = model
        .map(mesh => (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material))
        .map(material => material instanceof THREE.MeshStandardMaterial ? material.color.getHexString() : '')
      return `${model.length}:${owl.root.userData.companionAccessory}:${colors.join(',')}`
    })
    expect(new Set(signatures).size).toBe(12)
    expect(new Set(owls.map(owl => owl.root.userData.companionAccessory)).size).toBe(12)
  })

  it('guards unchanged selections and disposes old geometry/materials once on rebuild', () => {
    const owl = new Owl('rafeeq')
    const firstMesh = meshes(owl)[0]
    const geometryDispose = vi.spyOn(firstMesh.geometry, 'dispose')
    const material = Array.isArray(firstMesh.material) ? firstMesh.material[0] : firstMesh.material
    const materialDispose = vi.spyOn(material, 'dispose')

    owl.setCompanion('rafeeq')
    expect(meshes(owl)[0]).toBe(firstMesh)
    expect(geometryDispose).not.toHaveBeenCalled()
    expect(materialDispose).not.toHaveBeenCalled()

    owl.setCompanion('sahra')
    expect(geometryDispose).toHaveBeenCalledTimes(1)
    expect(materialDispose).toHaveBeenCalledTimes(1)
    expect(owl.companionId).toBe('sahra')
  })

  it('keeps motion finite in reduced-motion mode and wraps short facing turns', () => {
    const owl = new Owl()
    const target = new THREE.Vector3(3, 2, -4)
    owl.update(1 / 60, target, Math.PI - 0.01, true)
    owl.update(1 / 60, target, -Math.PI + 0.01, true)
    owl.snap(target)
    owl.update(1 / 60, target, 0, true)
    owl.root.traverse(object => {
      expect(Number.isFinite(object.position.x)).toBe(true)
      expect(Number.isFinite(object.position.y)).toBe(true)
      expect(Number.isFinite(object.position.z)).toBe(true)
      expect(Number.isFinite(object.rotation.x)).toBe(true)
      expect(Number.isFinite(object.rotation.y)).toBe(true)
      expect(Number.isFinite(object.rotation.z)).toBe(true)
    })
    expect(owl.root.position.distanceTo(target)).toBeGreaterThan(0)
  })
})
