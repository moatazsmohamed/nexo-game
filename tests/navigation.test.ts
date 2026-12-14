import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ISLANDS } from '../src/game/content'
import { bridgeEnds, HUB } from '../src/game/world'
import { routeObjective, type NavigationTarget } from '../src/game/navigation'

const target = (island: number, kind: NavigationTarget['kind'] = 'decision'): NavigationTarget => ({
  pos: island < 0 ? new THREE.Vector3(0, HUB.top + 1, 4.4) : new THREE.Vector3(ISLANDS[island].x, ISLANDS[island].top + 1, ISLANDS[island].z),
  kind,
  island,
})

const bridge = (island: number) => bridgeEnds(ISLANDS[island])
const lerpXZ = (a: THREE.Vector3, b: THREE.Vector3, t: number, y = a.y): THREE.Vector3 => new THREE.Vector3(
  a.x + (b.x - a.x) * t,
  y,
  a.z + (b.z - a.z) * t,
)

function isFiniteVector(value: THREE.Vector3): boolean {
  return Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)
}

describe('journey navigation', () => {
  it('routes from the hub to the destination bridge gate', () => {
    const result = routeObjective(new THREE.Vector3(0, 10, 9), target(0), -1)
    expect(result.kind).toBe('bridge')
    expect(result.island).toBe(0)
    expect(result.pos).toEqual(bridge(0).from)
  })

  it('points ahead to the island outer endpoint after crossing the hub gate', () => {
    const { from, to } = bridge(0)
    const position = lerpXZ(from, to, 0.25, 123)
    const result = routeObjective(position, target(0), -1)
    const forward = new THREE.Vector3(to.x - position.x, 0, to.z - position.z)
    const waypoint = new THREE.Vector3(result.pos.x - position.x, 0, result.pos.z - position.z)

    expect(result.kind).toBe('bridge')
    expect(result.pos).toEqual(to)
    expect(waypoint.dot(forward)).toBeGreaterThan(0)
  })

  it('hands off to the island objective on real island arrival', () => {
    const destination = target(0, 'quiz')
    const result = routeObjective(new THREE.Vector3(ISLANDS[0].x, 400, ISLANDS[0].z), destination, 0)
    expect(result).toBe(destination)
  })

  it('exits an island through its outer endpoint, then its hub-side endpoint', () => {
    const destination = target(1)
    const { from, to } = bridge(0)

    const island = routeObjective(new THREE.Vector3(ISLANDS[0].x, ISLANDS[0].top, ISLANDS[0].z), destination, 0)
    expect(island.kind).toBe('hub')
    expect(island.pos).toEqual(to)

    const outer = routeObjective(to.clone().setY(999), destination, 0)
    expect(outer.kind).toBe('hub')
    expect(outer.pos).toEqual(from)
  })

  it('takes the new island gate after reaching the plaza', () => {
    const destination = target(1)
    const { from, to } = bridge(1)

    const gate = routeObjective(new THREE.Vector3(HUB.x, 77, HUB.z), destination, -1)
    expect(gate.kind).toBe('bridge')
    expect(gate.pos).toEqual(from)

    const outbound = routeObjective(from.clone().setY(-30), destination, -1)
    expect(outbound.kind).toBe('bridge')
    expect(outbound.pos).toEqual(to)
  })

  for (const [progress, offset] of [[1.08, 2.4], [0.995, 2]]) {
    it(`aligns a player on solid island ground before returning at bridge offset ${offset}`, () => {
      const { from, to } = bridge(0)
      const position = lerpXZ(from, to, progress)
      const sideways = new THREE.Vector3(-(to.z - from.z), 0, to.x - from.x).normalize()
      position.addScaledVector(sideways, offset)
      expect(Math.hypot(position.x - ISLANDS[0].x, position.z - ISLANDS[0].z)).toBeLessThan(ISLANDS[0].r)
      const result = routeObjective(position, target(1), 0)
      expect(result.kind).toBe('hub')
      expect(result.pos).toEqual(to)
    })
  }

  it('keeps walking back along an old bridge aimed at the hub', () => {
    const old = bridge(0)
    const position = lerpXZ(old.from, old.to, 0.62, 3)
    const result = routeObjective(position, target(1), -1)
    const towardHub = new THREE.Vector3(old.from.x - position.x, 0, old.from.z - position.z)
    const waypoint = new THREE.Vector3(result.pos.x - position.x, 0, result.pos.z - position.z)

    expect(result.kind).toBe('hub')
    expect(result.pos).toEqual(old.from)
    expect(waypoint.dot(towardHub)).toBeGreaterThan(0)
  })

  it('routes a hub boss off an island through both return waypoints', () => {
    const boss = target(-1, 'boss')
    const { from, to } = bridge(0)

    expect(routeObjective(new THREE.Vector3(ISLANDS[0].x, 2, ISLANDS[0].z), boss, 0)).toMatchObject({ kind: 'hub', island: 0, pos: to })
    expect(routeObjective(to.clone(), boss, 0)).toMatchObject({ kind: 'hub', island: 0, pos: from })
    expect(routeObjective(new THREE.Vector3(HUB.x, 0, HUB.z), boss, -1)).toBe(boss)
  })

  it('uses horizontal projection, so height and bridge-edge movement do not flip the route', () => {
    const { from, to } = bridge(0)
    const mid = lerpXZ(from, to, 0.5)
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    const normalX = -(to.z - from.z) / length
    const normalZ = (to.x - from.x) / length
    const edge = new THREE.Vector3(mid.x + normalX * 2.65, -200, mid.z + normalZ * 2.65)
    const high = routeObjective(mid.clone().setY(1000), target(0), -1)
    const low = routeObjective(edge, target(0), -1)

    expect(high.kind).toBe('bridge')
    expect(high.pos).toEqual(to)
    expect(low.kind).toBe('bridge')
    expect(low.pos).toEqual(to)
  })

  it('does not hand off to a station while still outside the real island radius', () => {
    const { from, to } = bridge(0)
    const position = lerpXZ(from, to, 0.91, ISLANDS[0].top + 50)
    const result = routeObjective(position, target(0), -1)
    expect(result.kind).toBe('bridge')
    expect(result.pos).toEqual(to)
  })

  it('falls back to a finite hub target for invalid destination data', () => {
    const invalid = { pos: new THREE.Vector3(Number.NaN, Infinity, 0), kind: 'not-a-kind', island: 999 } as unknown as NavigationTarget
    const result = routeObjective(new THREE.Vector3(0, 0, 0), invalid, -1)
    expect(isFiniteVector(result.pos)).toBe(true)
    expect(result.island).toBe(-1)
    expect(result.kind).toBe('boss')

    const fromInvalidCurrent = routeObjective(new THREE.Vector3(0, 0, 0), target(0), 999)
    expect(isFiniteVector(fromInvalidCurrent.pos)).toBe(true)
    expect(fromInvalidCurrent.pos).toEqual(bridge(0).from)
  })
})
