/**
 * The accounts Worker: a thin HTTP layer over `handlers.ts`. Deploy with
 * `wrangler deploy` from the `server` directory after creating the D1 database
 * (`wrangler d1 create nexo-accounts`) and putting its id in `wrangler.toml`.
 *
 * Nothing here returns another player's data, and there is no endpoint that lists accounts.
 */
import { createAccount, deleteAccount, getProgress, putProgress, signIn } from './handlers'
import { D1Store } from './store'
import type { Env } from './types'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization,Content-Type',
  'Access-Control-Max-Age': '86400',
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } })

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text()
  if (text.length > 64 * 1024) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function bearer(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? ''
  const match = /^Bearer\s+([a-f0-9]{64})$/i.exec(header)
  return match ? match[1] : null
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    const store = new D1Store(env.DB)
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '')
    const pepper = env.PEPPER ?? ''

    if (path === '/api/health') return json(200, { ok: true })
    if (path === '/api/accounts' && request.method === 'POST') {
      return respond(await createAccount(store, pepper, await readJson(request)))
    }
    if (path === '/api/accounts/session' && request.method === 'POST') {
      return respond(await signIn(store, pepper, await readJson(request)))
    }
    if (path === '/api/progress' && request.method === 'GET') {
      return respond(await getProgress(store, pepper, bearer(request)))
    }
    if (path === '/api/progress' && request.method === 'PUT') {
      return respond(await putProgress(store, pepper, bearer(request), await readJson(request)))
    }
    if (path === '/api/accounts' && request.method === 'DELETE') {
      return respond(await deleteAccount(store, pepper, bearer(request)))
    }
    return json(404, { error: 'not_found' })
  },
}

function respond(result: { status: number; body: Record<string, unknown> }): Response {
  return json(result.status, result.body)
}
