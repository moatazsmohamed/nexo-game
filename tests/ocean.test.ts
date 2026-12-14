import { describe, expect, it } from 'vitest'
import { THEME_ORDER, THEMES } from '../src/game/themes'
import { MUSIC_PLANS } from '../src/engine/audio'
import { defaultSave, parseSave } from '../src/engine/save'
import { ACTIVITIES, CARD_ACTIVITIES } from '../src/game/activities'

describe('Calm Sea world', () => {
  it('is offered in the picker with a name', () => {
    expect(THEME_ORDER).toContain('ocean')
    expect(THEMES.ocean.name).toBeTruthy()
  })

  it('paints every material role every other world paints', () => {
    const want = Object.keys(THEMES.story.roles).sort()
    expect(Object.keys(THEMES.ocean.roles).sort()).toEqual(want)
  })

  it('is calm: no stars, no outlines, soft glow only, a music plan with no drums', () => {
    expect(THEMES.ocean.stars).toBe(false)
    expect(THEMES.ocean.edges).toBeNull()
    for (const p of Object.values(THEMES.ocean.roles)) expect(p.ei ?? 0).toBeLessThanOrEqual(0.5)
    expect(MUSIC_PLANS.ocean.drums).toBe('none')
  })

  it('has a chat activity of three cards', () => {
    expect(ACTIVITIES.map(a => a.id)).toContain('dolphin')
    expect(CARD_ACTIVITIES.dolphin.cards).toHaveLength(3)
  })

  it('keeps the chosen world in the save', () => {
    expect(defaultSave().theme).toBe('story')
    expect(parseSave(JSON.stringify({ version: 2, theme: 'ocean' })).theme).toBe('ocean')
  })
})
