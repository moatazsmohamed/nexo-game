import * as THREE from 'three'

export type ObjectiveBeaconTarget = { pos: THREE.Vector3; kind: string }

const MAX_DISTANCE = 80
// Within interaction reach, the ring alone leaves the station and avatar unobscured.
const ARRIVAL_DISTANCE = 3.4
const NEAR_SCALE = 0.7
const BASE_HEIGHT = 0.12
const BOB_HEIGHT = 0.045
const BOB_SPEED = 1.8
const PULSE_AMOUNT = 0.035
const PULSE_SPEED = 2.2

/**
 * A small world-space route marker for the next objective.
 *
 * The root is the gameplay-aligned anchor: it follows only the waypoint position. Decorative
 * motion stays local to that root, and only the chevron billboard faces the camera. Geometry and
 * materials are created once so changing routes never creates a second model.
 */
export class ObjectiveBeacon {
  readonly root = new THREE.Group()

  private readonly pulse = new THREE.Group()
  private readonly chevron = new THREE.Group()
  private readonly ringGeometry = new THREE.TorusGeometry(0.58, 0.1, 8, 24)
  private readonly stemGeometry = new THREE.CylinderGeometry(0.065, 0.09, 1.3, 8)
  private readonly chevronGeometry = new THREE.BoxGeometry(0.16, 0.72, 0.12)
  private readonly material = new THREE.MeshStandardMaterial({
    color: '#ffd35c',
    emissive: '#6d4210',
    emissiveIntensity: 0.55,
    roughness: 0.72,
    metalness: 0.05,
    flatShading: true,
    depthTest: true,
    depthWrite: true,
  })
  private readonly ring: THREE.Mesh
  private readonly stem: THREE.Mesh
  private readonly leftChevron: THREE.Mesh
  private readonly rightChevron: THREE.Mesh
  private time = 0
  private kind = ''
  private disposed = false

  constructor() {
    this.root.name = 'objective-beacon'
    this.pulse.name = 'objective-beacon-pulse'
    this.chevron.name = 'objective-beacon-chevron'

    this.ring = new THREE.Mesh(this.ringGeometry, this.material)
    this.ring.name = 'objective-beacon-ring'
    this.ring.rotation.x = Math.PI / 2
    this.ring.position.y = 0.22

    this.stem = new THREE.Mesh(this.stemGeometry, this.material)
    this.stem.name = 'objective-beacon-stem'
    this.stem.position.y = 0.88

    this.leftChevron = new THREE.Mesh(this.chevronGeometry, this.material)
    this.leftChevron.name = 'objective-beacon-chevron-left'
    this.leftChevron.position.set(-0.26, 0, 0)
    this.leftChevron.rotation.z = -0.68

    this.rightChevron = new THREE.Mesh(this.chevronGeometry, this.material)
    this.rightChevron.name = 'objective-beacon-chevron-right'
    this.rightChevron.position.set(0.26, 0, 0)
    this.rightChevron.rotation.z = 0.68

    this.chevron.position.y = 1.82
    this.chevron.add(this.leftChevron, this.rightChevron)
    this.pulse.add(this.ring, this.stem, this.chevron)
    this.root.add(this.pulse)
    this.root.visible = false
  }

  /** Show the marker for a finite, nearby route waypoint, or hide it for menus/no target. */
  update(target: ObjectiveBeaconTarget | null, camera: THREE.Camera, frameSeconds: number, reducedMotion: boolean, playerPosition?: THREE.Vector3): void {
    if (this.disposed) return
    if (!target || !this.isFinitePosition(target.pos)) {
      this.root.visible = false
      return
    }

    const cameraPosition = camera.position
    const dx = target.pos.x - cameraPosition.x
    const dy = target.pos.y - cameraPosition.y
    const dz = target.pos.z - cameraPosition.z
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz) || dx * dx + dy * dy + dz * dz > MAX_DISTANCE * MAX_DISTANCE) {
      this.root.visible = false
      return
    }

    this.root.visible = true
    this.root.position.x = target.pos.x
    this.root.position.z = target.pos.z

    const near = !!playerPosition && this.isFinitePosition(playerPosition) &&
      playerPosition.distanceToSquared(target.pos) <= ARRIVAL_DISTANCE * ARRIVAL_DISTANCE
    this.stem.visible = !near
    this.chevron.visible = !near
    this.material.emissiveIntensity = near ? 0.2 : 0.55
    const staticMarker = reducedMotion || near
    const dt = Number.isFinite(frameSeconds) ? Math.min(Math.max(frameSeconds, 0), 0.1) : 0
    if (!staticMarker) this.time += dt

    const bob = staticMarker ? 0 : Math.sin(this.time * BOB_SPEED) * BOB_HEIGHT
    this.root.position.y = target.pos.y + BASE_HEIGHT + bob

    const pulse = near ? NEAR_SCALE : reducedMotion ? 1 : 1 + Math.sin(this.time * PULSE_SPEED) * PULSE_AMOUNT
    this.pulse.scale.setScalar(pulse)

    if (target.kind !== this.kind) this.setKind(target.kind)
    if (this.isFiniteQuaternion(camera.quaternion)) this.chevron.quaternion.copy(camera.quaternion)
  }

  /** Release the three shared geometry buffers and the single shared material exactly once. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.ringGeometry.dispose()
    this.stemGeometry.dispose()
    this.chevronGeometry.dispose()
    this.material.dispose()
  }

  private setKind(kind: string): void {
    this.kind = kind
    this.material.color.set(this.colorForKind(kind))
  }

  private colorForKind(kind: string): string {
    switch (kind) {
      case 'quiz':
      case 'activity':
        return '#65dff2'
      case 'boss':
        return '#ff6d67'
      case 'decision':
        return '#ffd35c'
      default:
        return '#92e36a'
    }
  }

  private isFinitePosition(pos: THREE.Vector3): boolean {
    return Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)
  }

  private isFiniteQuaternion(quaternion: THREE.Quaternion): boolean {
    return Number.isFinite(quaternion.x) && Number.isFinite(quaternion.y) && Number.isFinite(quaternion.z) && Number.isFinite(quaternion.w)
  }
}
