import { describe, expect, it } from 'vitest'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { SHIELDS_PER_ISLAND, LETTERS_PER_ISLAND } from '../src/game/content'
import { LAYOUTS } from '../src/game/layouts'
import { World } from '../src/game/world'
import type { LayoutId } from '../src/game/layouts'

describe('collectible geometry in every actual world layout', () => {
  it.each(Object.keys(LAYOUTS) as LayoutId[])('%s has stable collectible IDs, totals and physical supports', async layout => {
    await initPhysics()
    const physics = new Physics()
    const world = new World(physics, 256, layout)
    try {
      physics.step(1 / 60)
      for (const [spots, count, height, beyond] of [
        [world.shields, SHIELDS_PER_ISLAND, 1.1, false],
        [world.letters, LETTERS_PER_ISLAND, 1.9, true],
      ] as const) {
        expect(spots).toHaveLength(world.islandPlaces.length * count)
        expect(new Set(spots.map(s => s.island + ':' + s.index)).size).toBe(spots.length)
        for (const [index, place] of world.islandPlaces.entries()) {
          const local = spots.filter(s => s.island === index)
          expect(local.map(s => s.index).sort((a,b)=>a-b)).toEqual(Array.from({length:count},(_,i)=>i))
          for (const spot of local) {
            const {pos}=spot
            expect(pos.toArray().every(Number.isFinite)).toBe(true)
            const distance = Math.hypot(pos.x-place.x, pos.z-place.z)
            if (beyond) expect(distance).toBeCloseTo(place.r+2.6, 5)
            else expect(distance).toBeLessThan(place.r-0.6)
            expect(pos.y).toBeCloseTo(place.top+height, 5)
            // The support must intersect a small sphere immediately below the
            // intended top, and the avatar volume above it must be unobstructed.
            // A shape query avoids a grazing zero-width ray's numerical misses.
            const rotation = { x: 0, y: 0, z: 0, w: 1 }
            const foot = pos.clone().setY(place.top + (beyond ? 0.9 : 0) - 0.02)
            const volume = new RAPIER.Ball(0.10)
            const clearance = new RAPIER.Capsule(0.5, 0.42)
            let supported = false, blocked = false
            physics.world.forEachCollider(c => {
              if (c.intersectsShape(volume, foot, rotation)) supported = true
              if (c.intersectsShape(clearance, pos, rotation)) blocked = true
            })
            expect(supported, layout+'/'+index+'/'+spot.index+'/'+beyond).toBe(true)
            expect(blocked, layout+'/'+index+'/'+spot.index+'/'+beyond).toBe(false)
          }
        }
      }
    } finally { physics.dispose() }
  })
})
