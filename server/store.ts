import { TOKENS_PER_ACCOUNT } from './types'
import type { Account, D1Like, Store } from './types'

type Row = {
  id: string
  nickname: string
  code_hash: string
  save: string
  rev: number
  created_at: number
  updated_at: number
}

const toAccount = (row: Row): Account => ({
  id: row.id,
  nickname: row.nickname,
  codeHash: row.code_hash,
  save: row.save,
  rev: row.rev,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

/** D1-backed store. Every query is parameterised; no string interpolation of user data. */
export class D1Store implements Store {
  constructor(private readonly db: D1Like) {}

  async create(a: Account): Promise<void> {
    await this.db
      .prepare('INSERT INTO accounts (id, nickname, code_hash, save, rev, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(a.id, a.nickname, a.codeHash, a.save, a.rev, a.createdAt, a.updatedAt)
      .run()
  }

  async addToken(accountId: string, tokenHash: string, createdAt: number): Promise<void> {
    await this.db
      .prepare('INSERT INTO tokens (token_hash, account_id, created_at) VALUES (?, ?, ?)')
      .bind(tokenHash, accountId, createdAt)
      .run()
    // Keep the list short: the oldest device token falls off once the cap is reached.
    await this.db
      .prepare(
        `DELETE FROM tokens WHERE account_id = ? AND token_hash NOT IN (
           SELECT token_hash FROM tokens WHERE account_id = ? ORDER BY created_at DESC LIMIT ?
         )`,
      )
      .bind(accountId, accountId, TOKENS_PER_ACCOUNT)
      .run()
  }

  async byToken(tokenHash: string): Promise<Account | null> {
    const row = await this.db
      .prepare('SELECT a.* FROM accounts a JOIN tokens t ON t.account_id = a.id WHERE t.token_hash = ?')
      .bind(tokenHash)
      .first<Row>()
    return row ? toAccount(row) : null
  }

  async byCode(codeHash: string): Promise<Account | null> {
    const row = await this.db.prepare('SELECT * FROM accounts WHERE code_hash = ?').bind(codeHash).first<Row>()
    return row ? toAccount(row) : null
  }

  async updateSave(id: string, save: string, rev: number, updatedAt: number): Promise<void> {
    await this.db.prepare('UPDATE accounts SET save = ?, rev = ?, updated_at = ? WHERE id = ?').bind(save, rev, updatedAt, id).run()
  }

  async remove(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM tokens WHERE account_id = ?').bind(id).run()
    await this.db.prepare('DELETE FROM accounts WHERE id = ?').bind(id).run()
  }
}
