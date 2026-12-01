import { describe, expect, it } from 'vitest'
import { THEME_ORDER, THEMES } from '../src/game/themes'
import { MUSIC_PLANS } from '../src/engine/audio'
import { defaultSave, parseSave } from '../src/engine/save'

describe('Robot Factory world', () => {
  it('is offered in the picker', () => {
    expect(THEME_ORDER).toContain('robots')
    expect(THEMES.robots.name).toBeTruthy()
  })

  it('paints every material role every other world paints', () => {
    const want = Object.keys(THEMES.story.roles).sort()
    for (const id of THEME_ORDER) expect(Object.keys(THEMES[id].roles).sort(), id).toEqual(want)
  })

  it('has its own music plan, with a calm groove (no pulse drums)', () => {
    expect(MUSIC_PLANS.robots).toBeTruthy()
    expect(MUSIC_PLANS.robots.drums).not.toBe('pulse')
  })

  it('has no stars or glow-heavy materials (calm, no flashing)', () => {
    expect(THEMES.robots.stars).toBe(false)
    for (const p of Object.values(THEMES.robots.roles)) expect(p.ei ?? 0).toBeLessThanOrEqual(1.5)
  })

  it('keeps the chosen world in the save, and falls back to story for an unknown one', () => {
    expect(defaultSave().theme).toBe('story')
    expect(parseSave(JSON.stringify({ version: 2, theme: 'robots' })).theme).toBe('robots')
    expect(parseSave(JSON.stringify({ version: 2, theme: 'bogus' })).theme).toBe('story')
  })
})
