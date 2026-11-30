import { describe, expect, it } from 'vitest'
import {
  CODE_LENGTH, MAX_SAVE_BYTES, cleanNickname, createAccount, deleteAccount, formatCode,
  getProgress, normalizeCode, putProgress, signIn,
} from '../server/handlers'
import { TOKENS_PER_ACCOUNT } from '../server/types'
import type { Account, Store } from '../server/types'

/** In-memory Store: the handlers only ever see this port, so the tests need no D1. */
class MemoryStore implements Store {
  rows: Account[] = []
  tokens: { tokenHash: string; accountId: string; createdAt: number }[] = []
  async create(a: Account) { this.rows.push({ ...a }) }
  async addToken(accountId: string, tokenHash: string, createdAt: number) {
    this.tokens.push({ accountId, tokenHash, createdAt })
    const mine = this.tokens.filter(t => t.accountId === accountId)
    if (mine.length > TOKENS_PER_ACCOUNT) {
      const drop = mine.sort((a, b) => a.createdAt - b.createdAt).slice(0, mine.length - TOKENS_PER_ACCOUNT)
      this.tokens = this.tokens.filter(t => !drop.includes(t))
    }
  }
  async byToken(hash: string) {
    const token = this.tokens.find(t => t.tokenHash === hash)
    return token ? (this.rows.find(r => r.id === token.accountId) ?? null) : null
  }
  async byCode(hash: string) { return this.rows.find(r => r.codeHash === hash) ?? null }
  async updateSave(id: string, save: string, rev: number, updatedAt: number) {
    const row = this.rows.find(r => r.id === id)
    if (row) Object.assign(row, { save, rev, updatedAt })
  }
  async remove(id: string) {
    this.rows = this.rows.filter(r => r.id !== id)
    this.tokens = this.tokens.filter(t => t.accountId !== id)
  }
}

const PEPPER = crypto.randomUUID()

async function newAccount(store: MemoryStore, nickname = 'صقر نِكسو') {
  const res = await createAccount(store, PEPPER, { nickname })
  expect(res.status).toBe(201)
  return res.body as { id: string; nickname: string; token: string; code: string }
}

describe('accounts', () => {
  it('creates an account with a token and a writable player code', async () => {
    const store = new MemoryStore()
    const created = await newAccount(store)
    expect(created.token).toMatch(/^[a-f0-9]{64}$/)
    expect(created.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    expect(normalizeCode(created.code)).toHaveLength(CODE_LENGTH)
    // Only hashes are stored, never the token or the code.
    expect(store.tokens[0].tokenHash).not.toContain(created.token)
    expect(store.rows[0].codeHash).not.toContain(normalizeCode(created.code))
  })

  it('signs in with the code and hands out a fresh device token', async () => {
    const store = new MemoryStore()
    const created = await newAccount(store)
    const res = await signIn(store, PEPPER, { code: created.code.toLowerCase().replace('-', ' ') })
    expect(res.status).toBe(200)
    expect(res.body.nickname).toBe(created.nickname)
    const token = res.body.token as string
    expect(token).not.toBe(created.token)
    expect((await getProgress(store, PEPPER, token)).status).toBe(200)
  })

  it('keeps every signed-in device working, up to the cap', async () => {
    const store = new MemoryStore()
    const created = await newAccount(store)
    const tokens = [created.token]
    for (let i = 0; i < TOKENS_PER_ACCOUNT - 1; i++) {
      const res = await signIn(store, PEPPER, { code: created.code })
      tokens.push(res.body.token as string)
    }
    for (const token of tokens) expect((await getProgress(store, PEPPER, token)).status).toBe(200)
    // One more device pushes the oldest token out; the newest device still works.
    const extra = await signIn(store, PEPPER, { code: created.code })
    expect((await getProgress(store, PEPPER, extra.body.token as string)).status).toBe(200)
    expect((await getProgress(store, PEPPER, tokens[0])).status).toBe(401)
    expect(store.tokens).toHaveLength(TOKENS_PER_ACCOUNT)
  })

  it('rejects a wrong or malformed code', async () => {
    const store = new MemoryStore()
    await newAccount(store)
    expect((await signIn(store, PEPPER, { code: 'AAAA-AAAA' })).status).toBe(404)
    expect((await signIn(store, PEPPER, { code: 'short' })).status).toBe(400)
    expect((await signIn(store, PEPPER, {})).status).toBe(400)
  })

  it('saves progress and refuses a stale device', async () => {
    const store = new MemoryStore()
    const created = await newAccount(store)
    const first = await putProgress(store, PEPPER, created.token, { save: JSON.stringify({ xp: 10 }), rev: 0 })
    expect(first.status).toBe(200)
    expect(first.body.rev).toBe(1)
    const second = await putProgress(store, PEPPER, created.token, { save: JSON.stringify({ xp: 20 }), rev: 1 })
    expect(second.body.rev).toBe(2)
    const stale = await putProgress(store, PEPPER, created.token, { save: JSON.stringify({ xp: 5 }), rev: 0 })
    expect(stale.status).toBe(409)
    const got = await getProgress(store, PEPPER, created.token)
    expect(JSON.parse(got.body.save as string).xp).toBe(20)
  })

  it('guards the token, the payload size and the JSON', async () => {
    const store = new MemoryStore()
    const created = await newAccount(store)
    expect((await getProgress(store, PEPPER, null)).status).toBe(401)
    expect((await getProgress(store, PEPPER, 'f'.repeat(64))).status).toBe(401)
    expect((await putProgress(store, PEPPER, created.token, { save: 'not json' })).status).toBe(400)
    const big = JSON.stringify({ pad: 'x'.repeat(MAX_SAVE_BYTES) })
    expect((await putProgress(store, PEPPER, created.token, { save: big })).status).toBe(413)
  })

  it('deletes the account and its progress', async () => {
    const store = new MemoryStore()
    const created = await newAccount(store)
    expect((await deleteAccount(store, PEPPER, created.token)).status).toBe(200)
    expect(store.rows).toHaveLength(0)
    expect(store.tokens).toHaveLength(0)
    expect((await getProgress(store, PEPPER, created.token)).status).toBe(401)
  })

  it('cleans nicknames and formats codes', () => {
    expect(cleanNickname('  صقر نِكسو ')).toBe('صقر نِكسو')
    expect(cleanNickname('a')).toBeNull()
    expect(cleanNickname('x'.repeat(17))).toBeNull()
    expect(cleanNickname('bad\u0000name')).toBe('badname')
    expect(cleanNickname(42)).toBeNull()
    expect(formatCode('NX7K3QP2')).toBe('NX7K-3QP2')
    expect(normalizeCode('nx7k-3qp2')).toBe('NX7K3QP2')
  })
})
