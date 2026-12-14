import { describe, expect, it } from 'vitest'
import { HERO_IDS, isHero } from '../src/engine/heroes'
import { defaultSave, parseSave, progressScore, SaveStore } from '../src/engine/save'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'

// Built through parseSave so the fixture is exactly what the store reloads on this build.
const campaign = parseSave(JSON.stringify({
  ...defaultSave(), started: true, playerName: 'نور', xp: 230,
  islands: { mail: { shields: [0, 1], letters: [1], decisions: ['mail-1'], quizBest: 4, done: true } },
  activities: ['desk', 'storyLantern', 'paperPost'],
}))

describe('playable hero identities', () => {
  it('keeps the original two identities alongside three distinct new heroes', () => {
    expect(HERO_IDS).toEqual(['boy', 'girl', 'farida', 'younes', 'salma'])
    for (const id of HERO_IDS) {
      expect(isHero(id)).toBe(true)
      for (const locale of [ar, en]) {
        expect(locale[`hero.${id}`].trim().length).toBeGreaterThan(0)
        expect(locale[`hero.bio.${id}`].trim().length).toBeGreaterThan(15)
      }
    }
  })

  it.each(HERO_IDS)('reloads %s from a v2 save without moving campaign progress', hero => {
    let stored = JSON.stringify({ ...campaign, hero: 'girl' })
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value } }
    const save = new SaveStore(storage)
    save.update({ hero })
    const resumed = new SaveStore(storage).data
    expect(resumed).toEqual({ ...campaign, hero })
    expect(progressScore(resumed)).toBe(progressScore(campaign))
  })

  it('recovers only the invalid identity, not the rest of the save', () => {
    for (const value of [undefined, null, true, [], {}, 'FARIDA', 'constructor', 'toString']) {
      expect(isHero(value)).toBe(false)
      expect(parseSave(JSON.stringify({ ...campaign, hero: value }))).toEqual({ ...campaign, hero: 'boy' })
    }
  })
})
