/**
 * The accounts API, as plain functions over a `Store` port. The Worker only parses HTTP and
 * calls these, and the tests call them directly.
 *
 * Rules that matter for a children's game:
 * - no email, no password, no real name: a nickname plus a written-down player code
 * - the server stores only hashes of the token and the code, peppered with a server secret
 * - a stale device can never overwrite a newer save (the `rev` check)
 */
import type { Account, Store } from './types'

export const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const CODE_LENGTH = 8
export const MAX_SAVE_BYTES = 32 * 1024
export const NICKNAME_MIN = 2
export const NICKNAME_MAX = 16
/** A code that somehow collides is simply redrawn; the alphabet makes this very unlikely. */
const CODE_ATTEMPTS = 5

export type Result = { status: number; body: Record<string, unknown> }

const encoder = new TextEncoder()

const toHex = (buffer: ArrayBuffer): string =>
  [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('')

/** HMAC-SHA-256 of `value` under the server pepper. */
export async function hashSecret(pepper: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  let out = ''
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length]
  return out
}

function randomToken(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('')
}

/** `nx7k-3qp2` and `NX7K3QP2` are the same code. */
export function normalizeCode(input: string): string {
  return input.replace(/[^0-9a-z]/gi, '').toUpperCase()
}

/** Show a code as XXXX-XXXX so a child can copy it off the screen without mistakes. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export function cleanNickname(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const nickname = input.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029]/g, '').trim()
  if (nickname.length < NICKNAME_MIN || nickname.length > NICKNAME_MAX) return null
  return nickname
}

/** Create an account: returns the device token once, and the player code to write down. */
export async function createAccount(store: Store, pepper: string, body: unknown, now = Date.now()): Promise<Result> {
  const nickname = cleanNickname((body as { nickname?: unknown } | null)?.nickname)
  if (!nickname) return { status: 400, body: { error: 'nickname' } }
  const token = randomToken()
  let code = ''
  let codeHash = ''
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const candidate = randomCode()
    const candidateHash = await hashSecret(pepper, candidate)
    if (await store.byCode(candidateHash)) continue
    code = candidate
    codeHash = candidateHash
    break
  }
  if (!code) return { status: 503, body: { error: 'busy' } }
  const account: Account = {
    id: crypto.randomUUID(),
    nickname,
    codeHash,
    save: '{}',
    rev: 0,
    createdAt: now,
    updatedAt: now,
  }
  await store.create(account)
  await store.addToken(account.id, await hashSecret(pepper, token), now)
  return { status: 201, body: { id: account.id, nickname, token, code: formatCode(code) } }
}

/** Attach an existing account on another device: the code buys a fresh device token. */
export async function signIn(store: Store, pepper: string, body: unknown, now = Date.now()): Promise<Result> {
  const raw = (body as { code?: unknown } | null)?.code
  if (typeof raw !== 'string') return { status: 400, body: { error: 'code' } }
  const code = normalizeCode(raw)
  if (code.length !== CODE_LENGTH) return { status: 400, body: { error: 'code' } }
  const account = await store.byCode(await hashSecret(pepper, code))
  if (!account) return { status: 404, body: { error: 'not_found' } }
  const token = randomToken()
  await store.addToken(account.id, await hashSecret(pepper, token), now)
  return { status: 200, body: { id: account.id, nickname: account.nickname, token, code: formatCode(code), save: account.save, rev: account.rev } }
}

export async function getProgress(store: Store, pepper: string, token: string | null): Promise<Result> {
  const account = token ? await store.byToken(await hashSecret(pepper, token)) : null
  if (!account) return { status: 401, body: { error: 'auth' } }
  return { status: 200, body: { nickname: account.nickname, save: account.save, rev: account.rev, updatedAt: account.updatedAt } }
}

export async function putProgress(store: Store, pepper: string, token: string | null, body: unknown, now = Date.now()): Promise<Result> {
  const account = token ? await store.byToken(await hashSecret(pepper, token)) : null
  if (!account) return { status: 401, body: { error: 'auth' } }
  const payload = body as { save?: unknown; rev?: unknown } | null
  if (typeof payload?.save !== 'string') return { status: 400, body: { error: 'save' } }
  if (encoder.encode(payload.save).byteLength > MAX_SAVE_BYTES) return { status: 413, body: { error: 'too_large' } }
  try {
    JSON.parse(payload.save)
  } catch {
    return { status: 400, body: { error: 'save' } }
  }
  const rev = typeof payload.rev === 'number' && Number.isInteger(payload.rev) && payload.rev >= 0 ? payload.rev : account.rev
  // A device that has not caught up must not clobber a newer save.
  if (rev < account.rev) return { status: 409, body: { error: 'stale', rev: account.rev } }
  const nextRev = Math.max(rev, account.rev) + 1
  await store.updateSave(account.id, payload.save, nextRev, now)
  return { status: 200, body: { rev: nextRev, updatedAt: now } }
}

export async function deleteAccount(store: Store, pepper: string, token: string | null): Promise<Result> {
  const account = token ? await store.byToken(await hashSecret(pepper, token)) : null
  if (!account) return { status: 401, body: { error: 'auth' } }
  await store.remove(account.id)
  return { status: 200, body: { deleted: true } }
}
