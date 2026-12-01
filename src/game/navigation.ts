import * as THREE from 'three'
import { ISLANDS } from './content'
import { bridgeEnds, HUB } from './world'

export type NavigationTarget = {
  pos: THREE.Vector3
  kind: 'bridge' | 'hub' | 'decision' | 'quiz' | 'boss' | 'shield' | 'letter' | 'letters-boss'
  island: number
}

export type JourneyHud = {
  island: number
  decisions: number
  decisionTotal: number
  quizBest: number
  quizTotal: number
  dashReady: number
  trackedIsland: number | null
}

type BridgeRoute = {
  index: number
  from: THREE.Vector3
  to: THREE.Vector3
  dirX: number
  dirZ: number
  length: number
}

type BridgeProjection = {
  bridge: BridgeRoute
  t: number
  lateralSq: number
}

type Location =
  | { kind: 'bridge'; projection: BridgeProjection }
  | { kind: 'island'; island: number }
  | { kind: 'hub' }

const BRIDGE_CORRIDOR = 2.7
// Keep return handoffs comfortably within the actual 1.7 m half-width of the deck.
const RETURN_ALIGNMENT = 1.2
const ENDPOINT_RADIUS = 2.2
const ENDPOINT_T = 0.055
const VALID_KINDS = new Set<NavigationTarget['kind']>([
  'bridge',
  'hub',
  'decision',
  'quiz',
  'boss',
  'shield',
  'letter',
  'letters-boss',
])

/**
 * These are derived once from the same world geometry used to build the level.
 * The router only reads them afterwards, so compass calls do not allocate a
 * route table or rebuild any model data.
 */
const BRIDGES: readonly BridgeRoute[] = ISLANDS.map((island, index) => {
  const { from, to } = bridgeEnds(island)
  const dx = to.x - from.x
  const dz = to.z - from.z
  const length = Math.hypot(dx, dz)
  if (!Number.isFinite(length) || length <= 0) {
    return { index, from, to, dirX: 0, dirZ: 0, length: 0 }
  }
  return { index, from, to, dirX: dx / length, dirZ: dz / length, length }
})

const HUB_FALLBACK = new THREE.Vector3(HUB.x, HUB.top, HUB.z)
const INVALID_DESTINATION: NavigationTarget = { pos: HUB_FALLBACK, kind: 'boss', island: -1 }

/**
 * Select the next stable waypoint for a journey target.
 *
 * `from` is the hub-side bridge entrance and `to` is the island-side outer
 * endpoint. A point on a bridge is classified by its XZ projection, not its
 * height; this keeps a sloped bridge and its edge thresholds continuous.
 */
export function routeObjective(
  position: THREE.Vector3,
  destination: NavigationTarget,
  currentIsland: number,
): NavigationTarget {
  const target = validTarget(destination) ? destination : INVALID_DESTINATION
  if (!finiteVector(position)) return target

  const location = locate(position, currentIsland)
  if (location.kind === 'bridge') return routeFromBridge(position, location.projection, target)
  if (location.kind === 'island') {
    if (target.island === location.island) return target
    return routeFromIsland(position, location.island, target)
  }
  return routeFromHub(position, target)
}

function routeFromBridge(position: THREE.Vector3, projection: BridgeProjection, target: NavigationTarget): NavigationTarget {
  const { bridge, t } = projection
  const destinationUsesThisBridge = target.island === bridge.index

  if (destinationUsesThisBridge) {
    // Once the island-side endpoint is reached, the real objective is ahead.
    if (islandAt(position) === bridge.index && t >= 1 - ENDPOINT_T) return target
    return bridgeTarget(bridge, 'to', 'bridge')
  }

  // A bridge that is not the destination bridge must be completed toward the
  // hub. This is what makes walking back along an old bridge keep moving on,
  // instead of sending the compass back to the island.
  if (!nearEndpoint(position, bridge.from) && t > ENDPOINT_T) return bridgeTarget(bridge, 'from', 'hub')
  return routeFromHub(position, target)
}

function routeFromIsland(position: THREE.Vector3, islandIndex: number, target: NavigationTarget): NavigationTarget {
  const bridge = BRIDGES[islandIndex]
  if (!bridge || bridge.length <= 0) return target
  // At the outer endpoint, advance to the hub-side end. Otherwise leave the
  // island first; this also handles a hub boss target without a water shortcut.
  const sideways = Math.abs((position.x - bridge.to.x) * bridge.dirZ - (position.z - bridge.to.z) * bridge.dirX)
  if (nearEndpoint(position, bridge.to) && sideways <= RETURN_ALIGNMENT) return bridgeTarget(bridge, 'from', 'hub')
  return bridgeTarget(bridge, 'to', 'hub')
}

function routeFromHub(position: THREE.Vector3, target: NavigationTarget): NavigationTarget {
  if (target.island < 0) return target
  const bridge = BRIDGES[target.island]
  if (!bridge || bridge.length <= 0) return target
  // The endpoint is a transition, not a destination: once reached, point down
  // the bridge so the player cannot remain aimed at the gate indefinitely.
  if (nearEndpoint(position, bridge.from)) return bridgeTarget(bridge, 'to', 'bridge')
  return bridgeTarget(bridge, 'from', 'bridge')
}

function bridgeTarget(bridge: BridgeRoute, side: 'from' | 'to', kind: 'bridge' | 'hub'): NavigationTarget {
  return { pos: side === 'from' ? bridge.from : bridge.to, kind, island: bridge.index }
}

function locate(position: THREE.Vector3, currentIsland: number): Location {
  const projection = nearestBridge(position)
  const island = islandAt(position)
  if (island >= 0) {
    const ground = ISLANDS[island]
    const onGround = Math.hypot(position.x - ground.x, position.z - ground.z) < ground.r - 0.1
    // An island-rim position may project onto the bridge's wider recovery corridor while
    // still being sideways off the real deck. Align at the shore before aiming for the hub.
    if (onGround && (!projection || projection.bridge.index !== island || projection.lateralSq > RETURN_ALIGNMENT ** 2)) {
      return { kind: 'island', island }
    }
  }
  if (projection && (projection.lateralSq <= BRIDGE_CORRIDOR ** 2 || nearEndpoint(position, projection.bridge.from) || nearEndpoint(position, projection.bridge.to))) {
    return { kind: 'bridge', projection }
  }

  if (island >= 0) return { kind: 'island', island }

  // Keep a valid caller-provided island useful at the island edge even when a
  // physics frame has temporarily moved the player just outside its expanded
  // radius. Invalid values deliberately fall back to hub routing.
  if (validIsland(currentIsland) && nearIsland(position, currentIsland)) {
    return { kind: 'island', island: currentIsland }
  }
  return { kind: 'hub' }
}

function nearestBridge(position: THREE.Vector3): BridgeProjection | null {
  let nearest: BridgeProjection | null = null
  let best = Infinity
  for (const bridge of BRIDGES) {
    if (bridge.length <= 0) continue
    const relX = position.x - bridge.from.x
    const relZ = position.z - bridge.from.z
    const t = (relX * bridge.dirX + relZ * bridge.dirZ) / bridge.length
    if (t < -0.16 || t > 1.16) continue
    const closestX = bridge.from.x + bridge.dirX * bridge.length * t
    const closestZ = bridge.from.z + bridge.dirZ * bridge.length * t
    const dx = position.x - closestX
    const dz = position.z - closestZ
    const lateralSq = dx * dx + dz * dz
    if (lateralSq < best) {
      best = lateralSq
      nearest = { bridge, t, lateralSq }
    }
  }
  return nearest
}

function islandAt(position: THREE.Vector3): number {
  for (let i = 0; i < ISLANDS.length; i += 1) {
    const island = ISLANDS[i]
    if (Math.hypot(position.x - island.x, position.z - island.z) < island.r + 3) return i
  }
  return -1
}

function nearIsland(position: THREE.Vector3, islandIndex: number): boolean {
  const island = ISLANDS[islandIndex]
  return !!island && Math.hypot(position.x - island.x, position.z - island.z) < island.r + ENDPOINT_RADIUS
}

function nearEndpoint(position: THREE.Vector3, endpoint: THREE.Vector3): boolean {
  return Math.hypot(position.x - endpoint.x, position.z - endpoint.z) <= ENDPOINT_RADIUS
}

function validIsland(index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < ISLANDS.length
}

function finiteVector(value: unknown): value is THREE.Vector3 {
  if (!value || typeof value !== 'object') return false
  const vector = value as { x?: unknown; y?: unknown; z?: unknown }
  return Number.isFinite(vector.x) && Number.isFinite(vector.y) && Number.isFinite(vector.z)
}

function validTarget(value: NavigationTarget): boolean {
  return !!value && validIslandOrHub(value.island) && VALID_KINDS.has(value.kind) && finiteVector(value.pos)
}

function validIslandOrHub(index: number): boolean {
  return index === -1 || validIsland(index)
}
