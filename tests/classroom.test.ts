import { describe, expect, it } from 'vitest'
import { CLASSROOM_MINUTES, CLASSROOM_STEPS, CLASSROOM_PROMPTS, classroomReferenceCards } from '../src/game/classroom'
import * as AR from '../src/game/content.ar'
import * as EN from '../src/game/content.en'
import { islandReference } from '../src/game/island-reference'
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
  it('projects all nine real island lessons into static, localized reference cards', () => {
    for (const locale of ['ar', 'en'] as const) {
      const islands = locale === 'ar' ? AR.ISLANDS : EN.ISLANDS
      const cards = classroomReferenceCards(locale)
      expect(cards.map(card => card.id)).toEqual(islands.map(island => island.id))
      expect(cards).toHaveLength(9)
      for (const [index, card] of cards.entries()) {
        const island = islands[index]
        const source = islandReference(island, locale)
        expect(Object.keys(card).sort()).toEqual(['glossary', 'id', 'name', 'tips', 'topic'])
        expect(card.name).toBe(island.name)
        expect(card.topic).toBe(island.topic)
        expect(card.glossary).toEqual(source.glossary)
        expect(card.glossary).toHaveLength(2)
        expect(card.tips).toEqual([island.decisions[0].tip, island.decisions.at(-1)!.tip])
        expect(card.tips.every(tip => tip.trim().length > 0)).toBe(true)
      }
    }
  })
  it('keeps the school steps tied to permission, cache verification and safe fallback', () => {
    expect(en['classroom.schoolPermission']).toContain('Do not change managed settings')
    expect(en['classroom.schoolCheck']).toContain('temporarily disconnect')
    expect(en['classroom.schoolStatusNote']).toContain('not school approval')
    expect(en['classroom.schoolFallback']).toContain('printed lesson cards')
    expect(ar['classroom.schoolPermission']).toContain('استأذن المدرسة')
    expect(ar['classroom.schoolCheck']).toContain('افصل جهاز التجربة')
    expect(ar['classroom.schoolFallback']).toContain('كروت الدروس المطبوعة')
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
