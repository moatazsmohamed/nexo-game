import { describe, expect, it } from 'vitest'
import { defaultSave, emptyIsland, parseSave, progressScore, reconcileProgress, SaveStore } from '../src/engine/save'

const flags = { storyLanternDone: false, paperPostDone: false }

describe('Story and Paper keepsakes', () => {
  it('loads earlier saves with neither keepsake, and accepts only true booleans', () => {
    const old = { version: 2, xp: 45, signalLights: 3, deskCases: 1 }
    expect(parseSave(JSON.stringify(old))).toMatchObject({ ...old, ...flags })
    for (const invalid of [null, 'true', 1, {}, [], false]) {
      expect(parseSave(JSON.stringify({ ...old, storyLanternDone: invalid, paperPostDone: true })))
        .toMatchObject({ ...old, storyLanternDone: false, paperPostDone: true })
      expect(parseSave(JSON.stringify({ ...old, storyLanternDone: true, paperPostDone: invalid })))
        .toMatchObject({ ...old, storyLanternDone: true, paperPostDone: false })
    }
  })

  it.each(['storyLanternDone', 'paperPostDone'] as const)('reloads %s without changing campaign or Neon progress', flag => {
    const records = new Map<string, string>()
    const storage = { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, value: string) => { records.set(key, value) } }
    const save = new SaveStore(storage)
    save.update({ theme: 'paper', xp: 90, islands: { mail: { ...emptyIsland(), done: true } }, signalLights: 3, deskCases: 2, answered: 12, correct: 9 })
    const before = save.data
    save.update({ [flag]: true })
    const restored = new SaveStore(storage)
    expect(restored.data).toEqual({ ...before, [flag]: true })
    expect(progressScore(restored.data)).toBe(progressScore(before))
    restored.resetProgress()
    expect(new SaveStore(storage).data).toMatchObject({ ...flags, theme: 'paper', xp: 0, islands: {} })
  })

  it('unites keepsakes earned on different devices without changing the winning campaign', () => {
    const campaign = { ...defaultSave(), xp: 180, correct: 4, storyLanternDone: true, signalLights: 1 }
    const other = { ...defaultSave(), xp: 20, paperPostDone: true, signalLights: 3, deskCases: 1 }
    const result = { ...campaign, paperPostDone: true, signalLights: 3, deskCases: 1 }
    expect(reconcileProgress(campaign, other)).toEqual(result)
    expect(reconcileProgress(other, campaign)).toEqual(result)
    expect(reconcileProgress(result, other)).toBe(result)
    expect(reconcileProgress(other, result)).toBe(result)
  })
})
