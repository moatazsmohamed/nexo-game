import * as THREE from 'three'
import type { Physics } from '../engine/physics'
import { RAPIER } from '../engine/physics'
import { ISLANDS, LETTERS_PER_ISLAND, SHIELDS_PER_ISLAND, type IslandSpec } from './content'
import { placesFor, type LayoutId } from './layouts'
import type { ThemeId } from '../engine/save'
import { Materials } from './materials'
import type { Role, Theme } from './themes'

/**
 * Procedural «جُزُر نِكسو»: a central plaza with the Cloud Tower, one themed island per topic on cloud
 * bridges, stations (decision mailbox, quiz gate) and collectible spots. Built from primitives
 * with a seeded RNG; every mesh takes a shared role material so themes repaint without rebuilds.
 */
export type StationKind = 'decision' | 'quiz' | 'boss' | 'activity'
/** `activity` stations sit in the hub (island -1) and only show in their own world (`theme`). */
export type Station = { kind: StationKind; island: number; pos: THREE.Vector3; mesh: THREE.Object3D; theme?: ThemeId; activity?: string }
export type Spot = { island: number; index: number; pos: THREE.Vector3 }

export const HUB = { x: 0, z: 0, top: 0, r: 15 }
const BRIDGE_W = 3.4

/** Mulberry32: tiny deterministic RNG so the level never changes between loads. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Bridge endpoints between the hub rim and an island rim (pure; unit tested). */
export function bridgeEnds(isl: Pick<IslandSpec, 'x' | 'z' | 'top' | 'r'>): { from: THREE.Vector3; to: THREE.Vector3 } {
  const dir = new THREE.Vector3(isl.x - HUB.x, 0, isl.z - HUB.z).normalize()
  const from = new THREE.Vector3(HUB.x, HUB.top, HUB.z).addScaledVector(dir, HUB.r - 0.6)
  const to = new THREE.Vector3(isl.x, isl.top, isl.z).addScaledVector(dir, -(isl.r - 0.6))
  return { from, to }
}

export class World {
  readonly scene = new THREE.Scene()
  readonly sun: THREE.DirectionalLight
  readonly hemi: THREE.HemisphereLight
  readonly mats = new Materials()
  readonly spawn = new THREE.Vector3(0, 1.2, 9)
  readonly stations: Station[] = []
  readonly shields: Spot[] = []
  readonly letters: Spot[] = []
  /** Bridge entrance (hub side) per island, for the compass. */
  readonly gates: THREE.Vector3[] = []
  private readonly barriers: { mesh: THREE.Object3D; collider: RAPIER.Collider | null }[] = []
  private readonly clouds: THREE.Object3D[] = []
  private readonly spinners: THREE.Object3D[] = []
  private readonly skyMat: THREE.ShaderMaterial
  private readonly stars: THREE.Points
  private readonly cloudMat: THREE.MeshBasicMaterial
  private time = 0

  /** The islands as this world lays them out (content plus the layout's places). */
  private readonly islands: IslandSpec[]

  constructor(private readonly physics: Physics, shadowMapSize: number, readonly layoutId: LayoutId = 'ring') {
    const places = placesFor(layoutId)
    this.islands = ISLANDS.map((isl, i) => ({ ...isl, ...places[i] }))
    const random = rng(2026)
    this.scene.fog = new THREE.Fog('#ffffff', 60, 190)
    this.skyMat = this.makeSkyMaterial()
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), this.skyMat)
    sky.renderOrder = -1
    this.scene.add(sky)
    this.stars = this.makeStars(random)
    this.scene.add(this.stars)

    this.hemi = new THREE.HemisphereLight('#ffffff', '#666666', 1)
    this.sun = new THREE.DirectionalLight('#ffffff', 2)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(shadowMapSize, shadowMapSize)
    const cam = this.sun.shadow.camera
    cam.left = cam.bottom = -30
    cam.right = cam.top = 30
    cam.near = 1
    cam.far = 100
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.03
    this.scene.add(this.hemi, this.sun, this.sun.target)

    this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })

    this.buildHub(random)
    this.islands.forEach((isl, i) => this.buildIsland(isl, i, random))
    this.addClouds(random)
  }

  // ─── runtime ───────────────────────────────────────────────────────────

  /** Immutable view for navigation; content ids stay shared, coordinates belong to this world. */
  get islandPlaces(): readonly IslandSpec[] {
    return this.islands
  }

  applyTheme(theme: Theme): void {
    this.mats.apply(theme)
    this.skyMat.uniforms.top.value.set(theme.skyTop)
    this.skyMat.uniforms.horizon.value.set(theme.horizon)
    this.scene.background = new THREE.Color(theme.horizon)
    const fog = this.scene.fog as THREE.Fog
    fog.color.set(theme.horizon)
    fog.near = theme.fogNear
    fog.far = theme.fogFar
    this.sun.color.set(theme.sun)
    this.sun.intensity = theme.sunI
    this.hemi.color.set(theme.hemiSky)
    this.hemi.groundColor.set(theme.hemiGround)
    this.hemi.intensity = theme.hemiI
    this.stars.visible = theme.stars
    this.recolorClouds(theme.cloudTop, theme.cloudBottom)
  }

  /** Open or close the barrier at the hub end of island `index`'s bridge. */
  setLocked(index: number, locked: boolean): void {
    const b = this.barriers[index]
    if (!b) return
    b.mesh.visible = locked
    if (locked && !b.collider) {
      const p = b.mesh.position
      const rot = b.mesh.quaternion
      b.collider = this.physics.addStaticBox(new THREE.Vector3(p.x, p.y + 1.5, p.z), new THREE.Vector3(BRIDGE_W + 1, 4, 0.6), rot)
    } else if (!locked && b.collider) {
      this.physics.world.removeCollider(b.collider, false)
      b.collider = null
    }
  }

  update(dt: number, focus: THREE.Vector3, reducedMotion: boolean): void {
    if (!reducedMotion) {
      this.time += dt
      for (const c of this.clouds) {
        c.position.x += dt * (c.userData.speed as number)
        if (c.position.x > 140) c.position.x = -140
      }
      for (const s of this.spinners) s.rotation.y += dt * (s.userData.spin as number)
    }
    // Colliders and player motion are unchanged; only decorative scenery is suppressed.
    for (const b of this.barriers) if (b.mesh.visible) b.mesh.children[0].scale.y = reducedMotion ? 1 : 1 + Math.sin(this.time * 3) * 0.03
    this.sun.position.set(focus.x + 20, focus.y + 36, focus.z + 14)
    this.sun.target.position.copy(focus)
  }

  /** Which island (index) the point is on, -1 = hub or air. */
  islandAt(p: THREE.Vector3): number {
    for (let i = 0; i < this.islands.length; i += 1) {
      const isl = this.islands[i]
      if (Math.hypot(p.x - isl.x, p.z - isl.z) < isl.r + 3) return i
    }
    return -1
  }

  // ─── builders ──────────────────────────────────────────────────────────

  private mesh(geo: THREE.BufferGeometry, role: Role, opts: { shadow?: boolean; outline?: boolean } = {}): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.mats.mat(role))
    m.castShadow = opts.shadow !== false
    m.receiveShadow = true
    if (opts.outline !== false) this.mats.outline(m)
    return m
  }

  private islandBase(x: number, top: number, z: number, r: number, ground: Role, random: () => number): THREE.Group {
    const g = new THREE.Group()
    g.position.set(x, top, z)
    const topMesh = this.mesh(new THREE.CylinderGeometry(r, r * 0.95, 0.8, 28, 1), ground)
    topMesh.position.y = -0.4
    const rim = this.mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.86, 0.7, 28, 1), 'grassDark', { outline: false })
    rim.position.y = -1.15
    const h = r * 1.4 + 2
    const under = new THREE.ConeGeometry(r * 0.88, h, 16, 4)
    jitter(under, random, r * 0.1)
    const rock = this.mesh(under, 'rock')
    rock.rotation.x = Math.PI
    rock.position.y = -1.5 - h / 2
    g.add(topMesh, rim, rock)
    this.scene.add(g)
    this.physics.addStaticCylinder(new THREE.Vector3(x, top - 0.4, z), r, 0.8)
    return g
  }

  private buildHub(random: () => number): void {
    const g = this.islandBase(HUB.x, HUB.top, HUB.z, HUB.r, 'grass', random)
    // Plaza ring and fountain-like base of the Cloud Tower.
    const plaza = this.mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.12, 40), 'stone', { shadow: false })
    plaza.position.y = 0.06
    g.add(plaza)
    const base = this.mesh(new THREE.CylinderGeometry(3, 3.4, 1.2, 10), 'wall')
    base.position.y = 0.6
    const tower = this.mesh(new THREE.CylinderGeometry(1.6, 2.4, 9, 10), 'wall')
    tower.position.y = 5.6
    const ring = this.mesh(new THREE.TorusGeometry(2.1, 0.22, 8, 24), 'gold')
    ring.rotation.x = Math.PI / 2
    ring.position.y = 7.5
    const cap = this.mesh(new THREE.ConeGeometry(2.4, 3, 10), 'roof')
    cap.position.y = 11.6
    const orb = this.mesh(new THREE.IcosahedronGeometry(0.9, 1), 'crystal', { outline: false })
    orb.position.y = 13.8
    orb.userData.spin = 0.8
    this.spinners.push(orb)
    g.add(base, tower, ring, cap, orb)
    this.physics.addStaticCylinder(new THREE.Vector3(HUB.x, 5, HUB.z), 2.6, 10)

    // Boss portal in front of the tower.
    const portal = new THREE.Group()
    const arch = this.mesh(new THREE.TorusGeometry(1.5, 0.22, 10, 32, Math.PI), 'gold')
    arch.position.y = 0.1
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32, 0, Math.PI), this.mats.mat('crystal'))
    ;(veil.material as THREE.Material).side = THREE.DoubleSide
    portal.add(arch, veil)
    portal.position.set(0, 0, 3.6)
    this.scene.add(portal)
    this.stations.push({ kind: 'boss', island: -1, pos: new THREE.Vector3(0, 1, 4.4), mesh: portal })

    // Optional hub activities, each in its own world, in the widest gap between bridges.
    const lanternSpot = this.hubSpot([])
    this.addLantern(lanternSpot)
    const postSpot = this.hubSpot([Math.atan2(lanternSpot.z, lanternSpot.x)])
    this.addPostBox(postSpot)
    const towerSpot = this.hubSpot([Math.atan2(lanternSpot.z, lanternSpot.x), Math.atan2(postSpot.z, postSpot.x)])
    this.addSignalTower(towerSpot)
    const botSpot = this.hubSpot([lanternSpot, postSpot, towerSpot].map(v => Math.atan2(v.z, v.x)))
    this.addHelperBot(botSpot)
    this.addDolphin(this.hubSpot([lanternSpot, postSpot, towerSpot, botSpot].map(v => Math.atan2(v.z, v.x))))

    // Decorative trees and lamps around the plaza.
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + 0.3
      if (this.islands.some(isl => Math.abs(angleDiff(Math.atan2(isl.z, isl.x), a)) < 0.35)) continue
      const d = HUB.r * (0.72 + random() * 0.14)
      this.addTree(Math.cos(a) * d, 0, Math.sin(a) * d, 0.9 + random() * 0.4, random)
    }
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2
      this.addLamp(Math.cos(a) * 8.6, Math.sin(a) * 8.6)
    }
  }

  private buildIsland(isl: IslandSpec, index: number, random: () => number): void {
    const ground = `isl:${isl.id}:ground` as Role
    const g = this.islandBase(isl.x, isl.top, isl.z, isl.r, ground, random)
    const toHub = Math.atan2(HUB.z - isl.z, HUB.x - isl.x)

    // Bridge from the hub.
    const { from, to } = bridgeEnds(isl)
    this.addBridge(from, to, random)
    this.gates[index] = from.clone().setY(from.y + 1)
    this.addBarrier(from, to)

    // Landmark at the island centre-back.
    const back = new THREE.Vector3(isl.x - Math.cos(toHub) * isl.r * 0.35, isl.top, isl.z - Math.sin(toHub) * isl.r * 0.35)
    this.addLandmark(isl, back, toHub)

    // Decision mailbox (left of the arrival path) and quiz gate (right).
    const side = (sign: number, dist: number) => {
      const a = toHub + sign * 0.75
      return new THREE.Vector3(isl.x + Math.cos(a) * dist, isl.top, isl.z + Math.sin(a) * dist)
    }
    const mailPos = side(1, isl.r * 0.55)
    const mailbox = this.addMailbox(mailPos, isl, toHub)
    this.stations.push({ kind: 'decision', island: index, pos: mailPos.clone().setY(isl.top + 1), mesh: mailbox })
    const gatePos = side(-1, isl.r * 0.55)
    const gate = this.addQuizGate(gatePos, isl, toHub)
    this.stations.push({ kind: 'quiz', island: index, pos: gatePos.clone().setY(isl.top + 1), mesh: gate })

    // Golden letters on floating stepping stones beyond the far rim (a small jump challenge).
    for (let l = 0; l < LETTERS_PER_ISLAND; l += 1) {
      const a = toHub + Math.PI + (l - 1) * 0.8
      const d = isl.r + 2.6
      const p = new THREE.Vector3(isl.x + Math.cos(a) * d, isl.top + 0.9, isl.z + Math.sin(a) * d)
      const stone = this.mesh(new THREE.BoxGeometry(2.4, 0.6, 2.4), 'stone')
      stone.position.copy(p).setY(p.y - 0.3)
      stone.rotation.y = random() * Math.PI
      const under = this.mesh(new THREE.ConeGeometry(1.5, 1.6, 5), 'rockDark', { outline: false })
      under.rotation.x = Math.PI
      under.position.y = -1.1
      stone.add(under)
      this.scene.add(stone)
      this.physics.addStaticBox(stone.position, new THREE.Vector3(2.4, 0.6, 2.4), stone.quaternion)
      this.letters.push({ island: index, index: l, pos: p.clone().setY(p.y + 1) })
    }

    // Trees around the rim, avoiding the bridge.
    const trees = 7
    for (let t = 0; t < trees; t += 1) {
      const a = (t / trees) * Math.PI * 2 + random() * 0.4
      if (Math.abs(angleDiff(a, toHub)) < 0.5) continue
      const d = isl.r * (0.86 + random() * 0.06)
      this.addTree(isl.x + Math.cos(a) * d, isl.top, isl.z + Math.sin(a) * d, 0.8 + random() * 0.4, random, isl.id === 'privacy')
    }
    // Choose shield spots only after the nearby landmark, station and tree
    // colliders exist. Keep the original per-island indices (saved progress)
    // and original coordinates whenever there is enough clearance.
    this.placeShields(isl, index, toHub)
    void g
  }

  private placeShields(isl: IslandSpec, index: number, toHub: number): void {
    const local: RAPIER.Collider[] = []
    this.physics.world.forEachCollider(collider => {
      const p = collider.translation()
      if (Math.hypot(p.x - isl.x, p.z - isl.z) < isl.r + 4) local.push(collider)
    })
    // Player-sized clearance with modest extra horizontal margin. Probe above
    // the walkable surface so neither the island floor nor the pickup itself
    // is treated as an obstruction.
    const probe = new RAPIER.Capsule(0.5, 0.46)
    const rotation = { x: 0, y: 0, z: 0, w: 1 }
    const occupied: THREE.Vector3[] = []
    const clear = (p: THREE.Vector3) => !local.some(c => c.intersectsShape(probe, p, rotation)) &&
      occupied.every(other => other.distanceToSquared(p) >= 1.4 * 1.4)
    for (let s = 0; s < SHIELDS_PER_ISLAND; s += 1) {
      const angle = (s / SHIELDS_PER_ISLAND) * Math.PI * 2 + toHub + 0.4
      const original = s % 2 ? 0.78 : 0.42
      let chosen: THREE.Vector3 | undefined
      for (const radius of [original, 0.65, 0.78, 0.52, 0.36]) {
        for (const offset of [0, 0.14, -0.14, 0.28, -0.28, 0.42, -0.42, 0.56, -0.56, 0.7, -0.7]) {
          const a = angle + offset
          const p = new THREE.Vector3(isl.x + Math.cos(a) * isl.r * radius, isl.top + 1.1, isl.z + Math.sin(a) * isl.r * radius)
          if (clear(p)) { chosen = p; break }
        }
        if (chosen) break
      }
      if (!chosen) throw new Error('No safe shield spot for island ' + isl.id + ', index ' + s)
      occupied.push(chosen)
      this.shields.push({ island: index, index: s, pos: chosen })
    }
  }

  private addBridge(from: THREE.Vector3, to: THREE.Vector3, random: () => number): void {
    const delta = new THREE.Vector3().subVectors(to, from)
    const len = delta.length()
    const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5)
    const yaw = Math.atan2(delta.x, delta.z)
    const pitch = Math.asin(delta.y / len)
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'))
    const deck = this.mesh(new THREE.BoxGeometry(BRIDGE_W, 0.4, len + 1.2), 'bridge')
    deck.position.copy(mid).setY(mid.y - 0.2)
    deck.quaternion.copy(rot)
    this.scene.add(deck)
    deck.updateMatrixWorld(true)
    this.physics.addStaticBox(deck.position, new THREE.Vector3(BRIDGE_W, 0.4, len + 1.2), rot)
    for (const sx of [-1, 1]) {
      const rail = this.mesh(new THREE.BoxGeometry(0.16, 0.16, len), 'rail', { outline: false })
      rail.position.set(sx * (BRIDGE_W / 2 - 0.1), 0.75, 0)
      deck.add(rail)
      const posts = Math.floor(len / 3)
      for (let i = 0; i <= posts; i += 1) {
        const post = this.mesh(new THREE.BoxGeometry(0.16, 0.8, 0.16), 'rail', { outline: false })
        post.position.set(sx * (BRIDGE_W / 2 - 0.1), 0.35, -len / 2 + (i / posts) * len)
        deck.add(post)
      }
      this.physics.addStaticBox(deck.localToWorld(new THREE.Vector3(sx * (BRIDGE_W / 2 + 0.1), 0.6, 0)), new THREE.Vector3(0.3, 1.4, len), rot)
    }
    // Cloud puffs under the deck.
    for (let i = 0; i < Math.floor(len / 2.4); i += 1) {
      const puff = new THREE.Mesh(shadeCloud(new THREE.IcosahedronGeometry(1 + random() * 0.6, 1)), this.cloudMat)
      puff.position.set((random() - 0.5) * BRIDGE_W, -0.7, -len / 2 + (i + 0.5) * 2.4)
      puff.scale.y = 0.55
      deck.add(puff)
    }
  }

  private addBarrier(from: THREE.Vector3, to: THREE.Vector3): void {
    const dir = new THREE.Vector3().subVectors(to, from).setY(0).normalize()
    const pos = from.clone().addScaledVector(dir, 1.4)
    const g = new THREE.Group()
    const wall = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_W + 0.6, 3, 0.25), this.mats.mat('barrier'))
    const m = wall.material as THREE.MeshStandardMaterial
    m.transparent = true
    m.opacity = 0.55
    wall.position.y = 1.5
    const lock = this.mesh(new THREE.BoxGeometry(1, 0.85, 0.4), 'gold')
    lock.position.set(0, 1.6, 0.2)
    const shackle = this.mesh(new THREE.TorusGeometry(0.33, 0.09, 8, 16, Math.PI), 'gold', { outline: false })
    shackle.position.set(0, 2.05, 0.2)
    g.add(wall, lock, shackle)
    g.position.copy(pos)
    g.rotation.y = Math.atan2(dir.x, dir.z)
    this.scene.add(g)
    this.barriers.push({ mesh: g, collider: null })
    this.setLocked(this.barriers.length - 1, true)
  }

  /** A spot on the plaza ring that is as far as possible from every bridge, the spawn and `avoid`. */
  private hubSpot(avoid: number[]): THREE.Vector3 {
    const blocked = [...this.islands.map(isl => Math.atan2(isl.z, isl.x)), Math.PI / 2, ...avoid]
    let bestA = 0
    let bestGap = -1
    for (let k = 0; k < 90; k += 1) {
      const a = (k / 90) * Math.PI * 2
      const gap = Math.min(...blocked.map(b => Math.abs(angleDiff(a, b))))
      if (gap > bestGap) {
        bestGap = gap
        bestA = a
      }
    }
    return new THREE.Vector3(Math.cos(bestA) * 9.5, HUB.top, Math.sin(bestA) * 9.5)
  }

  /** Helper Bot: a friendly robot with a square head, steady cyan eyes and orange arms. */
  private addHelperBot(p: THREE.Vector3): void {
    const g = new THREE.Group()
    const foot = this.mesh(new THREE.BoxGeometry(1.5, 0.35, 1.1), 'dark')
    foot.position.y = 0.18
    const body = this.mesh(new THREE.BoxGeometry(1.3, 1.3, 0.95), 'white')
    body.position.y = 1.0
    const panel = this.mesh(new THREE.BoxGeometry(0.7, 0.45, 0.06), 'crystal', { outline: false })
    panel.position.set(0, 1.05, 0.5)
    const head = this.mesh(new THREE.BoxGeometry(1.05, 0.8, 0.85), 'stone')
    head.position.y = 2.1
    const eyeGeo = new THREE.BoxGeometry(0.2, 0.2, 0.06)
    const eyeL = this.mesh(eyeGeo, 'crystal', { outline: false })
    eyeL.position.set(-0.24, 2.15, 0.45)
    const eyeR = this.mesh(eyeGeo, 'crystal', { outline: false })
    eyeR.position.set(0.24, 2.15, 0.45)
    const mouth = this.mesh(new THREE.BoxGeometry(0.4, 0.06, 0.05), 'dark', { outline: false })
    mouth.position.set(0, 1.9, 0.45)
    const armGeo = new THREE.BoxGeometry(0.28, 0.9, 0.28)
    const armL = this.mesh(armGeo, 'red')
    armL.position.set(-0.85, 1.0, 0)
    const armR = this.mesh(armGeo, 'red')
    armR.position.set(0.85, 1.0, 0)
    const stalk = this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 6), 'dark', { outline: false })
    stalk.position.y = 2.7
    const bulb = this.mesh(new THREE.SphereGeometry(0.13, 8, 6), 'gold', { outline: false })
    bulb.position.y = 2.95
    g.add(foot, body, panel, head, eyeL, eyeR, mouth, armL, armR, stalk, bulb)
    g.position.copy(p)
    g.rotation.y = Math.atan2(-p.x, -p.z)
    this.scene.add(g)
    this.physics.addStaticCylinder(new THREE.Vector3(p.x, p.y + 1, p.z), 0.9, 2.5)
    this.stations.push({ kind: 'activity', island: -1, pos: p.clone().setY(p.y + 1), mesh: g, theme: 'robots', activity: 'robot' })
  }

  /** Dolphin Chat: a friendly dolphin on a sand mound, matte colors, nothing that glows or moves fast. */
  private addDolphin(p: THREE.Vector3): void {
    const g = new THREE.Group()
    const mound = this.mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.5, 12), 'stone')
    mound.position.y = 0.25
    const body = this.mesh(new THREE.SphereGeometry(0.75, 14, 10), 'roof')
    body.scale.set(0.8, 1.35, 0.8)
    body.position.y = 1.7
    const belly = this.mesh(new THREE.SphereGeometry(0.6, 12, 8), 'white', { outline: false })
    belly.scale.set(0.75, 1.1, 0.6)
    belly.position.set(0, 1.55, 0.32)
    const beak = this.mesh(new THREE.ConeGeometry(0.18, 0.7, 8), 'roof')
    beak.rotation.x = Math.PI / 2
    beak.position.set(0, 2.1, 0.85)
    const finGeo = new THREE.ConeGeometry(0.22, 0.7, 6)
    const fin = this.mesh(finGeo, 'roof')
    fin.position.set(0, 2.5, -0.55)
    fin.rotation.x = -0.5
    const tail = this.mesh(new THREE.BoxGeometry(0.9, 0.12, 0.35), 'roof')
    tail.position.set(0, 0.85, -0.7)
    const eyeGeo = new THREE.SphereGeometry(0.08, 8, 6)
    const eyeL = this.mesh(eyeGeo, 'dark', { outline: false })
    eyeL.position.set(-0.3, 2.15, 0.55)
    const eyeR = this.mesh(eyeGeo, 'dark', { outline: false })
    eyeR.position.set(0.3, 2.15, 0.55)
    const ball = this.mesh(new THREE.SphereGeometry(0.28, 10, 8), 'red')
    ball.position.set(0.95, 0.8, 0.2)
    g.add(mound, body, belly, beak, fin, tail, eyeL, eyeR, ball)
    g.position.copy(p)
    g.rotation.y = Math.atan2(-p.x, -p.z)
    this.scene.add(g)
    this.physics.addStaticCylinder(new THREE.Vector3(p.x, p.y + 1, p.z), 1, 2.5)
    this.stations.push({ kind: 'activity', island: -1, pos: p.clone().setY(p.y + 1), mesh: g, theme: 'ocean', activity: 'dolphin' })
  }

  /** Signal Station: a small antenna tower with three glowing rings (steady light, no blinking). */
  private addSignalTower(p: THREE.Vector3): void {
    const g = new THREE.Group()
    const base = this.mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.7, 10), 'stone')
    base.position.y = 0.35
    const mast = this.mesh(new THREE.CylinderGeometry(0.12, 0.2, 3.2, 8), 'gold')
    mast.position.y = 2.1
    g.add(base, mast)
    for (let k = 0; k < 3; k += 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45 + k * 0.28, 0.06, 6, 20), this.mats.mat('crystal'))
      ring.position.y = 3.0 + k * 0.05
      ring.rotation.x = Math.PI / 2
      g.add(ring)
    }
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.mats.mat('crystal'))
    tip.position.y = 3.85
    tip.userData.spin = 0.7
    this.spinners.push(tip)
    g.add(tip)
    g.position.copy(p)
    this.scene.add(g)
    this.physics.addStaticCylinder(new THREE.Vector3(p.x, p.y + 1, p.z), 1, 2)
    this.stations.push({ kind: 'activity', island: -1, pos: p.clone().setY(p.y + 1), mesh: g, theme: 'neon', activity: 'signal' })
  }

  /** Paper Post: a red mailbox with a gold flag, in the paper world's hub. */
  private addPostBox(p: THREE.Vector3): void {
    const g = new THREE.Group()
    const post = this.mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.4, 8), 'stone')
    post.position.y = 0.7
    const body = this.mesh(new THREE.BoxGeometry(1.4, 0.95, 0.95), 'red')
    body.position.y = 1.85
    const top = this.mesh(new THREE.CylinderGeometry(0.475, 0.475, 1.4, 12, 1, false, 0, Math.PI), 'red')
    top.rotation.z = Math.PI / 2
    top.rotation.y = Math.PI / 2
    top.position.y = 2.32
    const slot = this.mesh(new THREE.BoxGeometry(0.9, 0.08, 0.06), 'white', { outline: false })
    slot.position.set(0, 2.0, 0.5)
    const flagPole = this.mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), 'stone')
    flagPole.position.set(0.78, 2.3, 0)
    const flag = this.mesh(new THREE.BoxGeometry(0.4, 0.26, 0.06), 'gold')
    flag.position.set(0.98, 2.6, 0)
    const letter = this.mesh(new THREE.BoxGeometry(0.5, 0.36, 0.04), 'white', { outline: false })
    letter.position.set(0, 2.0, 0.6)
    letter.rotation.z = 0.12
    g.add(post, body, top, slot, flagPole, flag, letter)
    g.position.copy(p)
    this.scene.add(g)
    this.physics.addStaticCylinder(new THREE.Vector3(p.x, p.y + 1, p.z), 0.8, 2)
    this.stations.push({ kind: 'activity', island: -1, pos: p.clone().setY(p.y + 1), mesh: g, theme: 'paper', activity: 'post' })
  }

  /** Story Lantern: an open book with a lantern floating over it. */
  private addLantern(p: THREE.Vector3): void {
    const g = new THREE.Group()
    const stand = this.mesh(new THREE.CylinderGeometry(0.7, 0.9, 1, 10), 'stone')
    stand.position.y = 0.5
    const coverGeo = new THREE.BoxGeometry(1.1, 0.12, 1.5)
    const left = this.mesh(coverGeo, 'red')
    left.position.set(-0.55, 1.1, 0)
    left.rotation.z = 0.22
    const right = this.mesh(coverGeo, 'red')
    right.position.set(0.55, 1.1, 0)
    right.rotation.z = -0.22
    const pageGeo = new THREE.BoxGeometry(1, 0.08, 1.35)
    const pl = this.mesh(pageGeo, 'white', { outline: false })
    pl.position.set(-0.55, 1.2, 0)
    pl.rotation.z = 0.22
    const pr = this.mesh(pageGeo, 'white', { outline: false })
    pr.position.set(0.55, 1.2, 0)
    pr.rotation.z = -0.22
    const frame = this.mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.8, 8), 'gold')
    frame.position.y = 2.7
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.mats.mat('crystal'))
    flame.position.y = 2.7
    flame.userData.spin = 0.9
    this.spinners.push(flame)
    const cap = this.mesh(new THREE.ConeGeometry(0.4, 0.35, 8), 'gold')
    cap.position.y = 3.25
    g.add(stand, left, right, pl, pr, frame, flame, cap)
    g.position.copy(p)
    this.scene.add(g)
    this.physics.addStaticCylinder(new THREE.Vector3(p.x, p.y + 1, p.z), 0.9, 2)
    this.stations.push({ kind: 'activity', island: -1, pos: p.clone().setY(p.y + 1), mesh: g, theme: 'story', activity: 'lantern' })
  }

  private addMailbox(p: THREE.Vector3, isl: IslandSpec, face: number): THREE.Group {
    const g = new THREE.Group()
    const post = this.mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.2, 8), 'dark')
    post.position.y = 0.6
    const box = this.mesh(new THREE.BoxGeometry(1.1, 1.1, 1.5), 'red')
    box.position.y = 1.65
    const lid = this.mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 12, 1, false, 0, Math.PI), 'red')
    lid.rotation.z = Math.PI / 2
    lid.rotation.y = Math.PI / 2
    lid.position.y = 2.2
    const flag = this.mesh(new THREE.BoxGeometry(0.08, 0.6, 0.35), `isl:${isl.id}:accent` as Role, { outline: false })
    flag.position.set(0.6, 2.2, -0.3)
    const icon = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), this.mats.mat('gold'))
    icon.position.y = 3.2
    icon.userData.spin = 1.6
    this.spinners.push(icon)
    g.add(post, box, lid, flag, icon)
    g.position.copy(p)
    g.rotation.y = -face + Math.PI / 2
    this.scene.add(g)
    this.physics.addStaticBox(new THREE.Vector3(p.x, p.y + 1.2, p.z), new THREE.Vector3(1.2, 2.4, 1.2))
    return g
  }

  private addQuizGate(p: THREE.Vector3, isl: IslandSpec, face: number): THREE.Group {
    const g = new THREE.Group()
    const main = `isl:${isl.id}:main` as Role
    for (const sx of [-1.6, 1.6]) {
      const pillar = this.mesh(new THREE.BoxGeometry(0.6, 3.4, 0.6), main)
      pillar.position.set(sx, 1.7, 0)
      g.add(pillar)
    }
    const beam = this.mesh(new THREE.BoxGeometry(4.2, 0.6, 0.8), main)
    beam.position.y = 3.6
    const q = this.mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 20, Math.PI * 1.4), 'gold', { outline: false })
    q.position.y = 4.6
    q.rotation.z = -0.6
    const dot = this.mesh(new THREE.SphereGeometry(0.13, 10, 8), 'gold', { outline: false })
    dot.position.y = 3.95
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), this.mats.mat('crystal'))
    const vm = veil.material as THREE.MeshStandardMaterial
    vm.side = THREE.DoubleSide
    veil.position.y = 1.65
    g.add(beam, q, dot, veil)
    g.position.copy(p)
    g.rotation.y = -face + Math.PI / 2
    this.scene.add(g)
    g.updateMatrixWorld(true)
    for (const sx of [-1.6, 1.6]) {
      const wp = g.localToWorld(new THREE.Vector3(sx, 1.7, 0))
      this.physics.addStaticBox(wp, new THREE.Vector3(0.6, 3.4, 0.6), g.quaternion)
    }
    return g
  }

  private addLandmark(isl: IslandSpec, p: THREE.Vector3, face: number): void {
    const g = new THREE.Group()
    const main = `isl:${isl.id}:main` as Role
    const accent = `isl:${isl.id}:accent` as Role
    let radius = 2.4
    let height = 6
    switch (isl.id) {
      case 'mail': {
        const body = this.mesh(new THREE.CylinderGeometry(2, 2.3, 5, 10), 'wall')
        body.position.y = 2.5
        const roof = this.mesh(new THREE.ConeGeometry(2.7, 2.4, 10), main)
        roof.position.y = 6.2
        g.add(body, roof)
        for (let i = 0; i < 5; i += 1) {
          const env = this.mesh(new THREE.BoxGeometry(0.9, 0.06, 0.6), 'white')
          const a = (i / 5) * Math.PI * 2
          env.position.set(Math.cos(a) * 3.4, 4 + (i % 2) * 1.2, Math.sin(a) * 3.4)
          env.rotation.set(0.3, a, 0.2)
          g.add(env)
        }
        g.userData.spin = 0.2
        this.spinners.push(g)
        break
      }
      case 'locks': {
        const body = this.mesh(new THREE.BoxGeometry(3.4, 7, 3.4), 'wall')
        body.position.y = 3.5
        const lock = this.mesh(new THREE.BoxGeometry(2.6, 2.1, 1), main)
        lock.position.set(0, 8.2, 0)
        const shackle = this.mesh(new THREE.TorusGeometry(0.9, 0.25, 8, 20, Math.PI), main)
        shackle.position.set(0, 9.25, 0)
        const hole = this.mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.1, 10), 'dark', { outline: false })
        hole.rotation.x = Math.PI / 2
        hole.position.set(0, 8.1, 0)
        g.add(body, lock, shackle, hole)
        height = 10
        break
      }
      case 'privacy': {
        const dome = this.mesh(new THREE.SphereGeometry(2.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), main)
        dome.position.y = 3
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2
          const col = this.mesh(new THREE.CylinderGeometry(0.18, 0.18, 3, 6), 'wall')
          col.position.set(Math.cos(a) * 2.1, 1.5, Math.sin(a) * 2.1)
          g.add(col)
        }
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2
          const fl = this.mesh(new THREE.IcosahedronGeometry(0.45, 0), i % 2 ? main : accent)
          fl.position.set(Math.cos(a) * 3.4, 0.4, Math.sin(a) * 3.4)
          g.add(fl)
        }
        g.add(dome)
        radius = 2.4
        break
      }
      case 'friends': {
        const frame = this.mesh(new THREE.BoxGeometry(5, 0.3, 0.3), main)
        frame.position.y = 3.6
        for (const sx of [-2.4, 2.4]) {
          const leg = this.mesh(new THREE.BoxGeometry(0.3, 3.7, 0.3), main)
          leg.position.set(sx, 1.8, 0)
          g.add(leg)
        }
        for (const sx of [-1, 1]) {
          const seat = this.mesh(new THREE.BoxGeometry(0.9, 0.12, 0.5), accent)
          seat.position.set(sx, 1, 0)
          g.add(seat)
        }
        const ball = this.mesh(new THREE.IcosahedronGeometry(0.6, 1), 'white')
        ball.position.set(2.6, 0.6, 2)
        g.add(frame, ball)
        height = 4
        radius = 0
        break
      }
      case 'lab': {
        const base = this.mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.2, 12), 'wall')
        base.position.y = 1.1
        const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.mat('crystal'))
        const dm = dome.material as THREE.MeshStandardMaterial
        dm.transparent = true
        dm.opacity = 0.75
        dome.position.y = 2.2
        g.add(base, dome)
        for (let i = 0; i < 3; i += 1) {
          const flask = this.mesh(new THREE.CylinderGeometry(0.2, 0.45, 1.2, 8), main)
          flask.position.set(-3.2 + i * 0.9, 0.6, 2.4)
          g.add(flask)
        }
        break
      }
      case 'permissions': {
        // Permission Port: a compact harbour lighthouse with camera, mic and location controls.
        // Its narrow footprint keeps the arrival route and inner collectible ring unobstructed.
        g.name = 'permission-port'
        const base = this.mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.4, 8), 'stone')
        base.position.y = 0.2
        const tower = this.mesh(new THREE.CylinderGeometry(0.9, 1.1, 4.8, 8), main)
        tower.position.y = 2.8
        const balcony = this.mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.3, 8), accent)
        balcony.position.y = 5.35
        const lantern = this.mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.1, 8), 'crystal', { outline: false })
        lantern.position.y = 6.05
        const roof = this.mesh(new THREE.ConeGeometry(1.25, 0.9, 8), accent)
        roof.position.y = 7.05
        g.add(base, tower, balcony, lantern, roof)

        // Raised toggles and pictograms use only shared materials, so all three themes repaint them.
        for (let i = 0; i < 3; i += 1) {
          const a = (i / 3) * Math.PI * 2
          const panel = new THREE.Group()
          panel.position.set(Math.sin(a) * 1.03, 3.55, Math.cos(a) * 1.03)
          panel.rotation.y = a
          const plate = this.mesh(new THREE.BoxGeometry(0.85, 1.15, 0.12), 'wall')
          const toggle = this.mesh(new THREE.BoxGeometry(0.6, 0.2, 0.14), accent)
          toggle.position.set(0, -0.35, 0.12)
          const knob = this.mesh(new THREE.IcosahedronGeometry(0.12, 0), 'gold', { outline: false })
          knob.position.set(0.18, -0.35, 0.22)
          panel.add(plate, toggle, knob)
          if (i === 0) {
            const camera = this.mesh(new THREE.BoxGeometry(0.5, 0.32, 0.12), main)
            camera.position.set(0, 0.15, 0.14)
            const lens = this.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 8), 'gold')
            lens.rotation.x = Math.PI / 2
            lens.position.set(0, 0.15, 0.25)
            panel.add(camera, lens)
          } else if (i === 1) {
            const mic = this.mesh(new THREE.CapsuleGeometry(0.12, 0.22, 2, 6), main)
            mic.position.set(0, 0.2, 0.15)
            const stem = this.mesh(new THREE.BoxGeometry(0.08, 0.22, 0.1), 'gold')
            stem.position.set(0, -0.06, 0.15)
            panel.add(mic, stem)
          } else {
            const pin = this.mesh(new THREE.TorusGeometry(0.17, 0.07, 4, 8), main)
            pin.position.set(0, 0.26, 0.15)
            const tip = this.mesh(new THREE.ConeGeometry(0.17, 0.28, 3), main)
            tip.rotation.z = Math.PI
            tip.position.set(0, 0.02, 0.15)
            panel.add(pin, tip)
          }
          g.add(panel)
        }
        radius = 1.3
        height = 7.5
        break
      }
    }
    g.position.copy(p)
    g.rotation.y = -face + Math.PI / 2
    this.scene.add(g)
    if (radius > 0) this.physics.addStaticCylinder(new THREE.Vector3(p.x, p.y + height / 2, p.z), radius, height)
  }

  private addTree(x: number, y: number, z: number, scale: number, random: () => number, flowers = false): void {
    const tree = new THREE.Group()
    tree.position.set(x, y, z)
    tree.scale.setScalar(scale)
    const trunk = this.mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.3, 6), 'trunk', { outline: false })
    trunk.position.y = 0.65
    tree.add(trunk)
    const roles: Role[] = flowers ? ['leaf1', 'leaf2', 'leaf1'] : ['leaf0', 'leaf1', 'leaf2']
    const role = roles[Math.floor(random() * roles.length)]
    for (let i = 0; i < 2; i += 1) {
      const leaves = this.mesh(new THREE.IcosahedronGeometry(0.85 - i * 0.22, 0), role)
      leaves.position.set((random() - 0.5) * 0.2, 1.55 + i * 0.65, (random() - 0.5) * 0.2)
      leaves.rotation.set(random(), random(), random())
      tree.add(leaves)
    }
    this.scene.add(tree)
    this.physics.addStaticCylinder(new THREE.Vector3(x, y + 1.3 * scale, z), 0.3 * scale, 2.6 * scale)
  }

  private addLamp(x: number, z: number): void {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    const pole = this.mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), 'dark', { outline: false })
    pole.position.y = 1.3
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), this.mats.mat('gold'))
    bulb.position.y = 2.8
    const hat = this.mesh(new THREE.ConeGeometry(0.42, 0.4, 6), 'dark', { outline: false })
    hat.position.y = 3.15
    g.add(pole, bulb, hat)
    this.scene.add(g)
  }

  private addClouds(random: () => number): void {
    for (let i = 0; i < 30; i += 1) {
      const cloud = new THREE.Group()
      const puffs = 3 + Math.floor(random() * 4)
      for (let p = 0; p < puffs; p += 1) {
        const puff = new THREE.Mesh(shadeCloud(new THREE.IcosahedronGeometry(1.4 + random() * 1.6, 1)), this.cloudMat)
        puff.position.set(p * 1.6 - puffs * 0.8, random() * 0.8, (random() - 0.5) * 1.6)
        puff.scale.y = 0.62
        cloud.add(puff)
      }
      const low = random() < 0.65
      cloud.position.set((random() - 0.5) * 280, low ? -16 - random() * 14 : 20 + random() * 18, (random() - 0.5) * 240)
      cloud.scale.setScalar(low ? 2.6 + random() * 2 : 1.2 + random())
      cloud.userData.speed = 0.5 + random() * 0.8
      this.clouds.push(cloud)
      this.scene.add(cloud)
    }
  }

  private recolorClouds(top: string, bottom: string): void {
    const t = new THREE.Color(top)
    const b = new THREE.Color(bottom)
    const c = new THREE.Color()
    const seen = new Set<THREE.BufferGeometry>()
    this.scene.traverse(o => {
      const m = o as THREE.Mesh
      if (m.material !== this.cloudMat || seen.has(m.geometry)) return
      seen.add(m.geometry)
      const geo = m.geometry
      const pos = geo.attributes.position
      const col = geo.attributes.color as THREE.BufferAttribute
      const { min, max } = geo.boundingBox!
      for (let i = 0; i < pos.count; i += 1) {
        c.lerpColors(b, t, (pos.getY(i) - min.y) / (max.y - min.y))
        col.setXYZ(i, c.r, c.g, c.b)
      }
      col.needsUpdate = true
    })
  }

  private makeSkyMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color('#4f8fe0') },
        horizon: { value: new THREE.Color('#ffd9b8') },
        sunDir: { value: new THREE.Vector3(20, 36, 14).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -1.0, 1.0);
          vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
          col = mix(col, horizon * 0.9, smoothstep(0.0, -0.4, h));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(1.0, 0.85, 0.6) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.18);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private makeStars(random: () => number): THREE.Points {
    const n = 600
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i += 1) {
      const u = random() * Math.PI * 2
      const v = random() * 0.9 + 0.08
      pos.set([Math.cos(u) * Math.cos(v) * 350, Math.sin(v) * 350, Math.sin(u) * Math.cos(v) * 350], i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#cfe0ff', size: 1.6, sizeAttenuation: false, fog: false }))
    pts.visible = false
    return pts
  }
}

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

function shadeCloud(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox!
  const colors = new Float32Array(pos.count * 3)
  const top = new THREE.Color('#ffffff')
  const bottom = new THREE.Color('#d6dbee')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i += 1) {
    c.lerpColors(bottom, top, (pos.getY(i) - min.y) / (max.y - min.y))
    colors.set([c.r, c.g, c.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geo
}

/** Displace vertices so primitives read as hand-carved rock, keeping shared seams closed. */
function jitter(geo: THREE.BufferGeometry, random: () => number, amount: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const offsets = new Map<string, THREE.Vector3>()
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i)
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`
    let o = offsets.get(key)
    if (!o) {
      o = new THREE.Vector3((random() - 0.5) * amount, (random() - 0.5) * amount, (random() - 0.5) * amount)
      offsets.set(key, o)
    }
    pos.setXYZ(i, v.x + o.x, v.y + o.y, v.z + o.z)
  }
  geo.computeVertexNormals()
}
