import { describe, expect, it } from 'vitest'
import { defaultSave, parseSave, progressScore, reconcileProgress, SaveStore } from '../src/engine/save'
import { SIGNAL_ROUNDS } from '../src/game/signalRounds'

describe('signal transmissions', () => {
  it('gives both locales the same three signals and safe answers, with feedback for every action', () => {
    const { ar, en } = SIGNAL_ROUNDS
    expect(ar.map(r => r.id)).toEqual(['broadcast', 'invite', 'poster'])
    expect(en.map(r => r.id)).toEqual(ar.map(r => r.id))
    for (const [i, a] of ar.entries()) {
      expect(a.options.map(o => o.correct)).toEqual(en[i].options.map(o => o.correct))
      for (const round of [a, en[i]]) {
        expect(round.options.filter(o => o.correct)).toHaveLength(1)
        expect(new Set(round.options.map(o => o.text)).size).toEqual(3)
        expect(round.options.every(o => o.text.trim() && o.feedback.trim())).toBe(true)
        expect(round.title.trim() && round.setup.trim()).toBeTruthy()
      }
    }
  })

  it('loads older saves with unlit lamps and rejects malformed counts', () => {
    for (const value of [undefined, null, true, '2', 1.5, -1, 4]) {
      expect(parseSave(JSON.stringify({ version: 2, signalLights: value })).signalLights).toBe(0)
    }
  })

  it('stores exactly the earned lamps without changing campaign rewards and clears them on reset', () => {
    const values = new Map<string, string>()
    const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v) } }
    const store = new SaveStore(storage)
    for (const count of [1, 2, 3]) {
      store.update({ signalLights: count })
      const reloaded = new SaveStore(storage).data
      expect(reloaded).toEqual({ ...defaultSave(), signalLights: count })
      expect(progressScore(reloaded)).toBe(progressScore(defaultSave()))
    }
    store.resetProgress()
    expect(new SaveStore(storage).data.signalLights).toBe(0)
  })

  it('merges lights in either direction without replacing a better island campaign', () => {
    const further = { ...defaultSave(), xp: 100, signalLights: 1 }
    const moreLights = { ...defaultSave(), signalLights: 3 }
    for (const pair of [[further, moreLights], [moreLights, further]]) {
      expect(reconcileProgress(pair[0], pair[1])).toEqual({ ...further, signalLights: 3 })
    }
    expect(reconcileProgress(defaultSave(), moreLights).signalLights).toBe(3)
    expect(reconcileProgress(moreLights, defaultSave())).toBe(moreLights)
  })
})
