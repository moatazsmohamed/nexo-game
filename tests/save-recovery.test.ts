import { describe, expect, it, vi } from 'vitest'
import early from './fixtures/saves/v2-initial-ar.json'
import english from './fixtures/saves/v2-english.json'
import eight from './fixtures/saves/v2-eight-islands.json'
import { defaultSave, MAX_LOCAL_SAVE_LENGTH, parseSave, readStoredLocale, SAVE_KEY, SaveStore } from '../src/engine/save'
import { ACCOUNT_KEY, Accounts } from '../src/engine/accounts'
import { bossUnlocked } from '../src/game/rules'
import { contentFor } from '../src/game/content'

const fixtures = { 'v2-initial-ar.json': early, 'v2-english.json': english, 'v2-eight-islands.json': eight }
const storageFor = (raw: string | null) => {
  let current = raw
  return { getItem: () => current, setItem: (_key: string, value: string) => { current = value } }
}

describe('preserved historical version-2 save shapes', () => {
  for (const [name, old] of Object.entries(fixtures)) {
    it('preserves historical values and adds only missing defaults: ' + name, () => {
      const parsed = parseSave(JSON.stringify(old))
      expect(parsed).toEqual({ ...defaultSave(), ...old, legacyBossUnlocked: name === 'v2-eight-islands.json' })
      expect(bossUnlocked(parsed)).toBe(name === 'v2-eight-islands.json')
      expect(parsed.islands.permissions).toBeUndefined()
      const store = new SaveStore(storageFor(JSON.stringify(old)))
      expect(store.recovery).toBeNull()
      expect(store.data).toEqual(parsed)
      expect(parseSave(JSON.stringify(parsed))).toEqual(parsed)
    })
  }
})
describe('bounded local save recovery', () => {
  const records: [string, string][] = [
    ['', 'malformed'], ['{broken', 'malformed'], ['null', 'malformed'], ['[]', 'malformed'],
    ['{"version":3,"locale":"en","xp":99}', 'unsupported'],
    ['{"version":2,"locale":"en","padding":"' + 'x'.repeat(MAX_LOCAL_SAVE_LENGTH) + '"}', 'oversized'],
  ]
  for (const [raw, reason] of records) {
    it('preserves unreadable raw value until explicit local replacement: ' + reason, () => {
      const storage = storageFor(raw)
      const store = new SaveStore(storage)
      expect(store.recovery).toBe(reason)
      expect(store.data).toEqual(defaultSave())
      expect(readStoredLocale(storage)).toBe(store.data.locale)
      store.update({ xp: 50 })
      expect(storage.getItem()).toBe(raw)
      expect(new SaveStore(storage).recovery).toBe(reason)
      expect(store.acceptRecovery()).toBe(true)
      expect(store.recovery).toBeNull()
      expect(new SaveStore(storage).data.xp).toBe(50)
      store.update({ xp: 75 })
      expect(new SaveStore(storage).data.xp).toBe(75)
    })
  }
  it('does not replace a newer record from another tab or when storage cannot write', () => {
    const storage = storageFor('nope')
    const store = new SaveStore(storage)
    storage.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), xp: 777 }))
    expect(store.acceptRecovery()).toBe(false)
    expect(new SaveStore(storage).data.xp).toBe(777)
    const blocked = new SaveStore({ getItem: () => 'nope', setItem: () => { throw Error('quota') } })
    expect(blocked.acceptRecovery()).toBe(false)
    expect(blocked.recovery).toBe('malformed')
  })
  it('blocks direct and queued account writes during unreadable local recovery', async () => {
    const store = new SaveStore(storageFor('broken'))
    const accountFixture = { nickname: 'Synthetic', code: 'AAAA-BBBB', token: 'x'.repeat(64), rev: 1 }
    const storage = { getItem: (key: string) => key === ACCOUNT_KEY ? JSON.stringify(accountFixture) : null, setItem: () => {}, removeItem: () => {} }
    const accounts = new Accounts(store, storage, 'http://127.0.0.1:1')
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    try {
      expect(accounts.connected).toBe(true)
      accounts.queuePush()
      expect(await accounts.push()).toBe(false)
      expect(fetch).not.toHaveBeenCalled()
    } finally { vi.unstubAllGlobals() }
  })
  it('does not reject the exact parsing limit and filters prototype keys', () => {
    const start = '{"version":2,"locale":"en","padding":"'
    const end = '"}'
    const raw = start + 'x'.repeat(MAX_LOCAL_SAVE_LENGTH - start.length - end.length) + end
    const s = new SaveStore(storageFor(raw))
    expect(s.recovery).toBeNull()
    expect(s.data.locale).toBe('en')
    const safe = parseSave('{"version":2,"islands":{"__proto__":{"done":true},"constructor":{"done":true},"prototype":{},"mail":{"done":true}}}')
    expect(Object.getPrototypeOf(safe.islands)).toBe(Object.prototype)
    expect(Object.keys(safe.islands)).toEqual(['mail'])
    expect(safe.islands.mail.done).toBe(true)
  })
})
describe('boss scenarios', () => {
  it('provides meaningful distinct safe-action feedback in both languages for the same ten scenarios', () => {
    const en = contentFor('en').BOSS, ar = contentFor('ar').BOSS
    expect(en.letters.map(l=>l.fake)).toEqual(ar.letters.map(l=>l.fake))
    expect(en.letters.filter(l=>l.fake)).toHaveLength(6)
    for (const boss of [en,ar]) {
      expect(new Set(boss.letters.map(l=>l.lesson)).size).toBe(10)
      expect(boss.letters.every(l=>l.lesson.length>25)).toBe(true)
      expect(boss.quiz).toHaveLength(3)
    }
  })
})
