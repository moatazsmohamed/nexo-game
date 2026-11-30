import { describe, expect, it } from 'vitest'
import { LENS_SPOTS, missingLensSpots, toggleLensSpot, type LensSpot } from '../src/game/privacyLens'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'

describe('Privacy Lens postcard', () => {
  it('checks every combination; an optional sticker never blocks a safe card', () => {
    const { length } = LENS_SPOTS
    for (let bits = 0; bits < 2 ** length; bits++) {
      const mask = LENS_SPOTS.filter((_, index) => (bits & (1 << index)) !== 0)
      const missing = missingLensSpots(mask)
      expect(missing.includes('address')).toBe(!mask.includes('address'))
      expect(missing.includes('school')).toBe(!mask.includes('school'))
      expect(missing).not.toContain('star')
      expect(missing).not.toContain('skyline')
      expect(missing.length === 0).toBe(mask.includes('address') && mask.includes('school'))
    }
  })

  it('lets a child uncover a detail without removing other covers or mutating a prior preview', () => {
    const original: readonly LensSpot[] = Object.freeze(['school', 'star'])
    const covered = toggleLensSpot(original, 'address')
    expect(missingLensSpots(covered)).toEqual([])
    const reopened = toggleLensSpot(covered, 'school')
    expect(missingLensSpots(reopened)).toEqual(['school'])
    expect(reopened).toEqual(['star', 'address'])
    expect(toggleLensSpot(covered, 'address')).toEqual(original)
    expect(original).toEqual(['school', 'star'])
    expect(covered).toEqual(['school', 'star', 'address'])
  })

  it('names each object and its fictional detail in both languages, including the retry hint', () => {
    for (const copy of [ar, en]) {
      for (const id of LENS_SPOTS) {
        expect(copy[`lens.spot.${id}`]).toBeTruthy()
        expect(copy[`lens.detail.${id}`]).not.toEqual(copy[`lens.spot.${id}`])
      }
      expect(copy['lens.missing']).toContain('{items}')
    }
  })
})
