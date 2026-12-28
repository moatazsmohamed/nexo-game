import { describe, expect, it } from 'vitest'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'
import * as AR from '../src/game/content.ar'
import * as EN from '../src/game/content.en'

const ARABIC = /[\u0600-\u06FF]/

/** The English build must mirror the Arabic one exactly: same ids, same shape, same answers. */
describe('content parity between Arabic and English', () => {
  it('has the same islands, in the same order, with the same ids', () => {
    expect(EN.ISLANDS.map(i => i.id)).toEqual(AR.ISLANDS.map(i => i.id))
    expect(EN.ISLANDS.length).toBe(AR.ISLANDS.length)
    expect(EN.ISLANDS.map(i => i.id).slice(0, 9)).toEqual([
      'mail', 'locks', 'privacy', 'friends', 'lab', 'strangers', 'images', 'screentime', 'permissions',
    ])
  })

  it.each([['ar', AR], ['en', EN]] as const)('provides a playable lesson for each island (%s)', (_, bundle) => {
    for (const island of bundle.ISLANDS) {
      expect(bundle.BADGES.some(b => b.id === `${island.id}-champ`), island.id).toBe(true)
      expect(island.decisions, island.id).toHaveLength(4)
      expect(island.quiz, island.id).toHaveLength(5)
      for (const d of island.decisions) expect(d.tip.trim(), d.id).not.toBe('')
      for (const { options } of [...island.decisions, ...island.quiz, island.bonus]) {
        expect(options, island.id).toHaveLength(3)
        expect(options.filter(o => o.correct), island.id).toHaveLength(1)
        expect(new Set(options.map(o => o.text.trim())).size, island.id).toBe(options.length)
        for (const o of options) expect(o.text.trim() && o.feedback.trim(), island.id).not.toBe('')
      }
    }
  })

  it('keeps the same decision ids, option counts and correct answers', () => {
    AR.ISLANDS.forEach((a, i) => {
      const e = EN.ISLANDS[i]
      expect(e.decisions.map(d => d.id), a.id).toEqual(a.decisions.map(d => d.id))
      a.decisions.forEach((ad, k) => {
        const ed = e.decisions[k]
        expect(ed.options, ad.id).toHaveLength(ad.options.length)
        expect(ed.options.map(o => o.correct), ad.id).toEqual(ad.options.map(o => o.correct))
        for (const field of ['title', 'setup', 'question', 'tip'] as const) expect(ed[field].trim(), `${ad.id}.${field}`).not.toBe('')
      })
      expect(e.quiz, a.id).toHaveLength(a.quiz.length)
      a.quiz.forEach((aq, k) => {
        const eq = e.quiz[k]
        expect(eq.options, `${a.id} quiz ${k}`).toHaveLength(aq.options.length)
        expect(eq.options.map(o => o.correct), `${a.id} quiz ${k}`).toEqual(aq.options.map(o => o.correct))
        for (const o of eq.options) expect(o.feedback.trim()).not.toBe('')
      })
      expect(e.name.trim()).not.toBe('')
      expect(e.summary.trim()).not.toBe('')
      expect(e.blurb.trim()).not.toBe('')
      // Coordinates and colours are not translated.
      expect([e.x, e.z, e.top, e.r]).toEqual([a.x, a.z, a.top, a.r])
      expect([e.color, e.accent, e.ground, e.emoji]).toEqual([a.color, a.accent, a.ground, a.emoji])
    })
  })

  it('gives every island a harder bonus question in both languages', () => {
    AR.ISLANDS.forEach((a, i) => {
      const e = EN.ISLANDS[i]
      expect(a.bonus.options.length, a.id).toBe(3)
      expect(e.bonus.options.map(o => o.correct), a.id).toEqual(a.bonus.options.map(o => o.correct))
      expect(a.bonus.options.filter(o => o.correct)).toHaveLength(1)
      expect(e.bonus.q.trim(), a.id).not.toBe('')
      for (const o of e.bonus.options) expect(o.feedback.trim()).not.toBe('')
    })
  })

  it('keeps the boss fight identical', () => {
    expect(EN.BOSS.letters.map(l => l.fake)).toEqual(AR.BOSS.letters.map(l => l.fake))
    expect(EN.BOSS.quiz).toHaveLength(AR.BOSS.quiz.length)
    expect(EN.BOSS.quiz.map(q => q.options.map(o => o.correct))).toEqual(AR.BOSS.quiz.map(q => q.options.map(o => o.correct)))
  })

  it('keeps badges, tips, nicknames and worlds identical in shape', () => {
    expect(EN.BADGES.map(b => b.id)).toEqual(AR.BADGES.map(b => b.id))
    expect(EN.BADGES.map(b => b.emoji)).toEqual(AR.BADGES.map(b => b.emoji))
    expect(EN.GUIDE_TIPS).toHaveLength(AR.GUIDE_TIPS.length)
    expect(EN.OWL_TIPS).toHaveLength(AR.OWL_TIPS.length)
    expect(EN.NICKS).toHaveLength(AR.NICKS.length)
    expect(Object.keys(EN.THEME_NAMES).sort()).toEqual(Object.keys(AR.THEME_NAMES).sort())
  })

  it('has the same challenge round in both languages', () => {
    expect(EN.CHALLENGE).toHaveLength(AR.CHALLENGE.length)
    expect(EN.CHALLENGE.map(m => m.fake)).toEqual(AR.CHALLENGE.map(m => m.fake))
    expect(AR.CHALLENGE.filter(m => m.fake).length).toBeGreaterThanOrEqual(5)
    expect(AR.CHALLENGE.filter(m => !m.fake).length).toBeGreaterThanOrEqual(5)
  })

  it.each([[AR.CHALLENGE], [EN.CHALLENGE]])('explains all 12 fictional messages with distinct scenario guidance', cards => {
    expect(cards).toHaveLength(12)
    expect(new Set(cards.map(card => card.lesson)).size).toBe(12)
    for (const card of cards) {
      expect(card.lesson.trim().length).toBeGreaterThan(30)
      expect(card.lesson).not.toMatch(/https?:\/\//)
    }
  })

  it('has translated no-timer practice labels', () => {
    const keys = Object.keys(ar).filter(key => key.startsWith('challenge.practice.'))
    expect(keys).toHaveLength(29)
    for (const key of keys) expect(en[key as keyof typeof en]).toBeTruthy()
  })

  it('writes the English content in English', () => {
    const strings = JSON.stringify(EN)
    expect(ARABIC.test(strings), strings.match(ARABIC)?.[0]).toBe(false)
  })
})

describe('interface strings', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort())
  })

  it('has no empty values and no Arabic left in the English file', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length, key).toBeGreaterThan(0)
      expect(ARABIC.test(value), key).toBe(false)
    }
  })

  it('keeps every placeholder used by a key', () => {
    const vars = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()
    for (const key of Object.keys(ar) as (keyof typeof ar)[]) expect(vars(en[key]), key).toEqual(vars(ar[key]))
  })
})
