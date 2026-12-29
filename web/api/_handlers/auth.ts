// POST /api/auth?action=signin-username: sign in with username + password.
// (Email sign-in goes straight to Supabase from the browser.)

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { anon, service } from '../_db.js'
import { methodNotAllowed } from '../_http.js'

// Lockout: 5 failures in 15 min per username or per IP locks that key for
// 15 min (public.auth_throttle_*, migration 20261107000001). Locking by
// username whether or not it exists keeps the response from revealing
// which usernames are real.
function throttleKeys(req: VercelRequest, username: string): string[] {
  const fwd = req.headers['x-forwarded-for']
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd ?? '').split(',')[0].trim() || 'unknown'
  return [`u:${username.toLowerCase()}`, `ip:${ip}`]
}

async function throttle(fn: 'auth_throttle_locked' | 'auth_throttle_fail' | 'auth_throttle_clear', keys: string[]) {
  try {
    const { data, error } = await service().rpc(fn, { p_keys: keys })
    if (error) throw error
    return typeof data === 'number' ? data : 0
  } catch (err) {
    console.error(`[auth] ${fn} failed:`, err)
    return 0
  }
}

// Single endpoint that resolves a username to its email AND attempts the
// password sign-in in one call. Replaces the previous two-call flow
// (lookup-email + supabase.auth.signInWithPassword) which leaked usernames:
// a 404 from lookup-email meant the username was unregistered, and a 200
// returned the email outright. This handler returns a uniform "Invalid
// credentials" for every failure shape (unknown username, missing user
// row, wrong password) so a probing client can't distinguish them.
export async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  if (req.query.action !== 'signin-username') return res.status(400).json({ error: 'Unknown action' })

  const { username, password } = (req.body ?? {}) as { username?: unknown; password?: unknown }
  const generic = () => res.status(401).json({ error: 'Invalid credentials' })

  if (!username || typeof username !== 'string' || !password || typeof password !== 'string'
    || username.length > 64 || password.length > 256) {
    return generic()
  }

  const keys = throttleKeys(req, username)
  const lockedFor = await throttle('auth_throttle_locked', keys)
  if (lockedFor > 0) {
    res.setHeader('Retry-After', String(lockedFor))
    return res.status(429).json({ error: `Too many attempts. Try again in ${Math.ceil(lockedFor / 60)} min.` })
  }

  // Lookup errors throw (a plain 500): an outage is not a wrong password,
  // and must not count towards the lockout.
  const sb = service()
  const { data: profile, error: lookupErr } = await sb.from('profiles').select('id').eq('username', username.toLowerCase()).maybeSingle()
  if (lookupErr) throw new Error(lookupErr.message)
  const found = profile ? await sb.auth.admin.getUserById(profile.id) : null
  if (found?.error) throw new Error(found.error.message)
  const email = found?.data.user?.email

  // Unknown username: still try to sign in, as nobody, so the answer takes
  // as long and says the same as for a wrong password.
  const { data, error } = await anon().auth.signInWithPassword({ email: email ?? `nx-${Date.now()}@invalid.local`, password })
  if (error && (error.status === undefined || error.status === 0 || error.status >= 500)) throw new Error(error.message)
  if (error || !data.session || !email) {
    await throttle('auth_throttle_fail', keys)
    return generic()
  }
  await throttle('auth_throttle_clear', keys.slice(0, 1))
  return res.status(200).json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
}
