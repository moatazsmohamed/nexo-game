import * as THREE from 'three'
import { ISLAND_GUARDIANS } from './guardians'
import { Guardian } from './guardian-model'
import { ISLANDS } from './content'

const PORTRAIT_SIZE = 160

/**
 * Render the real procedural guardian meshes for the map and the island dialogs. Lazy on purpose:
 * callers invoke it when a screen that shows a guardian opens, then cache the data URLs.
 *
 * A missing WebGL context rejects the promise so the caller keeps its letter fallback.
 */
export async function createGuardianPortraits(): Promise<Record<string, string>> {
  if (typeof document === 'undefined') throw new Error('Guardian portraits require a browser document')

  const canvas = document.createElement('canvas')
  canvas.width = PORTRAIT_SIZE
  canvas.height = PORTRAIT_SIZE
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false)
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20)
  camera.position.set(0, 0.3, 4.6)
  camera.lookAt(0, 0.1, 0)
  scene.add(new THREE.HemisphereLight(0xfff6df, 0x2b3150, 2.2))
  const key = new THREE.DirectionalLight(0xffffff, 2.3)
  key.position.set(-2, 3, 4)
  scene.add(key)
  const fill = new THREE.DirectionalLight(0x8edcff, 0.7)
  fill.position.set(2, 1, 2)
  scene.add(fill)

  const portraits: Record<string, string> = {}
  const models: Guardian[] = []
  try {
    ISLAND_GUARDIANS.forEach((spec, index) => {
      const island = ISLANDS[index]
      if (!island) return
      const model = new Guardian(spec, { color: island.color, accent: island.accent })
      models.push(model)
      scene.add(model.root)
      renderer.render(scene, camera)
      portraits[spec.island] = canvas.toDataURL('image/png')
      scene.remove(model.root)
    })
    return portraits
  } finally {
    for (const model of models) model.dispose()
    renderer.dispose()
    scene.clear()
  }
}
