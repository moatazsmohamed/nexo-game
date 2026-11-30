import { describe, expect, it } from 'vitest'
import { DESK_CASES, assessDeskCase, type DeskCase, type Verdict } from '../src/game/verificationDesk'

const verdicts: readonly Verdict[] = ['confirmed', 'unverified']
const locales = ['ar', 'en'] as const

function structure(c: DeskCase) {
  return { id: c.id, verdict: c.verdict, sources: c.sources.map(source => source.id) }
}

describe('Verification Desk', () => {
  it('has the same two cases, opposite answers and three distinct source IDs in both languages', () => {
    expect(DESK_CASES.ar.map(structure)).toEqual(DESK_CASES.en.map(structure))
    for (const locale of locales) {
      expect(DESK_CASES[locale].map(structure)).toEqual([
        { id: 'library', verdict: 'confirmed', sources: ['a', 'b', 'c'] },
        { id: 'parade', verdict: 'unverified', sources: ['a', 'b', 'c'] },
      ])
      for (const c of DESK_CASES[locale]) {
        for (const text of [c.title, c.claim, c.why, c.retry]) expect(text.trim()).not.toBe('')
        expect(new Set(c.sources.map(source => source.source)).size).toBe(3)
        for (const source of c.sources) {
          expect(source.source.trim()).not.toBe('')
          expect(source.detail.length).toBeGreaterThan(40)
          expect(source.detail).not.toBe(source.source)
          expect(source.detail).not.toMatch(/https?:\/\/|www\.|@[\w.-]+/i)
        }
      }
    }
  })

  it('gives readable current notice, independent observation and conflicting older flyer evidence', () => {
    const [en] = DESK_CASES.en
    const [ar] = DESK_CASES.ar
    expect(en.sources[0].detail).toContain('TODAY’S UPDATE')
    expect(en.sources[0].detail).toContain('reading room, not the courtyard')
    expect(en.sources[1].detail).toContain('what I saw and heard myself')
    expect(en.sources[1].detail).toContain('not a forwarded notice')
    expect(en.sources[2].detail).toContain('meet in the courtyard')
    expect(en.sources[2].detail).toContain('Printed yesterday')
    expect(ar.sources[0].detail).toContain('تحديث النهارده')
    expect(ar.sources[0].detail).toContain('قاعة القراءة، مش في الساحة')
    expect(ar.sources[1].detail).toContain('شفته وسمعته بنفسي')
    expect(ar.sources[1].detail).toContain('مش إعلان اتبعت لي')
    expect(ar.sources[2].detail).toContain('نتقابل في الساحة')
    expect(ar.sources[2].detail).toContain('اتطبعت امبارح')
    for (const text of [en.why, en.retry]) {
      expect(text).toMatch(/today/i)
      expect(text).toMatch(/observation|own visit/)
      expect(text).toMatch(/yesterday/i)
    }
    for (const text of [ar.why, ar.retry]) {
      expect(text).toContain('النهارده')
      expect(text).toMatch(/مشاهدة منفصلة|بنفسه/)
      expect(text).toContain('امبارح')
    }
  })

  it('traces two different message formats to one origin without treating lack of confirmation as falsehood', () => {
    const en = DESK_CASES.en[1]
    const ar = DESK_CASES.ar[1]
    expect(en.sources[0].source).toContain('chat')
    expect(en.sources[1].source).toContain('Voice note')
    expect(en.sources[0].detail).toContain('one unnamed message')
    expect(en.sources[1].detail).toContain('same unnamed message copied in that chat')
    expect(en.sources[2].detail).toContain('No revised plan has been confirmed')
    expect(en.sources[2].detail).toContain('still checking')
    expect(ar.sources[0].source).toContain('شات')
    expect(ar.sources[1].source).toContain('صوتية')
    expect(ar.sources[0].detail).toContain('رسالة واحدة من غير اسم')
    expect(ar.sources[1].detail).toContain('نفس الرسالة اللي من غير اسم')
    expect(ar.sources[2].detail).toContain('لسه مفيش خطة معدّلة اتأكدت')
    expect(ar.sources[2].detail).toContain('لسه بنتحقق')
    for (const text of [en.why, en.retry]) {
      expect(text).toContain('unnamed')
      expect(text).toContain('unverified')
      expect(text).toMatch(/not proven false|does not prove it false/)
    }
    for (const text of [ar.why, ar.retry]) {
      expect(text).toContain('من غير اسم')
      expect(text).toContain('مش مؤكّد')
      expect(text).toMatch(/مش دليل إنه غلط|مش معنى كده إنه ثبت إنه غلط/)
    }
  })

  for (const locale of locales) {
    for (const c of DESK_CASES[locale]) {
      it(`${locale}/${c.id}: requires every distinct valid clue before either verdict`, () => {
        const ids = c.sources.map(source => source.id)
        for (let bits = 0; bits < 8; bits++) {
          const opened = ids.filter((_, index) => (bits & (1 << index)) !== 0)
          for (const verdict of verdicts) {
            const expected = opened.length < 3 ? 'unread' : verdict === c.verdict ? 'solved' : 'retry'
            expect(assessDeskCase(c, opened, verdict)).toBe(expected)
            expect(assessDeskCase(c, [...opened, ...opened, 'unknown', 'A', ''], verdict)).toBe(expected)
          }
        }
      })

      it(`${locale}/${c.id}: accepts any opening order, rejects the opposite answer and preserves input`, () => {
        for (const order of ['abc', 'acb', 'bac', 'bca', 'cab', 'cba']) {
          const opened = Object.freeze(order.split(''))
          expect(assessDeskCase(c, opened, c.verdict)).toBe('solved')
          const opposite: Verdict = c.verdict === 'confirmed' ? 'unverified' : 'confirmed'
          expect(assessDeskCase(c, opened, opposite)).toBe('retry')
          expect(opened.join('')).toBe(order)
        }
        expect(assessDeskCase(c, ['a', 'a', 'b'], c.verdict)).toBe('unread')
        expect(assessDeskCase(c, ['a', 'b', 'unknown'], c.verdict)).toBe('unread')
        expect(assessDeskCase(c, ['unknown', 'unknown', 'unknown'], c.verdict)).toBe('unread')
      })
    }
  }

  it('does not allow malformed cases to reduce the three-distinct-clue requirement', () => {
    const c = DESK_CASES.en[0]
    const repeated = { ...c, sources: [c.sources[0], c.sources[0], c.sources[1]] }
    expect(assessDeskCase(repeated, ['a', 'b', 'c'], c.verdict)).toBe('unread')
    expect(assessDeskCase({ ...c, sources: [] }, ['a', 'b', 'c'], c.verdict)).toBe('unread')
    const extra = { ...c, sources: [...c.sources, { id: 'd', source: 'extra', detail: 'extra' }] }
    expect(assessDeskCase(extra, ['a', 'b', 'c', 'd'], c.verdict)).toBe('unread')
  })
})
