// The API's own rules: who may do what, and what an outage looks like.
// Supabase is a stub; each test says what it returns.

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ID = { boss: '00000000-0000-4000-8000-000000000001', admin: '00000000-0000-4000-8000-000000000002', user: '00000000-0000-4000-8000-000000000003' }

const db = vi.hoisted(() => ({
  caller: '' as string,
  emails: {} as Record<string, string>,
  profiles: {} as Record<string, { id: string; username: string; is_admin: boolean }>,
  signInError: null as { message: string; status: number } | null,
  lookupError: null as { message: string } | null,
  calls: [] as string[],
}))

vi.mock('../api/_db.js', () => {
  // Enough of the query builder: from(table).…filters….maybeSingle() / await.
  const from = (table: string) => {
    let row: unknown = null
    const q = new Proxy({} as Record<string, unknown>, {
      get(_t, key: string) {
        if (key === 'then') return (ok: (v: unknown) => void) => ok({ data: row, error: null })
        if (key === 'maybeSingle' || key === 'single') return async () => ({ data: db.lookupError ? null : row, error: db.lookupError })
        return (...args: unknown[]) => {
          if (key === 'insert' || key === 'update' || key === 'delete') db.calls.push(`${table}.${key}`)
          if (table === 'profiles' && key === 'eq') row = Object.values(db.profiles).find(p => p[args[0] as 'id'] === args[1]) ?? null
          return q
        }
      },
    })
    return q
  }
  const client = {
    from,
    rpc: async (fn: string) => { db.calls.push(fn); return { data: 0, error: null } },
    auth: {
      getUser: async () => ({ data: { user: db.caller ? { id: db.caller, email: db.emails[db.caller] } : null }, error: null }),
      signInWithPassword: async () => ({ data: { session: db.signInError ? null : { access_token: 'a', refresh_token: 'r' } }, error: db.signInError }),
      admin: {
        getUserById: async (id: string) => ({ data: { user: { id, email: db.emails[id] } }, error: null }),
        deleteUser: async (id: string) => { db.calls.push(`deleteUser ${id}`); return { error: null } },
      },
    },
  }
  return { service: () => client, anon: () => client }
})

async function call(route: string, req: { method: string; query?: object; body?: unknown; auth?: boolean }) {
  const { default: handler } = await import('../api/index')
  const out = { status: 0, body: null as { error?: string } | null }
  const res = { headersSent: false, setHeader: () => res, status: (s: number) => { out.status = s; return res }, json: (b: never) => { out.body = b; return res } }
  await handler(
    { method: req.method, query: { _route: route, ...req.query }, body: req.body, headers: req.auth === false ? {} : { authorization: 'Bearer t' } } as unknown as VercelRequest,
    res as unknown as VercelResponse,
  )
  return out
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.assign(db, {
    caller: ID.admin, signInError: null, lookupError: null, calls: [],
    emails: { [ID.boss]: 'stone.gaunce@gmail.com', [ID.admin]: 'admin@x.co', [ID.user]: 'user@x.co' },
    profiles: {
      boss: { id: ID.boss, username: 'boss', is_admin: true },
      admin: { id: ID.admin, username: 'admin', is_admin: true },
      user: { id: ID.user, username: 'user', is_admin: false },
    },
  })
})

describe('admin API', () => {
  it('needs a signed-in admin', async () => {
    expect((await call('admin.users', { method: 'GET', auth: false })).status).toBe(401)
    db.caller = ID.user
    expect((await call('admin.users', { method: 'DELETE', query: { id: ID.boss } })).status).toBe(403)
    expect((await call('admin.presets', { method: 'POST', body: { original_name: 'a', display_name: 'b' } })).status).toBe(403)
    expect(db.calls).toEqual([])
  })

  it('lets an admin delete a user, but not an admin or themselves', async () => {
    expect((await call('admin.users', { method: 'DELETE', query: { id: ID.boss } })).status).toBe(403)
    expect((await call('admin.users', { method: 'DELETE', query: { id: ID.admin } })).status).toBe(400)
    expect(db.calls).toEqual([])
    expect((await call('admin.users', { method: 'DELETE', query: { id: ID.user } })).status).toBe(200)
    expect(db.calls).toContain(`deleteUser ${ID.user}`)
  })

  it('keeps admin grants and force-set passwords for super admins', async () => {
    expect((await call('admin.users', { method: 'PATCH', query: { id: ID.user }, body: { is_admin: true } })).status).toBe(403)
    const set = { method: 'POST', query: { action: 'set-password' }, body: { user_id: ID.user, new_password: 'x' } }
    expect((await call('admin.users', set)).status).toBe(403)
    db.caller = ID.boss
    expect((await call('admin.users', set)).body?.error).toMatch(/^Weak password/)
  })
})

describe('username sign-in', () => {
  const signIn = (body?: unknown) => call('auth', { method: 'POST', query: { action: 'signin-username' }, body })

  it('says the same for a wrong password, an unknown name and an empty request', async () => {
    db.signInError = { message: 'Invalid login credentials', status: 400 }
    const answers = [await signIn({ username: 'user', password: 'p' }), await signIn({ username: 'nobody', password: 'p' }), await signIn()]
    for (const a of answers) expect(a).toEqual({ status: 401, body: { error: 'Invalid credentials' } })
  })

  it('does not count an outage towards the lockout, or leak its cause', async () => {
    db.lookupError = { message: 'relation "profiles" timed out' }
    const lookup = await signIn({ username: 'user', password: 'p' })
    db.lookupError = null
    db.signInError = { message: 'upstream down', status: 503 }
    const auth = await signIn({ username: 'user', password: 'p' })
    for (const a of [lookup, auth]) {
      expect(a.status).toBe(500)
      expect(a.body?.error).not.toMatch(/profiles|upstream/)
    }
    expect(db.calls).not.toContain('auth_throttle_fail')
  })
})

it('unknown routes are 404, object keys included', async () => {
  expect((await call('nope', { method: 'GET' })).status).toBe(404)
  expect((await call('constructor', { method: 'GET' })).status).toBe(404)
})

it('scheduled jobs need the secret, and refuse everyone when none is set', async () => {
  const { default: cron } = await import('../api/cron')
  const status = (authorization?: string) => {
    let s = 0
    const res = { status: (n: number) => { s = n; return res }, json: () => res }
    cron({ query: { job: 'nope' }, headers: { authorization } } as unknown as VercelRequest, res as unknown as VercelResponse)
    return s
  }
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('CRON_SECRET', 's')
  expect([status(), status('Bearer x'), status('Bearer s')]).toEqual([401, 401, 404])
  vi.stubEnv('CRON_SECRET', '')
  expect([status(), status('Bearer ')]).toEqual([401, 401])
  vi.unstubAllEnvs()
})
