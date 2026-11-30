import { describe, expect, it } from 'vitest'
import { defaultSave, emptyIsland, parseSave, progressScore, SAVE_KEY, SaveStore } from '../src/engine/save'
import { ISLANDS } from '../src/game/content'
import { bossUnlocked, islandUnlocked } from '../src/game/rules'
import { MAX_SAVE_BYTES, putProgress, getProgress } from '../server/handlers'
import type { Account, Store } from '../server/types'

const originalIds = ['mail', 'locks', 'privacy', 'friends', 'lab', 'strangers', 'images', 'screentime']
const oldIslands = () => Object.fromEntries(originalIds.map(id => [id, {
  ...emptyIsland(), done: true, decisions: [`${id}-1`, `${id}-2`, `${id}-3`], quizBest: 5, letters: [0, 1, 2], shields: [0, 1],
}]))

describe('Permission Port save compatibility', () => {
  it('retains every original island and earned boss access without inventing ninth-island completion', () => {
    const raw = { version: 2, islands: oldIslands(), xp: 4321, badges: ['boss', 'mail-champ'], bossDone: true, bonus: ['mail'], leaderboard: [{ name: 'Hero', score: 5000, seconds: 60, at: 1 }] }
    const parsed = parseSave(JSON.stringify(raw))
    expect(parsed.islands).toEqual(raw.islands)
    expect(parsed.xp).toBe(raw.xp)
    expect(parsed.badges).toEqual(raw.badges)
    expect(parsed.bonus).toEqual(raw.bonus)
    expect(parsed.leaderboard).toEqual(raw.leaderboard)
    expect(parsed.bossDone).toBe(true)
    expect(parsed.legacyBossUnlocked).toBe(true)
    expect(bossUnlocked(parsed)).toBe(true)
    expect(ISLANDS.slice(0, 8).map(i => i.id)).toEqual(originalIds)
    for (let i = 0; i < 9; i++) expect(islandUnlocked(i, parsed)).toBe(true)
    expect(parsed.islands.permissions).toBeUndefined()
  })

  it('grandfathers old completed-eight saves even if Haku was not yet defeated', () => {
    const parsed = parseSave(JSON.stringify({ version: 2, islands: oldIslands() }))
    expect(parsed.bossDone).toBe(false)
    expect(bossUnlocked(parsed)).toBe(true)
    expect(parseSave(JSON.stringify(parsed)).legacyBossUnlocked).toBe(true)
  })

  it('does not grandfather new campaigns, partial old campaigns or malformed legacy flags', () => {
    const current = parseSave(JSON.stringify({ ...defaultSave(), islands: oldIslands() }))
    expect(current.legacyBossUnlocked).toBe(false)
    expect(bossUnlocked(current)).toBe(false)
    const partial = oldIslands()
    partial.screentime.done = false
    expect(parseSave(JSON.stringify({ version: 2, islands: partial })).legacyBossUnlocked).toBe(false)
    expect(parseSave(JSON.stringify({ version: 2, islands: oldIslands(), legacyBossUnlocked: 'yes' })).legacyBossUnlocked).toBe(false)
    expect(parseSave(JSON.stringify({ version: 2, islands: { ...oldIslands(), permissions: emptyIsland() } })).legacyBossUnlocked).toBe(false)
  })

  it('round-trips permission decisions and collectibles and resets legacy access with progress', () => {
    const memory = new Map<string, string>()
    const storage = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value) } }
    memory.set(SAVE_KEY, JSON.stringify({ version: 2, islands: oldIslands() }))
    const store = new SaveStore(storage)
    const before = progressScore(store.data)
    const permissions = { ...emptyIsland(), decisions: ['permissions-1', 'permissions-2', 'permissions-3', 'permissions-4'], quizBest: 5, done: true, letters: [0, 1, 2], shields: [0, 1, 2, 3, 4, 5, 6, 7] }
    store.update({ islands: { ...store.data.islands, permissions } })
    const loaded = new SaveStore(storage)
    expect(loaded.island('permissions')).toEqual(permissions)
    expect(loaded.data.legacyBossUnlocked).toBe(true)
    expect(progressScore(loaded.data)).toBeGreaterThan(before)
    loaded.resetProgress()
    expect(loaded.data.legacyBossUnlocked).toBe(false)
    expect(loaded.island('permissions')).toEqual(emptyIsland())
    expect(bossUnlocked(loaded.data)).toBe(false)
  })

  it('stores and retrieves the full nine-island version-2 payload through the unchanged accounts API', async () => {
    const save = { ...defaultSave(), legacyBossUnlocked: true, bossDone: true, islands: Object.fromEntries(ISLANDS.map(i => [i.id, { ...emptyIsland(), done: true, decisions: i.decisions.map(d => d.id), quizBest: i.quiz.length, shields: [0, 1, 2, 3, 4, 5, 6, 7], letters: [0, 1, 2] }])) }
    const serialized = JSON.stringify(save)
    expect(new TextEncoder().encode(serialized).byteLength).toBeLessThan(MAX_SAVE_BYTES)
    const account: Account = { id: 'test', nickname: 'Hero', codeHash: '', save: '{}', rev: 0, createdAt: 1, updatedAt: 1 }
    const store: Store = {
      async create() {}, async addToken() {}, async byToken() { return account }, async byCode() { return account },
      async updateSave(_id, value, rev, updatedAt) { Object.assign(account, { save: value, rev, updatedAt }) }, async remove() {},
    }
    const pepper = crypto.randomUUID()
    const token = crypto.randomUUID()
    expect((await putProgress(store, pepper, token, { save: serialized, rev: 0 })).status).toBe(200)
    const fetched = await getProgress(store, pepper, token)
    expect(fetched.status).toBe(200)
    expect(parseSave(fetched.body.save as string)).toEqual(save)
  })
})
