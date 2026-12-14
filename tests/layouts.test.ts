import { describe, expect, it } from 'vitest'
import { LAYOUTS, LAYOUT_OF_THEME, layoutOf, layoutProblems, placesFor, distToSegment } from '../src/game/layouts'
import { THEME_ORDER } from '../src/game/themes'
import { ISLANDS } from '../src/game/content'

describe('world layouts', () => {
  it('gives every world a layout that exists', () => {
    for (const id of THEME_ORDER) {
      expect(LAYOUT_OF_THEME[id], id).toBeTruthy()
      expect(LAYOUTS[layoutOf(id)], id).toBeTruthy()
    }
  })

  it('keeps the original ring exactly as the island data has it', () => {
    placesFor('ring').forEach((p, i) => {
      expect(p).toEqual({ x: ISLANDS[i].x, z: ISLANDS[i].z, top: ISLANDS[i].top, r: ISLANDS[i].r })
    })
  })

  it('every layout is playable: islands apart, bridges clear, sensible lengths', () => {
    for (const [id, places] of Object.entries(LAYOUTS)) expect(layoutProblems(places), id).toEqual([])
  })

  it('the checker catches a bad layout', () => {
    const bad = placesFor('ring').map(p => ({ ...p }))
    bad[1] = { ...bad[0], x: bad[0].x + 5 }
    expect(layoutProblems(bad).length).toBeGreaterThan(0)
  })

  it('measures distance to a segment', () => {
    expect(distToSegment(0, 5, -10, 0, 10, 0)).toBeCloseTo(5)
    expect(distToSegment(20, 0, -10, 0, 10, 0)).toBeCloseTo(10)
  })
})

describe('Robot Factory map', () => {
  it('differs from the ring and uses the factory layout', () => {
    expect(layoutOf('robots')).toBe('factory')
    expect(LAYOUTS.factory).not.toEqual(LAYOUTS.ring)
  })
  it('keeps the first four lessons close to the hub and the last four on the far ring', () => {
    const d = LAYOUTS.factory.map(p => Math.hypot(p.x, p.z))
    expect(Math.max(...d.slice(0, 4))).toBeLessThan(Math.min(...d.slice(4)))
  })
})

describe('Calm Sea map', () => {
  it('winds outward: each island is farther from the hub than the one before', () => {
    expect(layoutOf('ocean')).toBe('archipelago')
    const d = LAYOUTS.archipelago.map(p => Math.hypot(p.x, p.z))
    for (let i = 1; i < d.length; i += 1) expect(d[i]).toBeGreaterThan(d[i - 1])
  })
})

describe('Neon City map', () => {
  it('is a skyline: near and far islands take turns and heights vary', () => {
    expect(layoutOf('neon')).toBe('skyline')
    const d = LAYOUTS.skyline.map(p => Math.hypot(p.x, p.z))
    for (let i = 1; i < d.length; i += 1) expect(Math.abs(d[i] - d[i - 1])).toBeGreaterThan(10)
    expect(new Set(LAYOUTS.skyline.map(p => p.top)).size).toBeGreaterThan(3)
  })
})

describe('Paper Sky map', () => {
  it('fans out over one side of the hub and leaves the other side open', () => {
    expect(layoutOf('paper')).toBe('trail')
    const zs = LAYOUTS.trail.map(p => p.z)
    expect(zs.filter(z => z < 0).length).toBeGreaterThanOrEqual(7)
  })
})
