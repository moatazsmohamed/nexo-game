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

describe('card activities', () => {
  it('have every text in both languages', async () => {
    const { CARD_ACTIVITIES, cardKeys } = await import('../src/game/activities')
    for (const id of Object.keys(CARD_ACTIVITIES) as (keyof typeof CARD_ACTIVITIES)[]) {
      for (const key of cardKeys(id)) {
        expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy()
        expect((ar as Record<string, string>)[key], `ar ${key}`).toBeTruthy()
      }
      expect((en as Record<string, string>)[`station.${id}`]).toBeTruthy()
      expect((ar as Record<string, string>)[`owl.near.${id}`]).toBeTruthy()
    }
  })

  it('accept the right choice and explain a wrong one', async () => {
    const { CARD_ACTIVITIES, cardAnswer, cardView } = await import('../src/game/activities')
    for (const id of Object.keys(CARD_ACTIVITIES) as (keyof typeof CARD_ACTIVITIES)[]) {
      const spec = CARD_ACTIVITIES[id]
      spec.cards.forEach((right, n) => {
        for (const o of spec.options) expect(cardView(id, cardAnswer(id, n, o))?.kind).toBe(o === right ? 'good' : 'wrong')
      })
      expect(cardView(id, `ok${spec.cards.length - 1}`)).toMatchObject({ kind: 'good', last: true })
      expect(cardView(id, 'w0:' + spec.cards[0])).toBeNull()
      expect(cardView(id, 'nope')).toBeNull()
    }
  })

  it('use every option as the right answer once, so guessing the same one does not win', async () => {
    const { CARD_ACTIVITIES } = await import('../src/game/activities')
    for (const spec of Object.values(CARD_ACTIVITIES)) expect(new Set(spec.cards).size).toBe(spec.options.length)
  })
})
