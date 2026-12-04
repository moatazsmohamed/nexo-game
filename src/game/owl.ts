import * as THREE from 'three'
import { getCompanion, type Companion, type CompanionId } from './companions'
import { applyRobotPose, buildRobotCompanion, robotPose, type RobotRig } from './robotCompanion'

type Wing = { side: number; shoulder: THREE.Group; tip: THREE.Group }
type Reaction = 'none' | 'success' | 'jump' | 'land' | 'fall'
const TAU = Math.PI * 2
const REACTION_TRANSITION = 0.12
const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
const reactionPriority = (reaction: Exclude<Reaction, 'none'>): number => reaction === 'fall' ? 3 : reaction === 'success' ? 2 : 1
const reactionDuration = (reaction: Exclude<Reaction, 'none'>): number => reaction === 'fall' ? 0.82 : reaction === 'success' ? 0.72 : reaction === 'jump' ? 0.42 : 0.38

/** Lightweight articulated owls. Only the logical root travels; the rig animates in place. */
export class Owl {
  readonly root = new THREE.Group()
  private readonly rig = new THREE.Group()
  private readonly head = new THREE.Group()
  private readonly tail = new THREE.Group()
  private readonly wings: Wing[] = []
  private readonly eyeGroups: THREE.Group[] = []
  private readonly feet: THREE.Group[] = []
  private readonly want = new THREE.Vector3()
  private readonly previousTarget = new THREE.Vector3()
  private readonly attention = new THREE.Vector3()
  private robot: RobotRig | null = null
  private body!: THREE.Mesh
  private eyes!: THREE.MeshStandardMaterial
  private companion: Companion
  private time = 0
  private phase = 0
  private flightMix = 1
  private speed = 0
  private hasTarget = false
  private hasAttention = false
  private reaction: Reaction = 'none'
  private reactionRemaining = 0
  private reactionLength = 0
  private reactionCooldown = 0
  private reactionTransitionRemaining = 0
  private reactionFromLift = 0
  private reactionFromWing = 0
  private reactionFromRoll = 0
  private reactionFromEye = 0
  private reactionCurrentLift = 0
  private reactionCurrentWing = 0
  private reactionCurrentRoll = 0
  private reactionCurrentEye = 0
  alert = false

  constructor(companionId: CompanionId | string = 'rafeeq') {
    this.companion = getCompanion(companionId)
    this.root.name = 'companion-root'
    this.rig.name = 'owl-rig'
    this.head.name = 'owl-head'
    this.tail.name = 'owl-tail'
    this.rig.rotation.order = 'YXZ'
    this.root.add(this.rig)
    this.build(this.companion)
  }

  get companionId(): CompanionId { return this.companion.id }

  setCompanion(id: CompanionId | string): void {
    const next = getCompanion(id)
    if (next.id === this.companion.id) return
    this.disposeModel()
    this.companion = next
    this.build(next)
    // Keep position, heading and flap phase: changing clothes must not teleport the companion.
    this.pose(0, false)
  }

  dispose(): void { this.disposeModel() }

  private build(companion: Companion): void {
    this.root.scale.setScalar(companion.scale)
    this.root.userData.companionId = companion.id
    this.root.userData.companionAccessory = companion.accessory
    // The robot companion is a machine, not an owl: it gets its own model on the same root, so
    // following, reactions and the attention system keep working unchanged.
    if (companion.id === 'robot') {
      this.root.scale.setScalar(1)
      this.robot = buildRobotCompanion(companion)
      this.rig.add(this.robot.root)
      this.eyes = this.robot.eyes[0].material as THREE.MeshStandardMaterial
      this.body = this.robot.root.getObjectByName('robot-shell') as THREE.Mesh ?? this.robot.eyes[0]
      this.pose(0, false)
      return
    }
    this.robot = null
    const body = new THREE.MeshStandardMaterial({ color: companion.color, roughness: 0.82 })
    const belly = new THREE.MeshStandardMaterial({ color: companion.belly, roughness: 0.85 })
    const dark = new THREE.MeshStandardMaterial({ color: '#1b1838', roughness: 0.65 })
    const beak = new THREE.MeshStandardMaterial({ color: '#ffb020', roughness: 0.7 })
    const accent = new THREE.MeshStandardMaterial({ color: companion.accent, roughness: 0.72 })
    this.eyes = new THREE.MeshStandardMaterial({ color: companion.eyeColor, emissive: companion.eyeColor, emissiveIntensity: 0.3, roughness: 0.4 })
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.rig) => {
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(x, y, z)
      mesh.castShadow = true
      parent.add(mesh)
      return mesh
    }
    this.body = add(new THREE.SphereGeometry(0.285, 16, 12), body, 0, -0.065, 0.015)
    this.body.name = 'owl-body'
    this.body.scale.set(1, 1.12, 0.9)
    add(new THREE.SphereGeometry(0.22, 12, 8), belly, 0, -0.1, -0.14).scale.set(1, 1.1, 0.6)
    this.head.position.set(0, 0.19, -0.015)
    this.head.rotation.set(0, 0, 0)
    this.rig.add(this.head)
    add(new THREE.SphereGeometry(0.245, 16, 12), body, 0, 0, 0, this.head).scale.set(1.06, 0.92, 0.9)
    for (const side of [-1, 1]) {
      const eye = new THREE.Group()
      eye.name = `owl-eye-${side < 0 ? 'left' : 'right'}`
      eye.position.set(side * 0.112, 0.015, -0.195)
      this.head.add(eye)
      add(new THREE.SphereGeometry(0.098, 10, 8), belly, 0, 0, 0, eye).scale.z = 0.45
      add(new THREE.SphereGeometry(0.066, 10, 8), this.eyes, 0, 0, -0.035, eye).scale.z = 0.5
      add(new THREE.SphereGeometry(0.031, 8, 6), dark, 0, 0, -0.065, eye).scale.z = 0.5
      this.eyeGroups.push(eye)
      add(new THREE.ConeGeometry(0.052, 0.14, 4), body, side * 0.17, 0.22, 0.015, this.head).rotation.z = -side * 0.3
      const shoulder = new THREE.Group()
      shoulder.name = `owl-wing-${side < 0 ? 'left' : 'right'}`
      shoulder.position.set(side * 0.255, 0.015, 0.035)
      this.rig.add(shoulder)
      const upper = add(new THREE.SphereGeometry(0.2, 10, 6), body, side * 0.17, 0, 0.02, shoulder)
      upper.scale.set(1.35, 0.32, 0.72)
      const tip = new THREE.Group()
      tip.name = `owl-wingtip-${side < 0 ? 'left' : 'right'}`
      tip.position.set(side * 0.35, 0, 0.025)
      shoulder.add(tip)
      const hand = add(new THREE.SphereGeometry(0.17, 8, 6), body, side * 0.1, 0, 0.025, tip)
      hand.scale.set(1.3, 0.28, 0.76)
      const featherGeometry = new THREE.SphereGeometry(0.1, 6, 4)
      for (let n = 0; n < 4; n += 1) {
        const feather = add(featherGeometry, n === 3 ? accent : body, side * (0.18 - n * 0.033), -0.014, 0.07 + n * 0.058, tip)
        feather.name = 'owl-primary-feather'
        feather.scale.set(2.1 - n * 0.16, 0.28, 0.43)
        feather.rotation.y = -side * (0.08 + n * 0.12)
      }
      this.wings.push({ side, shoulder, tip })
      const foot = new THREE.Group()
      foot.name = `owl-foot-${side < 0 ? 'left' : 'right'}`
      foot.position.set(side * 0.1, -0.34, -0.025)
      for (let n = -1; n <= 1; n += 1) {
        const toe = add(new THREE.SphereGeometry(0.025, 6, 4), beak, n * 0.026, 0, -0.025, foot)
        toe.scale.set(0.65, 0.6, 2)
      }
      this.rig.add(foot)
      this.feet.push(foot)
    }
    add(new THREE.ConeGeometry(0.045, 0.105, 4), beak, 0, -0.055, -0.235, this.head).rotation.x = -Math.PI / 2
    add(new THREE.TorusGeometry(0.195, 0.038, 6, 14), accent, 0, -0.01, -0.005).rotation.x = Math.PI / 2
    this.tail.position.set(0, -0.19, 0.19)
    this.tail.rotation.set(0, 0, 0)
    this.rig.add(this.tail)
    const tailGeometry = new THREE.SphereGeometry(0.1, 6, 4)
    for (let n = -1; n <= 1; n += 1) {
      const feather = add(tailGeometry, body, n * 0.065, -0.05, 0.075, this.tail)
      feather.scale.set(0.5, 0.35, 1.5)
      feather.rotation.y = n * 0.2
    }
    this.addAccessory(companion.accessory, accent, dark, (geo, mat, x, y, z) => {
      const onHead = !['cape', 'mail-satchel', 'scarf'].includes(companion.accessory)
      return add(geo, mat, x, y - (onHead ? 0.19 : 0), z + (onHead ? 0.015 : 0), onHead ? this.head : this.rig)
    })
    this.pose(0, false)
  }

  private addAccessory(accessory: string, accent: THREE.MeshStandardMaterial, dark: THREE.MeshStandardMaterial, add: (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => THREE.Mesh): void {
    switch (accessory) {
      case 'explorer-hat':
        add(new THREE.CylinderGeometry(0.31, 0.35, 0.08, 16), accent, 0, 0.37, 0)
        add(new THREE.CylinderGeometry(0.22, 0.25, 0.2, 12), accent, 0, 0.49, 0)
        add(new THREE.TorusGeometry(0.23, 0.025, 5, 12), dark, 0, 0.49, 0)
        break
      case 'round-glasses':
      case 'engineer-goggles':
        for (const side of [-1, 1]) {
          const glasses = add(new THREE.TorusGeometry(0.09, accessory === 'round-glasses' ? 0.018 : 0.028, 6, 14), accent, side * 0.112, 0.205, -0.29)
          if (accessory === 'engineer-goggles') glasses.scale.set(1.15, 0.8, 1)
        }
        add(new THREE.BoxGeometry(0.08, 0.02, 0.02), dark, 0, 0.205, -0.29)
        break
      case 'headphones': {
        const band = add(new THREE.TorusGeometry(0.27, 0.03, 6, 16, Math.PI), accent, 0, 0.24, 0)
        band.rotation.x = Math.PI / 2
        for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.075, 8, 6), dark, side * 0.27, 0.22, 0)
        break
      }
      case 'flower-crown':
        for (let n = 0; n < 5; n += 1) {
          const angle = (n / 4 - 0.5) * Math.PI * 0.75
          add(new THREE.SphereGeometry(0.06, 8, 6), accent, Math.sin(angle) * 0.23, 0.31 + Math.cos(angle) * 0.13, -0.015)
        }
        break
      case 'mail-satchel':
        add(new THREE.BoxGeometry(0.2, 0.22, 0.12), accent, 0.22, -0.07, -0.03).rotation.z = -0.18
        add(new THREE.TorusGeometry(0.25, 0.025, 5, 14, Math.PI), dark, 0.02, 0.03, 0.05).rotation.x = Math.PI / 2
        break
      case 'cape': {
        const cape = add(new THREE.ConeGeometry(0.35, 0.48, 5, 1, true), accent, 0, -0.06, 0.19)
        cape.rotation.x = Math.PI
        cape.scale.set(0.9, 1, 0.5)
        break
      }
      case 'moon-star':
        add(new THREE.TorusGeometry(0.08, 0.028, 6, 12, Math.PI * 1.5), accent, -0.11, 0.34, -0.2).rotation.z = Math.PI / 2
        add(new THREE.OctahedronGeometry(0.065, 0), accent, 0.1, 0.35, -0.2)
        break
      case 'sailor-cap':
        add(new THREE.CylinderGeometry(0.26, 0.29, 0.07, 14), accent, 0, 0.4, 0)
        add(new THREE.SphereGeometry(0.18, 12, 8), accent, 0, 0.46, 0).scale.set(1, 0.45, 0.8)
        add(new THREE.BoxGeometry(0.17, 0.035, 0.02), dark, 0, 0.4, -0.17)
        break
      case 'star-antenna':
      case 'robot-antenna':
        add(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6), accent, 0, 0.46, 0)
        if (accessory === 'star-antenna') add(new THREE.OctahedronGeometry(0.075, 0), accent, 0, 0.57, 0)
        else {
          add(new THREE.SphereGeometry(0.06, 8, 6), accent, 0, 0.57, 0)
          add(new THREE.BoxGeometry(0.25, 0.04, 0.035), dark, 0, 0.34, -0.16)
        }
        break
      case 'scarf':
        add(new THREE.BoxGeometry(0.075, 0.18, 0.045), accent, -0.1, -0.1, -0.23).rotation.z = 0.2
        break
    }
  }

  private disposeModel(): void {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    this.rig.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      geometries.add(object.geometry)
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
    })
    this.rig.clear()
    this.head.clear()
    this.tail.clear()
    this.robot = null
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    this.wings.length = this.eyeGroups.length = this.feet.length = 0
  }

  private anchor(target: THREE.Vector3, facing: number, flying: boolean): void {
    this.want.copy(target)
    if (flying) {
      this.want.x += -Math.cos(facing) * 1.1 + Math.sin(facing) * 0.4
      this.want.z += Math.sin(facing) * 1.1 + Math.cos(facing) * 0.4
      this.want.y += 0.95
    }
  }

  /** Brief, in-place feedback. Higher-priority reactions replace lower ones; pickup celebrations cool down. */
  react(event: 'success' | 'jump' | 'land' | 'fall'): void {
    if (event === 'success' && this.reactionCooldown > 0) return
    if (this.reaction !== 'none') {
      const currentPriority = reactionPriority(this.reaction)
      const nextPriority = reactionPriority(event)
      if (nextPriority < currentPriority || (nextPriority === currentPriority && event === this.reaction)) return
      this.reactionFromLift = this.reactionCurrentLift
      this.reactionFromWing = this.reactionCurrentWing
      this.reactionFromRoll = this.reactionCurrentRoll
      this.reactionFromEye = this.reactionCurrentEye
      this.reactionTransitionRemaining = REACTION_TRANSITION
    }
    this.reaction = event
    this.reactionLength = reactionDuration(event)
    this.reactionRemaining = this.reactionLength
    if (event === 'success') this.reactionCooldown = 0.82
  }

  /** Point the eyes/head at a world-space station without allocating during animation frames. */
  setAttention(target: THREE.Vector3 | null): void {
    if (target === null) {
      this.hasAttention = false
      return
    }
    this.attention.copy(target)
    this.hasAttention = true
  }

  update(frameSeconds: number, target: THREE.Vector3, facing: number, reducedMotion: boolean, flying = true): void {
    const dt = Number.isFinite(frameSeconds) ? THREE.MathUtils.clamp(frameSeconds, 0, 0.05) : 0
    if (!Number.isFinite(facing)) facing = this.root.rotation.y
    this.anchor(target, facing, flying)
    const targetSpeed = this.hasTarget && dt > 0 ? Math.min(22, Math.hypot(target.x - this.previousTarget.x, target.z - this.previousTarget.z) / dt) : 0
    this.speed = damp(this.speed, targetSpeed, 6, dt)
    this.previousTarget.copy(target)
    this.time += dt
    this.phase = (this.phase + dt * TAU * (2.55 + Math.min(1, this.speed / 10) * 0.95)) % TAU
    if (dt > 0) {
      this.reactionCooldown = Math.max(0, this.reactionCooldown - dt)
      this.reactionTransitionRemaining = Math.max(0, this.reactionTransitionRemaining - dt)
      if (this.reactionRemaining > 0) {
        this.reactionRemaining = Math.max(0, this.reactionRemaining - dt)
        if (this.reactionRemaining === 0) {
          this.reaction = 'none'
          this.reactionLength = 0
        }
      }
    }
    this.flightMix = damp(this.flightMix, flying ? 1 : 0, 9, dt)
    const dx = this.want.x - this.root.position.x
    const dz = this.want.z - this.root.position.z
    const gap = this.root.position.distanceToSquared(this.want)
    let snapped = false
    if (!this.hasTarget || gap > 144) {
      this.root.position.copy(this.want)
      this.root.rotation.y = facing
      this.flightMix = flying ? 1 : 0
      this.speed = 0
      this.hasTarget = true
      snapped = true
    } else if (!flying && this.flightMix < 0.015) {
      this.root.position.copy(this.want)
    } else {
      this.root.position.lerp(this.want, 1 - Math.exp(-(flying ? 6 + this.speed * 0.24 : 24) * dt))
    }
    // Travel leads in flight, idle retains heading, and a perched bird turns with its shoulder.
    const heading = flying
      ? (!snapped && Math.hypot(dx, dz) > 0.18 ? Math.atan2(-dx, -dz) : this.root.rotation.y)
      : facing
    const turn = shortest(heading - this.root.rotation.y)
    const yawStep = turn * (1 - Math.exp(-8 * dt))
    this.root.rotation.y += yawStep
    const bank = dt > 0 ? THREE.MathUtils.clamp(-yawStep / dt * 0.06, -0.3, 0.3) : 0
    this.pose(dt, reducedMotion, bank)
    this.root.userData.flightState = flying ? 'flying' : 'perched'
    this.root.userData.flightSpeed = this.speed
    this.root.userData.flapPhase = this.phase
    this.root.userData.owlReaction = this.reaction
  }

  private pose(dt: number, reducedMotion: boolean, bank = 0): void {
    const mix = this.flightMix
    const energy = Math.min(1, this.speed / 10)
    const wave = Math.sin(this.phase) + 0.16 * Math.sin(this.phase * 2)
    const reactionProgress = this.reactionLength > 0 ? THREE.MathUtils.clamp(1 - this.reactionRemaining / this.reactionLength, 0, 1) : 1
    const reactionPulse = this.reaction === 'none' ? 0 : Math.sin(reactionProgress * Math.PI)
    let reactionLift = 0
    let reactionWing = 0
    let reactionRoll = 0
    let reactionEye = 0
    if (!reducedMotion) {
      if (this.reaction === 'success') {
        reactionLift = reactionPulse * 0.006
        reactionWing = reactionPulse * 0.18
        reactionRoll = reactionPulse * 0.035
        reactionEye = reactionPulse * 0.18
      } else if (this.reaction === 'jump') {
        reactionLift = reactionPulse * 0.012
        reactionWing = reactionPulse * 0.12
        reactionRoll = reactionPulse * 0.018
      } else if (this.reaction === 'land') {
        reactionLift = -reactionPulse * 0.006
        reactionWing = -reactionPulse * 0.1
        reactionRoll = -reactionPulse * 0.018
      } else if (this.reaction === 'fall') {
        reactionLift = -reactionPulse * 0.008
        reactionWing = -reactionPulse * 0.14
        reactionRoll = -reactionPulse * 0.045
        reactionEye = reactionPulse * 0.1
      }
    } else if (this.reaction === 'success' || this.reaction === 'fall') {
      reactionEye = reactionPulse * 0.07
      reactionRoll = (this.reaction === 'success' ? 1 : -1) * reactionPulse * 0.018
    }
    const reactionTransition = this.reactionTransitionRemaining > 0
      ? THREE.MathUtils.clamp(1 - this.reactionTransitionRemaining / REACTION_TRANSITION, 0, 1)
      : 1
    reactionLift = this.reactionFromLift + (reactionLift - this.reactionFromLift) * reactionTransition
    reactionWing = this.reactionFromWing + (reactionWing - this.reactionFromWing) * reactionTransition
    reactionRoll = this.reactionFromRoll + (reactionRoll - this.reactionFromRoll) * reactionTransition
    reactionEye = this.reactionFromEye + (reactionEye - this.reactionFromEye) * reactionTransition
    this.reactionCurrentLift = reactionLift
    this.reactionCurrentWing = reactionWing
    this.reactionCurrentRoll = reactionRoll
    this.reactionCurrentEye = reactionEye
    this.rig.position.set(0, reducedMotion ? 0 : mix * Math.sin(this.phase - 0.7) * 0.018 + Math.sin(this.time * 1.8) * 0.009 + reactionLift, 0)
    this.rig.rotation.x = damp(this.rig.rotation.x, reducedMotion ? 0 : -energy * 0.18 * mix, 8, dt)
    this.rig.rotation.z = damp(this.rig.rotation.z, reducedMotion ? 0 : bank * mix, 7, dt)
    let attentionYaw = 0
    let attentionPitch = 0
    if (this.hasAttention) {
      const rootYaw = this.root.rotation.y
      const cosYaw = Math.cos(rootYaw)
      const sinYaw = Math.sin(rootYaw)
      const scale = Math.max(Math.abs(this.root.scale.x), 0.001)
      const headWorldX = this.root.position.x + sinYaw * this.head.position.z * scale
      const headWorldZ = this.root.position.z + cosYaw * this.head.position.z * scale
      const dx = this.attention.x - headWorldX
      const dz = this.attention.z - headWorldZ
      const localX = (cosYaw * dx - sinYaw * dz) / scale
      const localZ = (sinYaw * dx + cosYaw * dz) / scale
      const horizontal = Math.hypot(localX, localZ)
      if (horizontal > 0.001) attentionYaw = THREE.MathUtils.clamp(Math.atan2(-localX, -localZ), -0.52, 0.52)
      attentionPitch = THREE.MathUtils.clamp(Math.atan2((this.attention.y - this.root.position.y) / scale - this.rig.position.y - this.head.position.y, Math.max(horizontal, 0.001)), -0.3, 0.3)
    }
    const idleYaw = reducedMotion ? 0 : Math.sin(this.time * 0.7) * 0.1 * (1 - energy * 0.6)
    const idlePitch = reducedMotion ? 0 : Math.sin(this.time * 1.1) * 0.035
    this.head.rotation.y = damp(this.head.rotation.y, THREE.MathUtils.clamp(attentionYaw + idleYaw, -0.58, 0.58), 7, dt)
    this.head.rotation.x = damp(this.head.rotation.x, THREE.MathUtils.clamp(attentionPitch + (reducedMotion ? 0 : -this.rig.rotation.x * 0.5 + idlePitch), -0.36, 0.36), 7, dt)
    this.head.rotation.z = damp(this.head.rotation.z, reactionRoll, 7, dt)
    this.tail.rotation.x = reducedMotion ? 0 : -0.12 - energy * 0.2 * mix + Math.sin(this.phase - 0.9) * 0.08 * mix
    this.tail.rotation.y = reducedMotion ? 0 : -this.rig.rotation.z * 0.65
    if (this.robot) applyRobotPose(this.robot, robotPose(this.time, mix > 0.25, reducedMotion))
    else this.body.scale.y = 1.12 + (reducedMotion ? 0 : Math.sin(this.time * 2) * 0.008 + reactionPulse * 0.012)
    const blinkTime = this.time % 4.7
    const blink = !reducedMotion && blinkTime < 0.16 ? Math.sin(blinkTime / 0.16 * Math.PI) : 0
    for (const eye of this.eyeGroups) eye.scale.y = Math.max(0.06, 1 - blink * 0.97 - reactionEye)
    const stretch = reducedMotion ? 0 : Math.pow(Math.max(0, Math.sin(this.time * 0.8)), 12) * 0.1 * (1 - mix)
    for (const { side, shoulder, tip } of this.wings) {
      const flap = reducedMotion ? 0.15 : 0.12 + wave * (0.67 + energy * 0.12) + reactionWing
      shoulder.rotation.z = side * (-0.76 * (1 - mix) + flap * mix + stretch)
      shoulder.rotation.y = -side * 1.12 * (1 - mix) + (reducedMotion ? 0 : side * Math.cos(this.phase) * 0.12 * mix)
      shoulder.rotation.x = reducedMotion ? 0 : Math.cos(this.phase - 0.25) * 0.1 * mix
      tip.rotation.z = side * ((reducedMotion ? 0.12 : 0.12 + Math.sin(this.phase - 0.6) * 0.3) * mix + 0.18 * (1 - mix))
      tip.rotation.y = reducedMotion ? 0 : side * Math.cos(this.phase - 0.8) * 0.16 * mix
    }
    for (const foot of this.feet) foot.rotation.x = -0.65 * mix
    this.eyes.emissiveIntensity = this.alert ? 0.75 : 0.3
  }

  /** Reset following after spawn/teleport; cosmetic motion never drags a bird across the whole map. */
  snap(target: THREE.Vector3, facing = 0, flying = true): void {
    this.anchor(target, facing, flying)
    this.root.position.copy(this.want)
    this.root.rotation.set(0, facing, 0)
    this.previousTarget.copy(target)
    this.hasTarget = true
    this.speed = 0
    this.flightMix = flying ? 1 : 0
    this.hasAttention = false
    this.attention.set(0, 0, 0)
    this.reaction = 'none'
    this.reactionRemaining = 0
    this.reactionLength = 0
    this.reactionCooldown = 0
    this.reactionTransitionRemaining = 0
    this.reactionFromLift = 0
    this.reactionFromWing = 0
    this.reactionFromRoll = 0
    this.reactionFromEye = 0
    this.reactionCurrentLift = 0
    this.reactionCurrentWing = 0
    this.reactionCurrentRoll = 0
    this.reactionCurrentEye = 0
    this.root.userData.owlReaction = 'none'
    this.rig.position.set(0, 0, 0)
    this.rig.rotation.set(0, 0, 0)
    this.head.rotation.set(0, 0, 0)
    this.pose(0, false)
    this.root.userData.flapPhase = this.phase
  }
}
