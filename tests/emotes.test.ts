import { describe, expect, it } from 'vitest'
import { EMOTE_IDS, EMOTE_SECONDS, emotePose, isEmoteId } from '../src/game/emotes'

describe('emotes', () => {
  it('accepts exactly the three emotes and nothing else', () => {
    for (const id of EMOTE_IDS) expect(isEmoteId(id)).toBe(true)
    expect(isEmoteId('dance')).toBe(false)
    expect(isEmoteId('')).toBe(false)
    expect(isEmoteId(3)).toBe(false)
    expect(EMOTE_IDS).toEqual(['wave', 'cheer', 'spin'])
    for (const id of EMOTE_IDS) expect(EMOTE_SECONDS[id]).toBeGreaterThan(0.5)
  })

  it('raises one arm for a wave and both for a cheer', () => {
    const wave = emotePose('wave', 0.3)
    expect(wave.armZ[1]).toBeGreaterThan(1.5)
    expect(Math.abs(wave.armZ[0])).toBeLessThan(0.2)
    const cheer = emotePose('cheer', 0.3)
    expect(cheer.armZ[0]).toBeGreaterThan(1.5)
    expect(cheer.armZ[1]).toBeLessThan(-1.5)
  })

  it('turns a full circle for the spin and lands back on the facing', () => {
    expect(emotePose('spin', 0).spin).toBe(0)
    expect(emotePose('spin', EMOTE_SECONDS.spin).spin).toBeCloseTo(Math.PI * 2, 5)
    expect(emotePose('spin', 99).spin).toBeCloseTo(Math.PI * 2, 5)
  })

  it('never spins and swings less when reduced motion is on', () => {
    for (const id of EMOTE_IDS) {
      const quiet = emotePose(id, 0.4, true)
      expect(quiet.spin).toBe(0)
      const full = emotePose(id, 0.4, false)
      // The arms keep their shape, only the swing is halved and the spin is dropped.
      expect(Math.abs(quiet.armX[0])).toBeLessThanOrEqual(Math.abs(full.armX[0]) + 0.1)
    }
  })

  it('stays finite for odd elapsed values', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -5]) {
      const pose = emotePose('wave', bad)
      expect(Number.isFinite(pose.armX[0])).toBe(true)
      expect(Number.isFinite(pose.armX[1])).toBe(true)
      expect(Number.isFinite(pose.spin)).toBe(true)
      expect(Number.isFinite(pose.lean)).toBe(true)
      expect(Number.isFinite(pose.head)).toBe(true)
    }
  })
})
