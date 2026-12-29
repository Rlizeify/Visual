import type { VercelRequest, VercelResponse } from '@vercel/node'

const REQUIRED = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'CRON_SECRET'] as const

export function handler(_req: VercelRequest, res: VercelResponse) {
  const env = Object.fromEntries(REQUIRED.map(name => [name, !!process.env[name]]))
  const ok = Object.values(env).every(Boolean)
  return res.status(ok ? 200 : 503).json({ ok, env, timestamp: new Date().toISOString() })
}
