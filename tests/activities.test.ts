import { describe, expect, it } from 'vitest'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'
import { ACTIVITIES, isEnding, LANTERN, lanternKeys, otherEnding } from '../src/game/activities'
import { defaultSave, parseSave } from '../src/engine/save'

describe('hub activities', () => {
  it('has every Story Lantern text in both languages', () => {
    for (const key of lanternKeys()) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy()
      expect((ar as Record<string, string>)[key], `ar ${key}`).toBeTruthy()
    }
    for (const a of ACTIVITIES) {
      expect((en as Record<string, string>)[`station.${a.id}`]).toBeTruthy()
      expect((ar as Record<string, string>)[`owl.near.${a.id}`]).toBeTruthy()
    }
  })

  it('only leads to nodes that exist, and every path ends', () => {
    for (const node of Object.values(LANTERN)) for (const c of node.choices) expect(LANTERN[c.to], c.to).toBeTruthy()
    const seen = new Set<string>()
    const walk = (n: string, depth: number) => {
      expect(depth).toBeLessThan(10)
      seen.add(n)
      for (const c of LANTERN[n].choices) walk(c.to, depth + 1)
    }
    walk('start', 0)
    expect([...seen].filter(isEnding).length).toBeGreaterThanOrEqual(2)
  })

  it('offers the other ending only from an ending', () => {
    expect(otherEnding('start')).toBeNull()
    const ends = Object.keys(LANTERN).filter(isEnding)
    expect(otherEnding(ends[0])).toBe(ends[1])
  })

  it('keeps finished activities in the save, separately from progress', () => {
    expect(defaultSave().activities).toEqual([])
    expect(parseSave(JSON.stringify({ version: 2, activities: ['lantern', 7] })).activities).toEqual(['lantern'])
    expect(parseSave(JSON.stringify({ version: 2 })).activities).toEqual([])
  })
})

describe('Paper Post', () => {
  it('has every text in both languages', async () => {
    const { postKeys } = await import('../src/game/activities')
    for (const key of postKeys()) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy()
      expect((ar as Record<string, string>)[key], `ar ${key}`).toBeTruthy()
    }
  })

  it('accepts the right stamp and explains a wrong one', async () => {
    const { POST_CARDS, AUDIENCES, postAnswer, postView } = await import('../src/game/activities')
    POST_CARDS.forEach((c, n) => {
      for (const a of AUDIENCES) {
        const next = postAnswer(n, a)
        const v = postView(next)
        expect(v?.kind).toBe(a === c.correct ? 'good' : 'wrong')
      }
    })
    expect(postView('ok2')).toMatchObject({ kind: 'good', last: true })
    expect(postView('w0:me')).toBeNull()
    expect(postView('nope')).toBeNull()
  })

  it('uses each audience as the right answer at least once', async () => {
    const { POST_CARDS } = await import('../src/game/activities')
    expect(new Set(POST_CARDS.map(c => c.correct)).size).toBe(3)
  })
})
