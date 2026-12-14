import * as THREE from 'three'
import { COMPANIONS, type CompanionId } from './companions'
import { Owl } from './characters'

const PORTRAIT_SIZE = 160

/**
 * Render the real procedural companion meshes for a selector. This is intentionally lazy: callers
 * should invoke it only when the selector opens, then cache the returned data URLs.
 *
 * A missing WebGL context rejects the promise so the caller can keep its initials fallback.
 */
export async function createCompanionPortraits(): Promise<Record<CompanionId, string>> {
  if (typeof document === 'undefined') throw new Error('Companion portraits require a browser document')

  const canvas = document.createElement('canvas')
  canvas.width = PORTRAIT_SIZE
  canvas.height = PORTRAIT_SIZE
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false)
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10)
  camera.position.set(0, 0.24, -4.25)
  camera.lookAt(0, 0.15, 0)
  scene.add(new THREE.HemisphereLight(0xfff6df, 0x2b3150, 2.1))
  const key = new THREE.DirectionalLight(0xffffff, 2.4)
  key.position.set(-2, 3, -4)
  scene.add(key)
  const fill = new THREE.DirectionalLight(0x8edcff, 0.8)
  fill.position.set(2, 1, -2)
  scene.add(fill)

  const portraits = {} as Record<CompanionId, string>
  const owls: Owl[] = []
  try {
    for (const companion of COMPANIONS) {
      const owl = new Owl(companion.id)
      owls.push(owl)
      owl.root.position.set(0, -0.12, 0)
      scene.add(owl.root)
      renderer.render(scene, camera)
      portraits[companion.id] = canvas.toDataURL('image/png')
      scene.remove(owl.root)
    }
    return portraits
  } finally {
    for (const owl of owls) owl.dispose()
    renderer.dispose()
    scene.clear()
  }
}
