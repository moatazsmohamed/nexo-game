import { describe, expect, it } from 'vitest'
import { DEFAULT_ACCESSORIES, GLASSES_IDS, HAT_CHOICES, isGlasses, isHatChoice, parseAccessories, resolveHat } from '../src/game/accessories'
import { OUTFITS } from '../src/game/outfits'
import { defaultSave, parseSave, SaveStore } from '../src/engine/save'

describe('accessories', () => {
  it('keeps the island hat by default and lets the player override it', () => {
    expect(resolveHat('cap', 'auto')).toBe('cap')
    expect(resolveHat('beanie', 'auto')).toBe('beanie')
    expect(resolveHat('cap', 'none')).toBe('none')
    expect(resolveHat('none', 'visor')).toBe('visor')
    expect(resolveHat('cap', 'beanie')).toBe('beanie')
  })

  it('falls back to the default piece for anything unrecognised', () => {
    expect(parseAccessories(undefined)).toEqual(DEFAULT_ACCESSORIES)
    expect(parseAccessories(null)).toEqual(DEFAULT_ACCESSORIES)
    expect(parseAccessories([])).toEqual(DEFAULT_ACCESSORIES)
    expect(parseAccessories({ glasses: 'laser', hat: 'helmet' })).toEqual(DEFAULT_ACCESSORIES)
    expect(parseAccessories({ glasses: 'sun' })).toEqual({ glasses: 'sun', hat: 'auto' })
    expect(parseAccessories({ hat: 'cap' })).toEqual({ glasses: 'none', hat: 'cap' })
  })

  it('accepts exactly the ids the picker offers', () => {
    for (const id of GLASSES_IDS) expect(isGlasses(id)).toBe(true)
    for (const id of HAT_CHOICES) expect(isHatChoice(id)).toBe(true)
    expect(isGlasses('none')).toBe(true)
    expect(isHatChoice('auto')).toBe(true)
    expect(isGlasses('glasses')).toBe(false)
    expect(isHatChoice('crown')).toBe(false)
    expect(isGlasses(7)).toBe(false)
    expect(isHatChoice(null)).toBe(false)
  })

  it('saves the choice with the character and keeps it on progress reset', () => {
    const saved = parseSave(JSON.stringify({ version: 2, accessories: { glasses: 'square', hat: 'beanie' } }))
    expect(saved.accessories).toEqual({ glasses: 'square', hat: 'beanie' })

    const broken = parseSave(JSON.stringify({ version: 2, accessories: 'sun' }))
    expect(broken.accessories).toEqual(defaultSave().accessories)

    const mem = new Map<string, string>()
    const store = new SaveStore({ getItem: k => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) })
    store.update({ accessories: { glasses: 'round', hat: 'cap' }, xp: 120 })
    store.resetProgress()
    expect(store.data.accessories).toEqual({ glasses: 'round', hat: 'cap' })
    expect(store.data.xp).toBe(0)
  })

  it('gives every island a hat the picker can offer', () => {
    for (const outfit of OUTFITS) expect(isHatChoice(outfit.hat), outfit.id).toBe(true)
  })
})
