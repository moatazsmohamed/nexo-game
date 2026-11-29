/**
 * The shapes the accounts API needs, kept free of Cloudflare-only types so the handlers stay
 * plain TypeScript and can be unit tested without a Worker runtime.
 */
export type Account = {
  id: string
  nickname: string
  codeHash: string
  save: string
  rev: number
  createdAt: number
  updatedAt: number
}

/** How many devices can stay signed in to one account. A tablet and a phone is the point. */
export const TOKENS_PER_ACCOUNT = 5

/** The storage port. `D1Store` talks to D1 in production; the tests use an in-memory one. */
export type Store = {
  create(account: Account): Promise<void>
  /** A new device token from the player code; older devices keep working. */
  addToken(accountId: string, tokenHash: string, createdAt: number): Promise<void>
  byToken(tokenHash: string): Promise<Account | null>
  byCode(codeHash: string): Promise<Account | null>
  updateSave(id: string, save: string, rev: number, updatedAt: number): Promise<void>
  /** Deletes the account and every device token it had. */
  remove(id: string): Promise<void>
}

export type Env = {
  DB: D1Like
  /** Server-side pepper for the token and code hashes, so a database leak cannot be brute forced. */
  PEPPER: string
}

/** The small part of the D1 API this project uses. */
export type D1Like = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>
      run(): Promise<unknown>
      all<T = unknown>(): Promise<{ results: T[] }>
    }
  }
}
