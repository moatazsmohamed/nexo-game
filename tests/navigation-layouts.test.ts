import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { LAYOUTS, placesFor, type Place } from '../src/game/layouts'
import { bridgeEnds, HUB } from '../src/game/world'
import { routeObjective, type NavigationTarget } from '../src/game/navigation'

const layoutCases = Object.entries(LAYOUTS) as [string, Place[]][]

function target(places: readonly Place[], island: number, kind: NavigationTarget['kind'] = 'decision'): NavigationTarget {
  const place = places[island]
  return {
    pos: new THREE.Vector3(place.x, place.top + 1, place.z),
    kind,
    island,
  }
}

function lerpXZ(a: THREE.Vector3, b: THREE.Vector3, t: number, y = a.y): THREE.Vector3 {
  return new THREE.Vector3(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t)
}

describe('layout-aware journey navigation', () => {
  for (const [id, places] of layoutCases) {
    it(`${id} uses its own hub gate, bridge endpoint, and island exit`, () => {
      const first = bridgeEnds(places[0])
      const destination = target(places, 0)

      const gate = routeObjective(new THREE.Vector3(HUB.x, 77, HUB.z), destination, -1, places)
      expect(gate).toMatchObject({ kind: 'bridge', island: 0 })
      expect(gate.pos).toEqual(first.from)

      const mid = lerpXZ(first.from, first.to, 0.5, 123)
      const forward = routeObjective(mid, destination, -1, places)
      expect(forward).toMatchObject({ kind: 'bridge', island: 0, pos: first.to })

      const exit = routeObjective(new THREE.Vector3(places[0].x, places[0].top, places[0].z), target(places, 1), 0, places)
      expect(exit).toMatchObject({ kind: 'hub', island: 0, pos: first.to })

      const handoff = routeObjective(first.to.clone().setY(999), target(places, 1), 0, places)
      expect(handoff).toMatchObject({ kind: 'hub', island: 0, pos: first.from })
    })

    it(`${id} preserves layout heights and hands off safely from the plaza`, () => {
      const first = bridgeEnds(places[0])
      const second = bridgeEnds(places[1])
      const destination = target(places, 1, 'quiz')

      expect(first.from.y).toBe(HUB.top)
      expect(first.to.y).toBe(places[0].top)
      expect(second.to.y).toBe(places[1].top)

      const nextGate = routeObjective(first.from.clone().setY(-30), destination, -1, places)
      expect(nextGate).toMatchObject({ kind: 'bridge', island: 1, pos: second.from })

      const outbound = routeObjective(second.from.clone().setY(-30), destination, -1, places)
      expect(outbound).toMatchObject({ kind: 'bridge', island: 1, pos: second.to })
      expect(Number.isFinite(outbound.pos.y)).toBe(true)
    })
  }

  it('does not mutate supplied places or leak custom geometry into the shared default layout', () => {
    const custom = placesFor('factory').map(place => ({ ...place }))
    const before = custom.map(place => ({ ...place }))
    const customGate = bridgeEnds(custom[0])
    const customResult = routeObjective(new THREE.Vector3(0, 20, 0), target(custom, 0), -1, custom)

    expect(customResult.pos).toEqual(customGate.from)
    expect(custom).toEqual(before)

    const defaultPlaces = placesFor('ring')
    const defaultGate = bridgeEnds(defaultPlaces[0])
    const defaultResult = routeObjective(new THREE.Vector3(0, 20, 0), target(defaultPlaces, 0), -1)
    expect(defaultResult.pos).toEqual(defaultGate.from)
    expect(defaultResult.pos).not.toEqual(customGate.from)
  })

  it('falls back safely when a supplied layout cannot validate a destination index', () => {
    const shortPlaces = placesFor('ring').slice(0, 1)
    const invalid = target(placesFor('ring'), 7)
    const result = routeObjective(new THREE.Vector3(0, 0, 0), invalid, -1, shortPlaces)

    expect(result).toMatchObject({ kind: 'boss', island: -1 })
    expect(Number.isFinite(result.pos.x)).toBe(true)
    expect(Number.isFinite(result.pos.y)).toBe(true)
    expect(Number.isFinite(result.pos.z)).toBe(true)
  })
})

describe('all backward bridge approaches stay on the deck until reaching solid plaza', () => {
  for (const [id, places] of layoutCases) {
    it(`${id}: all ${places.length} bridges keep the hub waypoint through the last off-plaza metre`, () => {
      const hub = { pos: new THREE.Vector3(0, 1, 4.4), kind: 'boss', island: -1 } as const
      for (const [index, place] of places.entries()) {
        const edge = bridgeEnds(place)
        const length = edge.from.distanceTo(edge.to)
        const horizontalLength = Math.hypot(edge.to.x - edge.from.x, edge.to.z - edge.from.z)
        const direction = edge.to.clone().sub(edge.from).setY(0).normalize()
        for (const ratio of [0.85, 0.5, 0.25, 0.65 / horizontalLength]) {
          const point = edge.from.clone().lerp(edge.to, ratio)
          expect(point.length()).toBeLessThan(length + 30)
          expect(Math.hypot(point.x, point.z)).toBeGreaterThan(HUB.r)
          const next = routeObjective(point, hub, -1, places)
          expect(next).toMatchObject({ pos: edge.from, kind: 'hub', island: index })
          expect(next.pos.clone().sub(point).dot(direction)).toBeLessThan(0)
        }
        const reached = edge.from.clone().addScaledVector(direction, -0.2)
        expect(routeObjective(reached, hub, -1, places)).toBe(hub)
        const destination = target(places, (index + 1) % places.length)
        expect(routeObjective(edge.from, destination, -1, places).pos).toEqual(bridgeEnds(places[destination.island]).from)
      }
    })
  }
})
