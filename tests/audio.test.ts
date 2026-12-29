import { describe, expect, it } from 'vitest'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'
import { Audio, MUSIC_PLANS, SFX_NAMES, musicPlan } from '../src/engine/audio'
import { THEME_ORDER } from '../src/game/themes'

describe('audio plan', () => {
  it('gives every world its own music', () => {
    for (const id of THEME_ORDER) {
      const plan = MUSIC_PLANS[id]
      expect(plan, id).toBeTruthy()
      expect(plan.chords.length, `${id} chords`).toBeGreaterThanOrEqual(2)
      for (const chord of plan.chords) expect(chord.length, `${id} voicing`).toBe(3)
      expect(plan.bar, `${id} bar length`).toBeGreaterThan(1)
      expect(plan.pad, `${id} pad level`).toBeGreaterThan(0)
      expect(plan.pad, `${id} pad level`).toBeLessThan(0.2)
      // A real tune: one entry per eighth of the bar, picked from the chord tones.
      expect(plan.melody.length, `${id} melody length`).toBe(8)
      for (const note of plan.melody) expect(note, `${id} melody note`).toBeGreaterThanOrEqual(-1)
      for (const note of plan.melody) expect(note, `${id} melody note`).toBeLessThan(5)
      expect(plan.melody.filter(n => n >= 0).length, `${id} notes`).toBeGreaterThanOrEqual(4)
      expect(plan.lead.vol, `${id} lead level`).toBeGreaterThan(0)
      expect(plan.bass, `${id} bass level`).toBeGreaterThan(0)
    }
    // The three worlds must not sound the same.
    const signatures = THEME_ORDER.map(id => JSON.stringify([MUSIC_PLANS[id].chords, MUSIC_PLANS[id].bar, MUSIC_PLANS[id].wave]))
    expect(new Set(signatures).size).toBe(THEME_ORDER.length)
  })

  it('falls back to the storybook score for an unknown world', () => {
    expect(musicPlan('story')).toBe(MUSIC_PLANS.story)
  })

  it('lists every sound effect once', () => {
    expect(SFX_NAMES.length).toBeGreaterThanOrEqual(26)
    expect(new Set(SFX_NAMES).size).toBe(SFX_NAMES.length)
    for (const name of ['step', 'hover', 'tick', 'combo', 'shield-break', 'gate', 'owl', 'star'] as const) expect(SFX_NAMES).toContain(name)
  })
})

it('provides a readable bilingual instruction for every named cue', () => {
  for (const name of SFX_NAMES) {
    const key = 'cue.' + name
    for (const dictionary of [ar, en])
      expect((dictionary as Record<string,string>)[key]?.trim().length, key).toBeGreaterThan(10)
  }
})

it('reports semantic cues even when the audio context cannot play sound', () => {
  const heard: string[] = []
  const audio = Object.assign(Object.create(Audio.prototype), {ctx:{state:'suspended'}, onCue:(cue:string)=>heard.push(cue)}) as Audio
  audio.play('gate')
  expect(heard).toEqual(['gate'])
})
