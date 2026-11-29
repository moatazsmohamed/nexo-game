import { describe, expect, it } from 'vitest'
import ar from '../src/i18n/ar.json'
import { THEMES, THEME_ORDER } from '../src/game/themes'
import { ISLANDS } from '../src/game/content'

describe('arabic text and themes', () => {
  it('has non-empty Arabic strings', () => {
    for (const [key, value] of Object.entries(ar)) expect(value.trim().length, key).toBeGreaterThan(0)
    expect(ar['game.title']).toBe('نِكسو')
    expect(ar['game.latin']).toBe('NEXO')
  })

  it('every theme paints every island role and base role', () => {
    const story = Object.keys(THEMES.story.roles)
    for (const id of THEME_ORDER) {
      expect(Object.keys(THEMES[id].roles).sort()).toEqual([...story].sort())
      for (const isl of ISLANDS) for (const r of ['ground', 'main', 'accent']) expect(THEMES[id].roles[`isl:${isl.id}:${r}`], `${id} ${isl.id} ${r}`).toBeTruthy()
    }
  })
})
