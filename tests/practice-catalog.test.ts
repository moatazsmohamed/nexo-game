import { describe, expect, it } from 'vitest'
import * as AR from '../src/game/content.ar'
import * as EN from '../src/game/content.en'
import { lintPracticeContent } from '../src/game/practice-content-lint'
import { practiceCatalog, PRACTICE_TOPICS, isPracticeTopic, practiceTopicIndices, practiceRoundSize, EXTRA_PRACTICE_AR, EXTRA_PRACTICE_EN } from '../src/game/practice-catalog'

describe('practice-only safety topic catalog', () => {
  const ar = practiceCatalog(AR.CHALLENGE, 'ar')
  const en = practiceCatalog(EN.CHALLENGE, 'en')
  it('keeps the original timed cards as-is and adds eighteen fictional practice cards', () => {
    expect(AR.CHALLENGE).toHaveLength(12)
    expect(EN.CHALLENGE).toHaveLength(12)
    expect(ar).toHaveLength(30)
    expect(en).toHaveLength(30)
    for (const [catalog, timed] of [[ar, AR.CHALLENGE], [en, EN.CHALLENGE]] as const)
      expect(catalog.slice(0, 12).map(({ text, fake, lesson }) => ({ text, fake, lesson }))).toEqual(timed)
    expect(new Set(ar.map(card => card.id)).size).toBe(30)
  })
  it('matches IDs, categories and classification in both languages', () => {
    expect(ar.map(({ id, category, fake, islandId }) => ({ id, category, fake, islandId }))).toEqual(en.map(({ id, category, fake, islandId }) => ({ id, category, fake, islandId })))
    expect(EXTRA_PRACTICE_AR.map(card => card.id)).toEqual(EXTRA_PRACTICE_EN.map(card => card.id))
    expect(EXTRA_PRACTICE_EN.filter(card => card.id.startsWith('qr-'))).toHaveLength(3)
    expect(EXTRA_PRACTICE_EN.filter(card => card.id.startsWith('support-'))).toHaveLength(3)
    for (const prefix of ['permission-', 'privacy-', 'ai-', 'purchase-', 'kindness-', 'recovery-']) {
      const pair = EXTRA_PRACTICE_EN.filter(card => card.id.startsWith(prefix))
      expect(pair).toHaveLength(2)
      expect(pair.map(card => card.fake)).toEqual([true, false])
    }
    expect(EXTRA_PRACTICE_EN.filter(card => card.category === 'kindness')).toHaveLength(2)
    const mapped = EXTRA_PRACTICE_EN.filter(card => card.islandId)
    expect(mapped).toHaveLength(12)
    expect(mapped.filter(card => card.id.startsWith('permission-')).every(card => card.islandId === 'permissions')).toBe(true)
    expect(mapped.every(card => EN.ISLANDS.some(island => island.id === card.islandId))).toBe(true)
    for (const card of [...EXTRA_PRACTICE_AR, ...EXTRA_PRACTICE_EN]) {
      expect(card.text.trim()).not.toBe('')
      expect(card.lesson.trim().length).toBeGreaterThan(30)
      expect(card.text + card.lesson).not.toMatch(/https?:\/\//)
    }
  })
  it('partitions the catalog across five genuine topic filters', () => {
    const all = practiceTopicIndices(ar, 'all')
    const filtered = PRACTICE_TOPICS.filter(topic => topic !== 'all').flatMap(topic => {
      const selected = practiceTopicIndices(ar, topic)
      expect(selected.length).toBeGreaterThan(0)
      expect(selected.every(index => ar[index].category === topic)).toBe(true)
      return selected
    })
    expect([...filtered].sort((a,b) => a-b)).toEqual(all)
    expect(isPracticeTopic('source')).toBe(true)
    expect(isPracticeTopic('kindness')).toBe(true)
    expect(isPracticeTopic('unknown')).toBe(false)
  })
  it('short rounds never exceed five and remain bounded by actual topic size', () => {
    expect(practiceRoundSize(30, true)).toBe(5)
    expect(practiceRoundSize(2, true)).toBe(2)
    expect(practiceRoundSize(30, false)).toBe(30)
    expect(practiceRoundSize(0, true)).toBe(0)
  })
})

it('lints all bilingual practice lessons, actions and metadata and rejects broken fixtures',()=> {
  const ar=practiceCatalog(AR.CHALLENGE,'ar'), en=practiceCatalog(EN.CHALLENGE,'en')
  expect(lintPracticeContent(ar,en)).toEqual([])
  expect(lintPracticeContent(ar,[{...en[0],id:'changed',lesson:'https://example.com'},...en.slice(1)])).toEqual(expect.arrayContaining(['locale metadata mismatch','en: invalid lesson changed','en: invalid action changed']))
  expect(lintPracticeContent(ar,[{...en[0],lesson:'TODO'},...en.slice(1)])).toContain('en: invalid lesson '+en[0].id)
  expect(lintPracticeContent(ar,en,{})).toHaveLength(60)
})
