import { describe, expect, it } from 'vitest'
import { practiceSelection, recordPracticeMiss } from '../src/game/practice-review'

describe('session-local safety lab review', () => {
  it('keeps a complete first practice round and valid unique targeted retries', () => {
    expect(practiceSelection(12)).toEqual(Array.from({length: 12}, (_, i) => i))
    expect(practiceSelection(12, [4, 4, 2, -1, 12, 2.3, NaN])).toEqual([4, 2])
    expect(practiceSelection(12, [])).toHaveLength(12)
    expect(practiceSelection(Infinity)).toEqual([])
  })
  it('records only incorrect first answers without mutating or duplicating data', () => {
    const initial: Parameters<typeof recordPracticeMiss>[0] = []
    const correct = recordPracticeMiss(initial, 3, true, true)
    const missed = recordPracticeMiss(correct, 3, false, true)
    const duplicate = recordPracticeMiss(missed, 3, false, true)
    expect(initial).toEqual([])
    expect(correct).toEqual([])
    expect(missed).toEqual([{index:3,selectedFake:false}])
    expect(duplicate).toEqual(missed)
    expect(recordPracticeMiss(missed, 7, true, false)).toHaveLength(2)
  })
})
