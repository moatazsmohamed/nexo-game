import { describe, expect, it } from 'vitest'
import { defaultSave, parseSave, progressScore, reconcileProgress, SaveStore } from '../src/engine/save'

const load = (signalLights: unknown, deskCases: unknown) =>
  parseSave(JSON.stringify({ version: 2, signalLights, deskCases }))

describe('verification desk progress', () => {
  it('keeps all old station saves, but never grants cases to a locked desk', () => {
    expect(load(3, undefined)).toMatchObject({ signalLights: 3, deskCases: 0 })
    for (const lamps of [0, 1, 2, '3', 4, null]) expect(load(lamps, 2).deskCases).toBe(0)
    for (const count of ['2', -1, 1.5, 3, true, null]) expect(load(3, count).deskCases).toBe(0)
    for (const count of [0, 1, 2]) expect(load(3, count).deskCases).toBe(count)
  })

  it('reloads a solved case independently of points, islands and answer totals', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) } }
    const store = new SaveStore(storage)
    store.update({ signalLights: 3, xp: 80, correct: 3, answered: 5 })
    const before = store.data
    for (const count of [1, 2]) {
      store.update({ deskCases: count })
      const resumed = new SaveStore(storage).data
      expect(resumed).toEqual({ ...before, deskCases: count })
      expect(progressScore(resumed)).toBe(progressScore(before))
    }
    store.resetProgress()
    expect(new SaveStore(storage).data).toMatchObject({ deskCases: 0, signalLights: 0 })
  })

  it('keeps the most advanced case across devices while preserving the better campaign', () => {
    const campaign = { ...defaultSave(), xp: 210, answered: 17, signalLights: 2 }
    const desk = { ...defaultSave(), signalLights: 3, deskCases: 2 }
    const expected = { ...campaign, signalLights: 3, deskCases: 2 }
    expect(reconcileProgress(campaign, desk)).toEqual(expected)
    expect(reconcileProgress(desk, campaign)).toEqual(expected)
    expect(reconcileProgress(expected, desk)).toBe(expected)
  })
})
