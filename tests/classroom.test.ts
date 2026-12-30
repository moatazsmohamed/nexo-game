import { describe, expect, it } from 'vitest'
import { CLASSROOM_MINUTES, CLASSROOM_STEPS, CLASSROOM_PROMPTS } from '../src/game/classroom'
import * as AR from '../src/game/content.ar'
import * as EN from '../src/game/content.en'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'

describe('classroom content', () => {
  it('has a complete bilingual 30-minute outline with positive durations', () => {
    expect(CLASSROOM_MINUTES).toBe(30)
    expect(CLASSROOM_STEPS).toHaveLength(4)
    for (const step of CLASSROOM_STEPS) {
      expect(step.minutes).toBeGreaterThan(0)
      for (const locale of ['en', 'ar'] as const) {
        expect(step.title[locale].trim().length).toBeGreaterThan(0)
        expect(step.activity[locale].trim().length).toBeGreaterThan(0)
      }
    }
  })
  it('uses unique real curriculum topic IDs and complete short fictional discussion cards', () => {
    const ids = CLASSROOM_PROMPTS.map(p => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBe(6)
    for (const card of CLASSROOM_PROMPTS) {
      expect(AR.ISLANDS.some(i => i.id === card.id)).toBe(true)
      expect(EN.ISLANDS.some(i => i.id === card.id)).toBe(true)
      for (const locale of ['en', 'ar'] as const) {
        for (const field of ['topic', 'prompt', 'question', 'takeaway'] as const) {
          const value = card[field][locale]
          expect(value.length).toBeGreaterThan(0)
          expect(value.length).toBeLessThan(220)
          expect(value).not.toMatch(/https?:\/\/|\S+@\S+/)
        }
      }
    }
  })
  it('has matching translated UI keys; no score, contact field or time limit in card data', () => {
    const classroomKeys = (d: Record<string,string>) => Object.keys(d).filter(k => k.startsWith('classroom.')).sort()
    expect(classroomKeys(ar)).toEqual(classroomKeys(en))
    for (const key of classroomKeys(ar)) {
      expect((ar as Record<string,string>)[key].trim()).not.toBe('')
      expect((en as Record<string,string>)[key].trim()).not.toBe('')
    }
    for (const card of CLASSROOM_PROMPTS) expect(Object.keys(card).sort()).toEqual(['id','prompt','question','takeaway','topic'])
  })
})
