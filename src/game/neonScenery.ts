import * as THREE from 'three'
import { NEON_SCENERY_PALETTE } from './themes'

type Route = { from: THREE.Vector3; to: THREE.Vector3 }

/** Five draw calls, no lights, outlines, colliders or frame updates. Built once per world. */
export class NeonScenery {
  readonly root = new THREE.Group()
  private readonly arrows: THREE.InstancedMesh
  private readonly bars: THREE.InstancedMesh
  private readonly arrowMatrices: THREE.Matrix4[] = []
  private readonly barMatrices: THREE.Matrix4[] = []
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  private readonly markersPerRoute = 5

  constructor(routes: Route[], random: () => number) {
    this.root.name = 'neon-scenery'
    this.root.visible = false
    const box = new THREE.BoxGeometry(1, 1, 1)
    const bodies: THREE.Matrix4[] = []
    const windows: THREE.Matrix4[] = []
    const beacons: THREE.Matrix4[] = []
    const transform = new THREE.Object3D()
    const add = (list: THREE.Matrix4[], x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) => {
      transform.position.set(x, y, z)
      transform.scale.set(w, h, d)
      transform.rotation.set(0, yaw, 0)
      transform.updateMatrix()
      list.push(transform.matrix.clone())
    }
    // A varied, stepped city ring beyond every playable island. Broad windows survive low quality.
    for (let i = 0; i < 48; i += 1) {
      const angle = i / 48 * Math.PI * 2
      const radius = 148 + random() * 28
      const x = Math.sin(angle) * radius
      const z = Math.cos(angle) * radius
      const height = 26 + random() * 40 + (i % 8 === 0 ? 18 : 0)
      const width = 5 + random() * 5
      const depth = 5 + random() * 4
      const base = -20
      add(bodies, x, base + height / 2, z, width, height, depth, angle)
      add(bodies, x, base + height + 2, z, width * 0.68, 4, depth * 0.68, angle)
      const lit = i % 5 === 0 ? beacons : windows
      // Wraparound strips on all four faces; no tiny individual window meshes.
      for (let y = base + 5; y < base + height - 2; y += 4.5) {
        for (const side of [-1, 1]) {
          const offset = new THREE.Vector3(0, 0, side * (depth / 2 + 0.04)).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle)
          add(lit, x + offset.x, y, z + offset.z, width * 0.78, 0.65, 0.12, angle)
          const lateral = new THREE.Vector3(side * (width / 2 + 0.04), 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle)
          add(lit, x + lateral.x, y, z + lateral.z, 0.12, 0.65, depth * 0.78, angle)
        }
      }
      if (i % 3 === 0) {
        add(bodies, x, base + height + 7, z, 0.35, 6, 0.35)
        add(beacons, x, base + height + 10, z, 1.3, 1.3, 1.3, Math.PI / 4)
      }
    }
    const material = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    const bodyMat = material(NEON_SCENERY_PALETTE.body)
    const cyan = material(NEON_SCENERY_PALETTE.cyan)
    const amber = material(NEON_SCENERY_PALETTE.amber)
    // Keep nearby guidance unfogged, opaque and tone-map independent for non-bloom presets.
    const arrowMat = material(NEON_SCENERY_PALETTE.cyan)
    const barMat = material(NEON_SCENERY_PALETTE.amber)
    arrowMat.fog = barMat.fog = false
    arrowMat.toneMapped = barMat.toneMapped = false
    this.root.add(this.batch('neon-city-bodies', box, bodyMat, bodies),
      this.batch('neon-city-window-strips', box, cyan, windows),
      this.batch('neon-city-beacons', box, amber, beacons))

    for (const { from, to } of routes) {
      const delta = to.clone().sub(from)
      const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.asin(delta.y / delta.length()), Math.atan2(delta.x, delta.z), 0, 'YXZ'))
      for (let i = 0; i < this.markersPerRoute; i += 1) {
        const p = from.clone().lerp(to, 0.08 + i * 0.2)
        p.y += 0.06
        this.arrowMatrices.push(new THREE.Matrix4().compose(p, rotation, new THREE.Vector3(1, 1, 1)))
        // Two transverse bars, not arrows recolored: locked roads read as a stop pattern.
        for (const offset of [-0.22, 0.22]) {
          const bp = p.clone().add(new THREE.Vector3(0, 0, offset).applyQuaternion(rotation))
          this.barMatrices.push(new THREE.Matrix4().compose(bp, rotation, new THREE.Vector3(2.5, 0.035, 0.18)))
        }
      }
    }
    this.arrows = this.batch('neon-open-chevrons', chevronGeometry(), arrowMat, this.arrowMatrices)
    this.bars = this.batch('neon-locked-crossbars', box, barMat, this.barMatrices)
    this.arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.root.add(this.arrows, this.bars)
    routes.forEach((_, index) => this.setLocked(index, true))
  }

  setLocked(index: number, locked: boolean): void {
    if (!Number.isInteger(index) || index < 0 || index * this.markersPerRoute >= this.arrowMatrices.length) return
    for (let i = index * this.markersPerRoute; i < (index + 1) * this.markersPerRoute; i += 1) {
      this.arrows.setMatrixAt(i, locked ? this.hidden : this.arrowMatrices[i])
      for (let j = i * 2; j < i * 2 + 2; j += 1) this.bars.setMatrixAt(j, locked ? this.barMatrices[j] : this.hidden)
    }
    this.arrows.instanceMatrix.needsUpdate = this.bars.instanceMatrix.needsUpdate = true
  }

  private batch(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
    mesh.name = name
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    // Bounds include ALL route states; zero-scale hiding never invalidates later unlocks.
    mesh.computeBoundingSphere()
    mesh.raycast = () => undefined
    return mesh
  }
}

/** Solid thick chevron on the deck, with its tip pointing toward local +Z (the island). */
function chevronGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.95, 0, -0.35, 0, 0, 0.5, 0.95, 0, -0.35,
    0.68, 0, -0.65, 0, 0, -0.05, -0.68, 0, -0.65,
  ], 3))
  geometry.setIndex([0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4])
  geometry.computeVertexNormals()
  return geometry
}
