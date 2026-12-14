import * as THREE from 'three'
import { RAPIER, type Physics } from '../engine/physics'
import { CONFIG } from './config'

const C = CONFIG.camera
const SWEEP_RADIUS = 0.38
const COLLISION_CLEARANCE = 0.12
const MIN_CAMERA_DISTANCE = 0.02
const PORTRAIT_ASPECT = 0.82
const PORTRAIT_FOCUS_RAISE = 0.18
const TAU = Math.PI * 2

// A small fixed sphere-like stencil catches columns and wall edges that a centre ray misses.
// Values are local offsets in the camera's right/up plane; keeping this static avoids per-frame
// arrays and Vector3 allocations.
const SWEEP_SAMPLES = [
  [0, 0],
  [-1, 0], [1, 0],
  [0, -1], [0, 1],
  [-0.7071, -0.7071], [-0.7071, 0.7071],
  [0.7071, -0.7071], [0.7071, 0.7071],
] as const

function cameraObstacle(collider: RAPIER.Collider): boolean {
  // Sensors are gameplay triggers, not level geometry. The player collider itself is also passed
  // as Rapier's explicit exclusion below, so neither can pull the camera into its body.
  return !collider.isSensor()
}

function finite(value: number): boolean {
  return Number.isFinite(value)
}

function positiveFinite(value: number): boolean {
  return finite(value) && value > 0
}

function frameSeconds(value: number): number {
  return positiveFinite(value) ? Math.min(value, 0.1) : 0
}

function wrapAngle(value: number): number {
  if (!finite(value)) return 0
  return ((value + Math.PI) % TAU + TAU) % TAU - Math.PI
}

/**
 * Orbit follow camera. Yaw/pitch come from mouse, right stick or touch drag; the boom shortens
 * when level geometry is between the player and the camera so the player never disappears.
 */
export class FollowCamera {
  readonly camera = new THREE.PerspectiveCamera(C.fov, 1, 0.1, 500)
  yaw = 0
  pitch = 0.42
  private distance: number = C.distance
  private readonly focus = new THREE.Vector3()
  private readonly aim = new THREE.Vector3()
  private readonly direction = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly shakeOffset = new THREE.Vector3()
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  private shake = 0

  constructor(private readonly physics: Physics, private readonly exclude: RAPIER.Collider) {}

  addShake(amount: number): void {
    if (finite(amount) && amount > 0) this.shake = Math.min(1, this.shake + amount)
  }

  /** Snap without smoothing (spawn, respawn). */
  reset(target: THREE.Vector3, yaw = this.yaw): void {
    this.yaw = finite(yaw) ? wrapAngle(yaw) : 0
    this.focus.set(
      finite(target.x) ? target.x : 0,
      finite(target.y) ? target.y : 0,
      finite(target.z) ? target.z : 0,
    )
    this.distance = positiveFinite(C.distance) ? C.distance : 0
    this.update(target, { x: 0, y: 0 }, 0, true)
  }

  update(target: THREE.Vector3, look: { x: number; y: number }, frameTime: number, snap = false, reducedMotion = false): void {
    if (this.camera.fov !== C.fov) {
      this.camera.fov = C.fov
      this.camera.updateProjectionMatrix()
    }

    const dt = frameSeconds(frameTime)
    const lookX = finite(look.x) ? THREE.MathUtils.clamp(look.x, -Math.PI, Math.PI) : 0
    const lookY = finite(look.y) ? THREE.MathUtils.clamp(look.y, -Math.PI, Math.PI) : 0
    this.yaw = wrapAngle((finite(this.yaw) ? this.yaw : 0) - lookX)
    const currentPitch = finite(this.pitch) ? this.pitch : 0.42
    this.pitch = THREE.MathUtils.clamp(currentPitch + lookY, C.minPitch, C.maxPitch)

    const targetX = finite(target.x) ? target.x : this.focus.x
    const targetY = finite(target.y) ? target.y : this.focus.y
    const targetZ = finite(target.z) ? target.z : this.focus.z
    const height = finite(C.height) ? C.height * 0.45 : 0
    const portraitRaise = finite(this.camera.aspect) && this.camera.aspect > 0 && this.camera.aspect < PORTRAIT_ASPECT ? PORTRAIT_FOCUS_RAISE : 0
    this.aim.set(targetX, targetY + height + portraitRaise, targetZ)
    if (snap) this.focus.copy(this.aim)
    else {
      // Follow horizontally a bit tighter than vertically so jumps don't bounce the whole view.
      const follow = positiveFinite(C.follow) ? C.follow : 0
      const k = 1 - Math.exp(-follow * dt)
      const kv = 1 - Math.exp(-follow * 0.55 * dt)
      this.focus.x += (this.aim.x - this.focus.x) * k
      this.focus.z += (this.aim.z - this.focus.z) * k
      this.focus.y += (this.aim.y - this.focus.y) * kv
    }

    const sinYaw = Math.sin(this.yaw)
    const cosYaw = Math.cos(this.yaw)
    const sinPitch = Math.sin(this.pitch)
    const cosPitch = Math.cos(this.pitch)
    this.direction.set(sinYaw * cosPitch, sinPitch, cosYaw * cosPitch)
    // Orthonormal basis around the boom. The fixed ray stencil below approximates a sphere sweep.
    this.right.set(cosYaw, 0, -sinYaw)
    this.up.set(-sinYaw * sinPitch, cosPitch, -cosYaw * sinPitch)

    const normalDistance = positiveFinite(C.distance) ? C.distance : MIN_CAMERA_DISTANCE
    const wanted = this.clearDistance()
    const obstructed = wanted < normalDistance - MIN_CAMERA_DISTANCE
    const currentDistance = finite(this.distance) ? this.distance : wanted
    if (snap || wanted < currentDistance) {
      // Never hold the camera at an arbitrary minimum: a close wall must win, even when it leaves
      // less than the normal near-plane distance between the player and camera.
      this.distance = wanted
    } else {
      // Obstruction pulls in immediately; the clear-space recovery is deliberately damped to avoid
      // jitter when a column alternately enters and leaves one of the outer sweep rays.
      const recovery = positiveFinite(dt) ? 1 - Math.exp(-4 * dt) : 0
      this.distance = currentDistance + (wanted - currentDistance) * recovery
    }
    if (!finite(this.distance)) this.distance = MIN_CAMERA_DISTANCE

    this.camera.position.copy(this.focus).addScaledVector(this.direction, this.distance)
    this.camera.lookAt(this.focus)
    if (reducedMotion) {
      this.shake = 0
    } else if (this.shake > 0 && !obstructed) {
      const s = this.shake * this.shake * 0.35
      this.shakeOffset.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s)
      this.camera.position.add(this.shakeOffset)
    }
    this.shake = Math.max(0, this.shake - dt * 2.5)
  }

  private clearDistance(): number {
    const maxDistance = positiveFinite(C.distance) ? C.distance : 0
    if (maxDistance <= 0) return MIN_CAMERA_DISTANCE

    this.ray.dir.x = this.direction.x
    this.ray.dir.y = this.direction.y
    this.ray.dir.z = this.direction.z

    let nearest = maxDistance
    let blocked = false
    for (const sample of SWEEP_SAMPLES) {
      const offsetRight = sample[0] * SWEEP_RADIUS
      const offsetUp = sample[1] * SWEEP_RADIUS
      this.ray.origin.x = this.focus.x + this.right.x * offsetRight + this.up.x * offsetUp
      this.ray.origin.y = this.focus.y + this.right.y * offsetRight + this.up.y * offsetUp
      this.ray.origin.z = this.focus.z + this.right.z * offsetRight + this.up.z * offsetUp
      const hit = this.physics.world.castRay(this.ray, maxDistance, true, undefined, undefined, this.exclude, undefined, cameraObstacle)
      if (hit && finite(hit.timeOfImpact) && hit.timeOfImpact < nearest) {
        nearest = hit.timeOfImpact
        blocked = true
      }
      if (nearest <= MIN_CAMERA_DISTANCE) break
    }

    // The clearance is the near-plane/thickness guard. It is applied to the actual hit distance,
    // not as a global camera floor, so close geometry cannot be crossed by a 1.2 m clamp.
    return blocked ? Math.max(MIN_CAMERA_DISTANCE, nearest - COLLISION_CLEARANCE) : maxDistance
  }
}
