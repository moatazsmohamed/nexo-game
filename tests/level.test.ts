import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/game/config'
import { ISLANDS } from '../src/game/content'
import { bridgeEnds, HUB, rng } from '../src/game/world'

describe('level', () => {
  it('bridges are walkable slopes that connect hub and island rims', () => {
    for (const isl of ISLANDS) {
      const { from, to } = bridgeEnds(isl)
      const run = Math.hypot(to.x - from.x, to.z - from.z)
      expect(run).toBeGreaterThan(5)
      expect(Math.atan2(Math.abs(to.y - from.y), run)).toBeLessThan((30 * Math.PI) / 180)
      expect(Math.hypot(from.x, from.z)).toBeCloseTo(HUB.r - 0.6, 3)
    }
  })

  it('golden-letter stones are reachable with one jump', () => {
    const apex = CONFIG.player.jumpSpeed ** 2 / (2 * -CONFIG.player.gravity)
    expect(apex).toBeGreaterThan(0.9 + 0.3)
    const airtime = (2 * CONFIG.player.jumpSpeed) / -CONFIG.player.gravity
    expect(CONFIG.player.walkSpeed * airtime).toBeGreaterThan(2.6 - 1.2 + 0.5)
  })

  it('islands do not overlap each other or the hub', () => {
    for (let a = 0; a < ISLANDS.length; a += 1) {
      expect(Math.hypot(ISLANDS[a].x, ISLANDS[a].z)).toBeGreaterThan(HUB.r + ISLANDS[a].r + 6)
      for (let b = a + 1; b < ISLANDS.length; b += 1) {
        const d = Math.hypot(ISLANDS[a].x - ISLANDS[b].x, ISLANDS[a].z - ISLANDS[b].z)
        expect(d).toBeGreaterThan(ISLANDS[a].r + ISLANDS[b].r + 6)
      }
    }
  })

  it('rng is deterministic', () => {
    const a = rng(7)
    const b = rng(7)
    for (let i = 0; i < 5; i += 1) expect(a()).toBe(b())
  })
})
