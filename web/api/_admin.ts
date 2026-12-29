import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { SupabaseClient } from '@supabase/supabase-js'
import { service } from './_db.js'

// Super admins (comma-separated emails): the only ones who can grant or
// revoke admin, delete an admin, or force-set a password.
const SUPER_ADMIN_EMAILS = (process.env.SUPER_ADMIN_EMAILS || 'stone.gaunce@gmail.com')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean)

export interface AdminContext {
  supabase: SupabaseClient
  user: { id: string; email: string }
  isSuperAdmin: boolean
}

/**
 * Verifies the caller's Supabase JWT, confirms they're an admin, and returns
 * a context with a service-role-keyed Supabase client + caller identity.
 *
 * On failure: writes an HTTP error and returns null. Callers must `return`
 * after a null result so they don't write a second response.
 */
export async function requireAdmin(
  req: VercelRequest,
  res: VercelResponse,
): Promise<AdminContext | null> {
  const auth = req.headers.authorization
  if (!auth?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'missing bearer token' })
    return null
  }
  const token = auth.slice(7)

  const sb = service()

  // Validate the JWT by asking Supabase auth — also returns the user.
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data?.user) {
    res.status(401).json({ error: 'invalid token' })
    return null
  }
  const user = data.user

  const { data: profile, error: profileErr } = await sb
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle()
  if (profileErr) throw new Error(profileErr.message)
  if (!profile?.is_admin) {
    res.status(403).json({ error: 'forbidden' })
    return null
  }

  return {
    supabase: sb,
    user: { id: user.id, email: user.email ?? '' },
    isSuperAdmin: SUPER_ADMIN_EMAILS.includes((user.email ?? '').toLowerCase()),
  }
}

/**
 * Insert a row into audit_log. Best-effort — failures log to console but do
 * not abort the calling request. The user-visible action already succeeded
 * by the time we get here, so failing the request would be more surprising
 * than a missing audit row.
 */
export async function logAudit(
  ctx: AdminContext,
  args: {
    action: string
    target_type: string
    target_id?: string | null
    before?: unknown
    after?: unknown
  },
): Promise<void> {
  const { error } = await ctx.supabase.from('audit_log').insert({
    admin_id: ctx.user.id,
    action: args.action,
    target_type: args.target_type,
    target_id: args.target_id ?? null,
    before: args.before ?? null,
    after: args.after ?? null,
  })
  if (error) {
    // eslint-disable-next-line no-console
    console.error('[audit_log] failed to record:', error.message, args)
  }
}
