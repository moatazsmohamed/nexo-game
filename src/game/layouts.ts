/**
 * World maps. Every world can have its own island layout: where the eight islands sit around the
 * hub, how big they are and how high. Bridges always run straight from the hub rim to an island
 * rim, so a layout is just a list of places. Nothing else about the game depends on the layout.
 *
 * A world that is not listed here uses the original ring. The theme decides the layout, and the
 * page reloads when the child picks a world with a different one (the map is built once).
 */
import { ISLANDS } from './content'
import type { ThemeId } from '../engine/save'

export type Place = { x: number; z: number; top: number; r: number }
export type LayoutId = 'ring' | 'factory' | 'archipelago' | 'skyline' | 'trail'

/** The hub every layout is built around. */
export const HUB_PLACE = { x: 0, z: 0, top: 0, r: 15 }

/** Layout of each world. */
export const LAYOUT_OF_THEME: Record<ThemeId, LayoutId> = {
  story: 'ring',
  neon: 'skyline',
  paper: 'trail',
  robots: 'factory',
  ocean: 'archipelago',
}

export function layoutOf(theme: ThemeId): LayoutId {
  return LAYOUT_OF_THEME[theme] ?? 'ring'
}

function polar(deg: number, dist: number, top: number, r: number): Place {
  const a = (deg * Math.PI) / 180
  return { x: Math.round(Math.cos(a) * dist), z: Math.round(Math.sin(a) * dist), top, r }
}

/** The original map: the places the island data was written with. */
const RING: Place[] = ISLANDS.map(i => ({ x: i.x, z: i.z, top: i.top, r: i.r }))

/**
 * Robot Factory: two rings like the floors of a factory. Four small islands close to the hub
 * (the first four lessons), then four bigger ones out on the far ring, each a little higher.
 */
const FACTORY: Place[] = [
  ...[45, 135, 225, 315].map(deg => polar(deg, 38, 2, 10)),
  ...[0, 90, 180, 270].map(deg => polar(deg, 60, 4, 12)),
]

/**
 * Calm Sea: a slow spiral. The islands wind outward from the hub like a shell, each one a bit
 * farther than the last, so the lessons feel like swimming out along a current.
 */
const ARCHIPELAGO: Place[] = Array.from({ length: 8 }, (_, i) => polar(-90 + i * 47, 36 + i * 3.4, 2 + (i % 3), 10 + (i % 2)))

/**
 * Neon City: a skyline. Uneven gaps like city blocks, near and far islands taking turns, and the
 * heights going up and down like towers of different sizes.
 */
const SKYLINE: Place[] = [
  polar(-80, 40, 1, 10), polar(-35, 58, 5, 11), polar(8, 42, 2, 10), polar(52, 58, 6, 12),
  polar(100, 40, 1, 10), polar(150, 58, 5, 11), polar(195, 42, 3, 10), polar(240, 58, 4, 12),
]

/**
 * Paper Sky: a paper trail. The islands fan out over one side of the hub, like a folded paper
 * airplane's path, in two staggered rows; the other side of the hub is open sky.
 */
const TRAIL: Place[] = [
  polar(200, 38, 2, 10), polar(250, 38, 3, 10), polar(300, 38, 3, 10), polar(350, 38, 4, 10),
  polar(225, 57, 3, 9), polar(275, 57, 4, 9), polar(325, 57, 5, 9), polar(15, 57, 5, 9),
]

export const LAYOUTS: Record<LayoutId, Place[]> = { ring: RING, factory: FACTORY, archipelago: ARCHIPELAGO, skyline: SKYLINE, trail: TRAIL }

export function placesFor(id: LayoutId): Place[] {
  return LAYOUTS[id] ?? RING
}

/** Shortest distance from point (px, pz) to the segment a-b, on the ground plane. */
export function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2))
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}

/** Why a layout would not work, as readable problems (empty list = fine). Used by the tests. */
export function layoutProblems(places: Place[], count = ISLANDS.length): string[] {
  const out: string[] = []
  if (places.length !== count) out.push(`needs ${count} islands, has ${places.length}`)
  places.forEach((a, i) => {
    const d = Math.hypot(a.x - HUB_PLACE.x, a.z - HUB_PLACE.z)
    const bridge = d - HUB_PLACE.r - a.r + 1.2
    if (bridge < 8) out.push(`island ${i}: bridge too short (${bridge.toFixed(1)})`)
    if (bridge > 36) out.push(`island ${i}: bridge too long (${bridge.toFixed(1)})`)
    if (Math.abs(a.top - HUB_PLACE.top) > 6) out.push(`island ${i}: too high or low`)
    if (a.r < 8 || a.r > 14) out.push(`island ${i}: odd size`)
    places.forEach((b, j) => {
      if (j <= i) return
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r
      if (gap < 8) out.push(`islands ${i} and ${j}: only ${gap.toFixed(1)} apart`)
    })
    // The bridge to island i must not run through another island or its approach.
    places.forEach((b, j) => {
      if (j === i) return
      const dist = distToSegment(b.x, b.z, HUB_PLACE.x, HUB_PLACE.z, a.x, a.z)
      if (dist < b.r + 4) out.push(`bridge ${i} runs over island ${j}`)
    })
    // Two bridges leave the hub at least ~16 degrees apart so they do not overlap at the rim.
    places.forEach((b, j) => {
      if (j <= i) return
      let da = Math.abs(Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x))
      if (da > Math.PI) da = Math.PI * 2 - da
      if (da < 0.28) out.push(`bridges ${i} and ${j} start too close together`)
    })
  })
  return out
}
