/**
 * Cloud accounts for progress. Deliberately minimal for a children's game: a nickname and a
 * written-down player code, no email and no password. The device keeps a private token; the
 * server keeps only hashes of the token and the code.
 *
 * The API lives in `server/` and is not connected until `VITE_ACCOUNTS_API` points at it.
 * Everything here fails soft: the game plays offline exactly as before.
 */
import type { SaveData, SaveStore } from './save'
import { browserStorage, isRestorableCloudSave, parseSave, progressScore } from './save'

export const ACCOUNT_KEY = 'nexo.account'
export const ACCOUNTS_API: string = ((import.meta.env?.VITE_ACCOUNTS_API as string | undefined) ?? '').replace(/\/+$/, '')

export type Account = {
  nickname: string
  code: string
  token: string
  rev: number
}

export type AccountResult =
  | { ok: true; account: Account }
  | { ok: false; error: 'offline' | 'not_found' | 'bad_code' | 'nickname' | 'unknown' | 'recovery' }

/** `nx7k 3qp2` and `NX7K-3QP2` are the same code. */
export function normalizeCode(input: string): string {
  return input.replace(/[^0-9a-z]/gi, '').toUpperCase()
}

export function formatCode(code: string): string {
  const clean = normalizeCode(code)
  return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean
}

/** The accounts API is only usable when a base URL was compiled in. */
export function accountsReady(): boolean {
  return ACCOUNTS_API.length > 0
}

export class Accounts {
  private state: Account | null = null
  private timer = 0
  private pushing = false

  constructor(
    private readonly save: SaveStore,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = browserStorage(),
    private readonly api: string = ACCOUNTS_API,
  ) {
    try {
      const raw = this.storage?.getItem(ACCOUNT_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Account
        if (parsed && typeof parsed.token === 'string' && parsed.token.length === 64) this.state = parsed
      }
    } catch {
      this.state = null
    }
  }

  get account(): Account | null {
    return this.state
  }

  get connected(): boolean {
    return this.state !== null
  }

  private keep(account: Account | null): boolean {
    this.state = account
    try {
      if (!this.storage) return false
      if (account) this.storage.setItem(ACCOUNT_KEY, JSON.stringify(account))
      else this.storage.removeItem(ACCOUNT_KEY)
      return true
    } catch {
      // Private browsing: the account lives for this session only.
      return false
    }
  }

  private async call(path: string, init: RequestInit): Promise<Response | null> {
    if (!this.api) return null
    try {
      return await fetch(`${this.api}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(this.state ? { Authorization: `Bearer ${this.state.token}` } : {}),
          ...(init.headers ?? {}),
        },
      })
    } catch {
      return null
    }
  }

  async create(nickname: string): Promise<AccountResult> {
    if (this.save.localPersistenceUnavailable || this.save.recovery || (this.save.cloudRecoveryBlocked && this.state)) return { ok: false, error: 'recovery' }
    const generation = this.save.importGeneration
    const res = await this.call('/api/accounts', { method: 'POST', body: JSON.stringify({ nickname }) })
    if (!res) return { ok: false, error: 'offline' }
    if (res.status === 400) return { ok: false, error: 'nickname' }
    if (!res.ok) return { ok: false, error: 'unknown' }
    const data = (await res.json()) as { nickname: string; token: string; code: string }
    if (generation !== this.save.importGeneration || this.save.localPersistenceUnavailable) return { ok: false, error: 'recovery' }
    const account: Account = { nickname: data.nickname, token: data.token, code: data.code, rev: 0 }
    const persisted = this.keep(account)
    // This is a new account explicitly requested by the player, not an existing cloud save.
    if (this.save.cloudRecoveryBlocked && (!persisted || !this.save.resolveCloudRecovery(this.save.data))) return { ok: false, error: 'recovery' }
    await this.push()
    return { ok: true, account }
  }

  async signIn(code: string): Promise<AccountResult> {
    if (this.save.localPersistenceUnavailable || this.save.recovery) return { ok: false, error: 'recovery' }
    const normalized = normalizeCode(code)
    if (normalized.length !== 8) return { ok: false, error: 'bad_code' }
    const generation = this.save.importGeneration
    const res = await this.call('/api/accounts/session', { method: 'POST', body: JSON.stringify({ code: normalized }) })
    if (!res) return { ok: false, error: 'offline' }
    if (res.status === 404) return { ok: false, error: 'not_found' }
    if (!res.ok) return { ok: false, error: 'unknown' }
    const data = (await res.json()) as { nickname: string; token: string; code: string; save: string; rev: number }
    if (generation !== this.save.importGeneration || this.save.localPersistenceUnavailable) return { ok: false, error: 'recovery' }
    const account: Account = { nickname: data.nickname, token: data.token, code: formatCode(data.code), rev: data.rev }
    if (this.save.cloudRecoveryBlocked) {
      // Explicit sign-in during local recovery restores valid cloud progress, never pushes the
      // temporary local session to an existing account even if its revision/score is greater.
      if (!Number.isSafeInteger(data.rev) || data.rev < 0 || !isRestorableCloudSave(data.save ?? null) ||
          !this.keep(account) || !this.save.resolveCloudRecovery(parseSave(data.save))) return { ok: false, error: 'recovery' }
      return { ok: true, account }
    }
    this.keep(account)
    // The further-along save wins: a fresh device lands where the player stopped, and a device
    // that played offline does not lose its progress to an older cloud copy.
    const remote = parseSave(data.save ?? null)
    if (progressScore(remote) > progressScore(this.save.data)) this.save.replace(remote)
    else await this.push()
    return { ok: true, account }
  }

  /** Pull the cloud save. Returns the save to apply, or null when there is nothing newer. */
  async pull(): Promise<SaveData | null> {
    if (!this.state || this.save.cloudRecoveryBlocked) return null
    const current = this.state
    const generation = this.save.importGeneration
    const res = await this.call('/api/progress', { method: 'GET' })
    if (!res || !res.ok) return null
    const data = (await res.json()) as { save: string; rev: number }
    if (this.save.cloudRecoveryBlocked || this.state !== current || generation !== this.save.importGeneration) return null
    if (typeof data.rev === 'number' && data.rev > this.state.rev) {
      this.keep({ ...this.state, rev: data.rev })
      return parseSave(data.save ?? null)
    }
    return null
  }

  /** Explicitly restore this connected account's valid cloud copy, including equal revisions.
   * Runs only after local recovery acceptance. No network write or automatic sync. */
  async restoreRecovery(): Promise<boolean> {
    if (!this.state || this.save.localPersistenceUnavailable || this.save.recovery || !this.save.cloudRecoveryBlocked) return false
    const account = this.state
    const generation = this.save.importGeneration
    const res = await this.call('/api/progress', { method: 'GET' })
    if (!res?.ok || this.state !== account) return false
    const data = (await res.json()) as { save: string; rev: number }
    if (generation !== this.save.importGeneration || this.save.localPersistenceUnavailable || this.state !== account || !Number.isSafeInteger(data.rev) || data.rev < account.rev || !isRestorableCloudSave(data.save ?? null)) return false
    // This is an already-connected account: commit the validated local cloud copy first.
    // A quota error must not advance either the in-memory or durable revision. If only the
    // subsequent account metadata write fails, the restored local copy still equals the
    // cloud record; keep() retains the new revision for this session and the old durable
    // revision remains protected by the server's normal conflict check on reload.
    if (!this.save.resolveCloudRecovery(parseSave(data.save))) return false
    this.keep({ ...account, rev: data.rev })
    return true
  }

  /** Queue a push; the game saves often, so pushes are debounced and never block play. */
  queuePush(): void {
    if (!this.state || this.save.cloudRecoveryBlocked) return
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => void this.push(), 2000)
  }

  async push(): Promise<boolean> {
    if (!this.state || this.pushing || this.save.cloudRecoveryBlocked) return false
    const current = this.state
    const generation = this.save.importGeneration
    this.pushing = true
    try {
      const res = await this.call('/api/progress', {
        method: 'PUT',
        body: JSON.stringify({ save: JSON.stringify(this.save.data), rev: current.rev }),
      })
      if (!res) return false
      // Never advance a stale write's revision without fetching/validating the newer copy.
      // A subsequent load can reconcile through pull; a blind retry could overwrite cloud data.
      if (res.status === 409) return false
      if (!res.ok) return false
      const data = (await res.json()) as { rev: number }
      if (this.state !== current || generation !== this.save.importGeneration || this.save.cloudRecoveryBlocked) return false
      this.keep({ ...current, rev: data.rev })
      return true
    } finally {
      this.pushing = false
    }
  }

  async remove(): Promise<boolean> {
    if (!this.state) return false
    const res = await this.call('/api/accounts', { method: 'DELETE' })
    this.keep(null)
    return res?.ok ?? false
  }

  /** Forget the account on this device; the player code still opens it elsewhere. */
  signOut(): void {
    this.keep(null)
  }
}
