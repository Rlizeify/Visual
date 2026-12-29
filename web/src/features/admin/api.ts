import { supabase } from '../../lib/supabase'

// Browser side of the /api/admin/* functions. Attaches the
// Supabase JWT so the server can verify the caller's is_admin claim.
//
// Throws on non-2xx with the server's error message, so calling code can
// `try { await adminGet(...) } catch (e) { setError(e.message) }`.

async function adminApi<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in again to continue')

  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(path, { ...init, headers })
  const text = await res.text()
  let body: { error?: string } | null = null
  try { body = text ? JSON.parse(text) : null } catch { /* not JSON: an outage page */ }
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`)

  return body as T
}

const withBody = (method: string) => <T = unknown>(path: string, body?: unknown) =>
  adminApi<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })

export const adminGet = <T = unknown>(path: string) => adminApi<T>(path)
export const adminPost = withBody('POST')
export const adminPatch = withBody('PATCH')
export const adminDelete = withBody('DELETE')
