import * as THREE from 'three'
import { RAPIER, type Physics } from '../engine/physics'
import { CONFIG } from './config'
import { tuning } from './tuning'
import type { Hero } from '../engine/heroes'
import { populateNewHero, type HeroRig, type LimbRig } from './heroModel'
import { addOutfitBadge, addOutfitHat, outfitFor, type Outfit } from './outfits'
import { addGlasses, DEFAULT_ACCESSORIES, resolveHat, type Accessories } from './accessories'
import { EMOTE_SECONDS, emotePose, type EmoteId, type EmotePose } from './emotes'
/** Moving platforms the player can ride (none in this level, kept for the controller). */
export type MovingPlatform = { body: RAPIER.RigidBody; delta: THREE.Vector3; half: THREE.Vector3 }

export type PlayerIntent = { moveX: number; moveY: number; sprint: boolean; jumpPressed: boolean; jumpHeld: boolean; dashPressed: boolean }
export type PlayerEvent = { type: 'jump' } | { type: 'land'; impact: number } | { type: 'dash' }

const P = CONFIG.player
const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2

/**
 * Third-person character on Rapier's KinematicCharacterController: the controller resolves
 * collisions, slopes, steps and ground snapping; this class owns the "game feel" (acceleration,
 * coyote time, jump buffering, variable jump height, dash, moving-platform carry).
 */
export class Player {
  readonly root = new THREE.Group()
  readonly body: RAPIER.RigidBody
  readonly collider: RAPIER.Collider
  readonly velocity = new THREE.Vector3()
  grounded = false
  facing = 0
  private readonly controller: RAPIER.KinematicCharacterController
  private readonly model = new THREE.Group()
  private rig: HeroRig | null = null
  private heroId: Hero | null = null
  private outfit: Outfit = outfitFor(null)
  private accessories: Accessories = { ...DEFAULT_ACCESSORIES }
  private emoteId: EmoteId | null = null
  private emoteT = 0
  private readonly shadow: THREE.Mesh
  private coyote = 0
  private jumpBuffer = 0
  private jumping = false
  private dashTime = 0
  private dashCooldown = 0
  private squash = 0
  private landingPulse = 0
  private cycle = 0
  private motionSpeed = 0
  private resolvedSpeed = 0
  private resolvedSpeedAge = Number.POSITIVE_INFINITY
  private groundBlend = 0
  private moveBlend = 0
  private dashBlend = 0
  private platform?: MovingPlatform
  /** Last position where the player stood on solid, static ground (respawn point after a fall). */
  readonly safe = new THREE.Vector3()
  private safeTimer = 0

  constructor(private readonly physics: Physics, spawn: THREE.Vector3, private readonly movers: MovingPlatform[]) {
    const world = physics.world
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z))
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(P.halfHeight, P.radius).setFriction(0), this.body)
    this.controller = world.createCharacterController(0.02)
    this.controller.enableAutostep(0.4, 0.25, false)
    this.controller.enableSnapToGround(0.35)
    this.controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(50))
    this.controller.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(35))
    this.controller.setApplyImpulsesToDynamicBodies(true)
    this.safe.copy(spawn)

    this.root.position.copy(spawn)
    this.model.rotation.order = 'YXZ'
    this.setHero('boy')
    this.root.add(this.model)
    physics.bind(this.body, this.root)

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(P.radius * 1.25, 24),
      new THREE.MeshBasicMaterial({ color: '#1d1a2a', transparent: true, opacity: 0.35, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.renderOrder = 1
  }

  get shadowMesh(): THREE.Mesh {
    return this.shadow
  }

  get position(): THREE.Vector3 {
    const t = this.body.translation()
    return new THREE.Vector3(t.x, t.y, t.z)
  }

  get dashing(): boolean {
    return this.dashTime > 0
  }

  /** HUD-only view of the actual fixed-step cooldown; menus never advance this timer. */
  get dashReadiness(): number {
    if (this.dashCooldown <= 0) return 1
    if (!Number.isFinite(this.dashCooldown) || !Number.isFinite(P.dashCooldown) || P.dashCooldown <= 0) return 0
    return THREE.MathUtils.clamp(1 - this.dashCooldown / P.dashCooldown, 0, 1)
  }

  /** One fixed step. `cameraYaw` makes stick/WASD movement camera-relative. */
  step(dt: number, intent: PlayerIntent, cameraYaw: number, events: PlayerEvent[]): void {
    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw))
    const right = new THREE.Vector3().crossVectors(forward, UP)
    const wish = new THREE.Vector3().addScaledVector(right, intent.moveX).addScaledVector(forward, intent.moveY)
    const wishLen = Math.min(1, wish.length())
    if (wishLen > 0.01) wish.normalize()

    this.coyote = this.grounded ? P.coyoteTime : Math.max(0, this.coyote - dt)
    this.jumpBuffer = intent.jumpPressed ? P.jumpBuffer : Math.max(0, this.jumpBuffer - dt)
    this.dashCooldown = Math.max(0, this.dashCooldown - dt)

    // A valid jump takes priority over a dash; do not let the dash outlive its input buffer.
    const jumpReady = this.jumpBuffer > 0 && this.coyote > 0
    if (jumpReady) this.dashTime = 0

    if (intent.dashPressed && this.dashCooldown <= 0 && !jumpReady) {
      tuning.activate('dash')
      const dir = wishLen > 0.01 ? wish : new THREE.Vector3(-Math.sin(this.facing), 0, -Math.cos(this.facing))
      this.facing = Math.atan2(-dir.x, -dir.z)
      this.velocity.set(dir.x * P.dashSpeed, Math.max(this.velocity.y, 0), dir.z * P.dashSpeed)
      this.dashTime = P.dashTime
      this.dashCooldown = P.dashCooldown
      events.push({ type: 'dash' })
    }

    if (this.dashTime > 0) {
      this.dashTime -= dt
      this.velocity.y = Math.max(this.velocity.y, 0)
    } else {
      const speed = (intent.sprint ? P.sprintSpeed : P.walkSpeed) * wishLen
      const control = this.grounded ? 1 : P.airControl
      const target = wish.clone().multiplyScalar(speed)
      const horizontal = new THREE.Vector3(this.velocity.x, 0, this.velocity.z)
      horizontal.lerp(target, 1 - Math.exp(-(P.acceleration / 6) * control * dt))
      this.velocity.x = horizontal.x
      this.velocity.z = horizontal.z

      if (jumpReady) {
        tuning.activate('jump')
        this.velocity.y = P.jumpSpeed
        this.jumping = true
        this.jumpBuffer = 0
        this.coyote = 0
        this.grounded = false
        this.platform = undefined
        this.squash = -0.35
        events.push({ type: 'jump' })
      }
      const rising = this.velocity.y > 0
      const gravity = rising && this.jumping && !intent.jumpHeld ? P.lowJumpGravity : P.gravity
      this.velocity.y = Math.max(P.maxFall, this.velocity.y + gravity * dt)
    }

    const desired = this.velocity.clone().multiplyScalar(dt)
    if (this.platform) desired.add(this.platform.delta)
    this.controller.computeColliderMovement(this.collider, desired)
    const moved = this.controller.computedMovement()
    const wasGrounded = this.grounded
    this.grounded = this.controller.computedGrounded()

    // Bumped a ceiling: stop rising. Hit a wall mid-dash: end the dash.
    if (this.velocity.y > 0 && moved.y < desired.y - 1e-3) this.velocity.y = 0
    if (this.grounded) {
      if (!wasGrounded && this.velocity.y < -6) {
        const impact = Math.min(1, -this.velocity.y / 30)
        events.push({ type: 'land', impact })
        this.squash = Math.min(0.45, -this.velocity.y / 60)
        this.landingPulse = Math.max(this.landingPulse, impact)
      }
      if (this.velocity.y < 0) this.velocity.y = -1
      this.jumping = false
    }

    const cur = this.body.translation()
    const next = { x: cur.x + moved.x, y: cur.y + moved.y, z: cur.z + moved.z }
    this.body.setNextKinematicTranslation(next)
    this.platform = this.grounded ? this.findPlatform(next) : undefined

    // Animation and facing use resolved controller movement, not input or retained velocity. This
    // keeps a player pressed against a wall from running in place or snapping through pi.
    const moveDt = finitePositive(dt) ? dt : 1 / 60
    const resolvedX = moved.x / moveDt
    const resolvedZ = moved.z / moveDt
    this.resolvedSpeed = finiteNumber(Math.hypot(resolvedX, resolvedZ)) ? Math.min(40, Math.hypot(resolvedX, resolvedZ)) : 0
    this.resolvedSpeedAge = 0
    if (this.resolvedSpeed > 0.025 && this.dashTime <= 0) {
      const targetYaw = Math.atan2(-resolvedX, -resolvedZ)
      this.facing = dampAngle(this.facing, targetYaw, P.turnSpeed, moveDt)
    }

    if (this.grounded && !this.platform) {
      this.safeTimer += dt
      if (this.safeTimer > 0.4) this.safe.set(next.x, next.y + 0.2, next.z)
    } else {
      this.safeTimer = 0
    }
  }

  private findPlatform(pos: { x: number; y: number; z: number }): MovingPlatform | undefined {
    const feet = pos.y - P.halfHeight - P.radius
    return this.movers.find(m => {
      const c = m.body.translation()
      const top = c.y + m.half.y
      return Math.abs(feet - top) < 0.2 && Math.abs(pos.x - c.x) < m.half.x + P.radius * 0.6 && Math.abs(pos.z - c.z) < m.half.z + P.radius * 0.6
    })
  }

  /** Teleport (respawn). Clears velocity and interpolation so the camera does not streak. */
  teleport(to: THREE.Vector3): void {
    this.body.setTranslation(to, true)
    this.body.setNextKinematicTranslation(to)
    this.velocity.set(0, 0, 0)
    this.platform = undefined
    this.dashTime = 0
    this.root.position.copy(to)
    this.physics.snap(this.body)
  }

  /** Fresh drill/campaign entry, unlike ordinary checkpoints which preserve dash cooldown. */
  resetMovement(to: THREE.Vector3): void {
    this.teleport(to)
    this.safe.copy(to)
    this.grounded = false
    this.coyote = this.jumpBuffer = this.dashCooldown = this.safeTimer = 0
    this.jumping = false
    this.emoteId = null
    this.emoteT = 0
    this.facing = 0
  }

  /** Knock the player away from a hazard. */
  knockback(from: THREE.Vector3): void {
    const away = this.position.sub(from).setY(0)
    if (away.lengthSq() < 1e-4) away.set(1, 0, 0)
    away.normalize().multiplyScalar(9)
    this.velocity.set(away.x, 7, away.z)
    this.dashTime = 0
    this.grounded = false
    this.platform = undefined
  }

  /** Visual-only animation, once per rendered frame after `physics.sync()`. */
  animate(frameSeconds: number, time: number, invulnerable: boolean, ground: number | null, reducedMotion = false): void {
    const seconds = cosmeticSeconds(frameSeconds)
    const clock = finiteNumber(time) ? time : 0
    const rig = this.rig
    if (!rig) return

    // An emote plays over the normal pose for a second or two and never blocks movement. Leaving
    // the ground ends it, so a jump always reads as a jump.
    let emote: EmotePose | null = null
    if (this.emoteId) {
      this.emoteT += seconds
      if (this.emoteT >= EMOTE_SECONDS[this.emoteId] || !this.grounded) this.emoteId = null
      else emote = emotePose(this.emoteId, this.emoteT, reducedMotion)
    }

    this.model.position.x = 0
    this.model.position.z = 0
    this.model.rotation.y = (finiteNumber(this.facing) ? this.facing : 0) + (emote ? emote.spin : 0)

    // Render can continue while the fixed loop is paused. Do not let the last fixed-step speed
    // keep the gait running in place: a fresh resolved displacement is only trusted briefly.
    const freshResolvedSpeed = this.resolvedSpeedAge <= 0.08 ? this.resolvedSpeed : 0
    this.motionSpeed = dampNumber(this.motionSpeed, freshResolvedSpeed, 10, seconds)
    this.resolvedSpeedAge += seconds
    this.groundBlend = dampNumber(this.groundBlend, this.grounded ? 1 : 0, 12, seconds)
    this.moveBlend = dampNumber(this.moveBlend, THREE.MathUtils.clamp(this.motionSpeed / P.sprintSpeed, 0, 1), 9, seconds)
    this.dashBlend = dampNumber(this.dashBlend, this.dashing ? 1 : 0, 18, seconds)
    this.landingPulse = dampNumber(this.landingPulse, 0, 11, seconds)

    const motionAmount = reducedMotion ? this.moveBlend * 0.22 : this.moveBlend
    if (!reducedMotion && this.groundBlend > 0.01 && this.motionSpeed > 0.025) {
      this.cycle = wrapPhase(this.cycle + seconds * Math.min(40, this.motionSpeed) * 1.6)
    }
    const phase = Math.sin(this.cycle)
    const opposite = Math.sin(this.cycle + Math.PI)
    const runRatio = smoothstep(P.walkSpeed * 0.65, P.sprintSpeed, this.motionSpeed)
    const stride = motionAmount * (0.45 + runRatio * 0.3)
    const air = 1 - this.groundBlend
    const dash = reducedMotion ? 0 : this.dashBlend
    const airborneArm = air * 0.25
    const airborneLeg = air * 0.18
    const armTargets = [opposite * stride + airborneArm + dash * 0.12, phase * stride - airborneArm - dash * 0.12]
    const legTargets = [phase * stride * 1.15 - airborneLeg - dash * 0.1, opposite * stride * 1.15 + airborneLeg + dash * 0.1]

    rig.arms.forEach((limb, i) => {
      const arm = emote ? emote.armX[i] : armTargets[i]
      limb.upper.rotation.x = dampNumber(limb.upper.rotation.x, arm, 18, seconds)
      limb.upper.rotation.z = dampNumber(limb.upper.rotation.z, emote ? emote.armZ[i] : 0, 18, seconds)
      limb.lower.rotation.x = dampNumber(limb.lower.rotation.x, emote ? arm * 0.06 : arm * 0.34, 20, seconds)
      limb.end.rotation.x = dampNumber(limb.end.rotation.x, emote ? arm * 0.06 : arm * 0.12, 22, seconds)
    })
    rig.legs.forEach((limb, i) => {
      limb.upper.rotation.x = dampNumber(limb.upper.rotation.x, legTargets[i], 18, seconds)
      limb.lower.rotation.x = dampNumber(limb.lower.rotation.x, -Math.max(0, legTargets[i]) * (0.48 + runRatio * 0.25), 20, seconds)
      limb.end.rotation.x = dampNumber(limb.end.rotation.x, legTargets[i] * 0.12, 22, seconds)
    })

    this.squash = dampNumber(this.squash, 0, 10, seconds)
    const stretch = this.grounded ? 0 : THREE.MathUtils.clamp(this.velocity.y / 60, -0.12, 0.18)
    const s = 1 - this.squash + stretch
    this.model.scale.set(1 / Math.sqrt(Math.max(s, 0.5)), s, 1 / Math.sqrt(Math.max(s, 0.5)))

    // Breath and root bob are deliberately bounded and vertical-only. Reduced motion removes all
    // idle bob and secondary motion while retaining a readable, quiet walking pose.
    const breath = reducedMotion ? 0 : Math.sin(clock * 2.1) * 0.014 * (1 - this.moveBlend)
    const bob = reducedMotion ? 0 : Math.abs(Math.sin(this.cycle)) * 0.065 * this.moveBlend * this.groundBlend
    this.model.position.y = THREE.MathUtils.clamp(breath + bob - this.landingPulse * 0.035, -0.08, 0.1)
    this.model.rotation.x = dampNumber(this.model.rotation.x, -Math.min(0.24, this.motionSpeed / 42) * (1 + dash * 0.65), 12, seconds)
    rig.body.rotation.z = dampNumber(rig.body.rotation.z, reducedMotion ? 0 : Math.sin(clock * 1.8) * 0.012 * (1 - this.moveBlend), 9, seconds)
    rig.head.rotation.z = dampNumber(rig.head.rotation.z, reducedMotion ? 0 : Math.sin(clock * 1.7 + 0.6) * 0.018 * (1 - this.moveBlend), 10, seconds)
    rig.body.rotation.x = dampNumber(rig.body.rotation.x, emote ? emote.lean : 0, 12, seconds)
    rig.head.rotation.x = dampNumber(rig.head.rotation.x, emote ? emote.head : 0, 12, seconds)
    rig.scarf.rotation.x = dampNumber(rig.scarf.rotation.x, reducedMotion ? 0 : 0.12 + phase * motionAmount * 0.16 + dash * 0.25, 13, seconds)
    if (rig.ponytail) rig.ponytail.rotation.x = dampNumber(rig.ponytail.rotation.x, reducedMotion ? 0 : -0.12 - opposite * motionAmount * 0.18 - dash * 0.12, 12, seconds)

    this.model.visible = !invulnerable || Math.floor(clock * 16) % 2 === 0

    // Blob shadow: always-on depth cue for platforming, even with real shadows disabled.
    if (ground === null) {
      this.shadow.visible = false
    } else {
      const feet = this.root.position.y - P.halfHeight - P.radius
      const height = Math.max(0, feet - ground)
      this.shadow.visible = height < 14
      this.shadow.position.set(this.root.position.x, ground + 0.03, this.root.position.z)
      const k = THREE.MathUtils.clamp(1 - height / 14, 0.25, 1)
      this.shadow.scale.setScalar(k)
      ;(this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.38 * k
    }
  }

  /**
   * Rebuild the avatar. The two original heroes are drawn here (boy: curly hair + orange scarf;
   * girl: ponytail + yellow scarf); the three extra heroes get their costume from heroModel.ts.
   */
  setHero(hero: Hero): void {
    if (this.heroId === hero) return
    this.heroId = hero
    this.rebuildAvatar()
  }

  /** The island's clothes on the same hero: movement, collider and joints stay untouched. */
  setOutfit(outfit: Outfit): void {
    if (this.outfit.id === outfit.id) return
    this.outfit = outfit
    if (this.heroId) this.rebuildAvatar()
  }

  /** Play one emote over the normal pose. Movement, jumping and input keep working. */
  playEmote(id: EmoteId): void {
    this.emoteId = id
    this.emoteT = 0
  }

  /** Glasses and hat the player picked; they sit on top of whatever island outfit is on. */
  setAccessories(accessories: Accessories): void {
    if (this.accessories.glasses === accessories.glasses && this.accessories.hat === accessories.hat) return
    this.accessories = { ...accessories }
    if (this.heroId) this.rebuildAvatar()
  }

  private rebuildAvatar(): void {
    const hero = this.heroId
    if (!hero) return
    const outfit = this.outfit
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    this.model.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      geometries.add(object.geometry)
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    this.model.clear()
    this.model.position.set(0, 0, 0)
    this.model.rotation.set(0, 0, 0)
    this.model.scale.set(1, 1, 1)
    if (hero !== 'boy' && hero !== 'girl') {
      this.rig = populateNewHero(this.model, hero, outfit, this.accessories)
      return
    }
    const m = (color: string, rough = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: rough })
    const skin = m('#c98a5e', 0.6)
    const hair = m('#2a1a12', 0.8)
    const hoodie = m(outfit.cloth)
    const scarf = m(outfit.accent)
    const pants = m(outfit.trousers)
    const shoe = m('#f4f1ea', 0.5)
    const eye = m('#1b1838', 0.3)
    const glow = new THREE.MeshStandardMaterial({ color: '#7ef9ff', emissive: '#7ef9ff', emissiveIntensity: 1.2 })
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(x, y, z)
      if (name) mesh.name = name
      mesh.castShadow = true
      parent.add(mesh)
      return mesh
    }
    const joint = (name: string, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Object3D => {
      const object = new THREE.Group()
      object.name = name
      object.userData.joint = name.split('-')[0]
      object.userData.role = name
      object.position.set(x, y, z)
      parent.add(object)
      return object
    }
    const limb = (side: string, x: number, y: number, upperMaterial: THREE.Material, lowerMaterial: THREE.Material, endMaterial: THREE.Material, parent: THREE.Object3D, kind: 'arm' | 'thigh'): LimbRig => {
      const upper = joint(`${kind === 'arm' ? 'arm' : 'thigh'}-${side}`, x, y, 0, parent)
      add(kind === 'arm' ? new THREE.CapsuleGeometry(0.09, 0.3, 4, 8) : new THREE.CapsuleGeometry(0.1, 0.16, 4, 8), upperMaterial, 0, kind === 'arm' ? -0.14 : -0.07, 0, upper)
      // The child pivots overlap slightly, making a readable knee/elbow bend without stretching
      // the neutral silhouette below the capsule. Facing -Z, a negative local X rotation
      // folds the shin backward (positive would hyperextend the knee toward the toes).
      const lower = joint(`${kind === 'arm' ? 'forearm' : 'shin'}-${side}`, 0, kind === 'arm' ? -0.22 : -0.12, 0, upper)
      add(kind === 'arm' ? new THREE.CapsuleGeometry(0.082, 0.24, 4, 8) : new THREE.CapsuleGeometry(0.09, 0.18, 4, 8), lowerMaterial, 0, kind === 'arm' ? -0.1 : -0.07, 0, lower)
      const end = joint(`${kind === 'arm' ? 'hand' : 'feet'}-${side}`, 0, kind === 'arm' ? -0.2 : -0.14, 0, lower)
      add(kind === 'arm' ? new THREE.SphereGeometry(0.09, 8, 6) : new THREE.BoxGeometry(0.18, 0.12, 0.3), endMaterial, 0, 0, kind === 'arm' ? 0 : -0.07, end)
      return { upper, lower, end }
    }

    const body = joint('body', 0, -0.28, 0, this.model)
    add(new THREE.CapsuleGeometry(0.34, 0.34, 6, 14), hoodie, 0, 0, 0, body, 'torso')
    const scarfNode = joint('scarf', 0, 0.34, 0, body)
    add(new THREE.TorusGeometry(0.27, 0.09, 8, 18), scarf, 0, 0, 0, scarfNode, 'scarf-ring').rotation.x = Math.PI / 2
    add(new THREE.BoxGeometry(0.16, 0.06, 0.02), glow, 0, 0.1, -0.35, body, 'chest-glow')
    const head = joint('head', 0, 0.42, 0, this.model)
    add(new THREE.SphereGeometry(0.36, 22, 16), skin, 0, 0, 0, head, 'face')
    add(new THREE.SphereGeometry(0.06, 10, 8), eye, -0.13, 0.04, -0.32, head, 'eye-left')
    add(new THREE.SphereGeometry(0.06, 10, 8), eye, 0.13, 0.04, -0.32, head, 'eye-right')
    add(new THREE.SphereGeometry(0.07, 8, 6), skin, -0.36, -0.02, 0, head, 'ear-left')
    add(new THREE.SphereGeometry(0.07, 8, 6), skin, 0.36, -0.02, 0, head, 'ear-right')
    if (hero === 'boy') {
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2
        add(new THREE.IcosahedronGeometry(0.15, 0), hair, Math.cos(a) * 0.24, 0.28 + (i % 2) * 0.05, Math.sin(a) * 0.24 + 0.04, head, `curl-${i}`)
      }
      add(new THREE.SphereGeometry(0.33, 16, 10, 0, TAU, 0, Math.PI / 2), hair, 0, 0.08, 0.04, head, 'hair-cap')
    } else {
      add(new THREE.SphereGeometry(0.37, 16, 10, 0, TAU, 0, Math.PI / 1.9), hair, 0, 0.05, 0.03, head, 'hair-cap')
      add(new THREE.SphereGeometry(0.13, 10, 8), hoodie, 0, 0.36, 0.22, head, 'hair-tie')
    }
    const ponytail = hero === 'girl' ? joint('ponytail', 0, 0.17, 0.4, head) : undefined
    if (ponytail) {
      add(new THREE.ConeGeometry(0.16, 0.6, 10), hair, 0, -0.16, 0, ponytail, 'ponytail-tip').rotation.x = -2.4
    }

    const leftArm = limb('left', -0.38, -0.08, hoodie, hoodie, skin, this.model, 'arm')
    const rightArm = limb('right', 0.38, -0.08, hoodie, hoodie, skin, this.model, 'arm')
    const leftLeg = limb('left', -0.15, -0.6, pants, pants, shoe, this.model, 'thigh')
    const rightLeg = limb('right', 0.15, -0.6, pants, pants, shoe, this.model, 'thigh')
    addOutfitHat(head, outfit, false, resolveHat(outfit.hat, this.accessories.hat))
    addGlasses(head, this.accessories.glasses)
    addOutfitBadge(body, outfit)
    this.rig = { body, head, arms: [leftArm, rightArm], legs: [leftLeg, rightLeg], scarf: scarfNode, ponytail }
  }
}

function finiteNumber(value: number): boolean {
  return Number.isFinite(value)
}

function finitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0
}

function cosmeticSeconds(value: number): number {
  return finitePositive(value) ? Math.min(value, 0.1) : 0
}

function dampNumber(from: number, to: number, lambda: number, dt: number): number {
  if (!finiteNumber(from)) from = 0
  if (!finiteNumber(to)) to = 0
  if (!finitePositive(dt)) return from
  return from + (to - from) * (1 - Math.exp(-lambda * Math.min(dt, 0.1)))
}

function wrapPhase(value: number): number {
  if (!finiteNumber(value)) return 0
  return ((value % TAU) + TAU) % TAU
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = THREE.MathUtils.clamp((value - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function dampAngle(from: number, to: number, lambda: number, dt: number): number {
  if (!finiteNumber(from)) from = 0
  if (!finiteNumber(to)) to = from
  if (!finitePositive(dt)) return from
  let delta = (to - from) % TAU
  if (delta > Math.PI) delta -= TAU
  if (delta < -Math.PI) delta += TAU
  return from + delta * (1 - Math.exp(-lambda * Math.min(dt, 0.1)))
}
