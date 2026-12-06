/**
 * Cron job: daily market snapshot for /investing.
 *
 * Schedule: `30 21 * * 1-5` (vercel.json) — weekdays after the US close
 * (16:00 ET = 20:00/21:00 UTC). Hobby-tier crons fire once a day within
 * the scheduled hour, which is all this needs. The /api/market-snapshot
 * GET also refreshes on demand when stale.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import { refreshMarketSnapshot } from '../market-snapshot.js'

function getServiceSupabase() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Missing Supabase config')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

const msg = (err: unknown) => (err instanceof Error ? err.message : String(err))

export async function handler(_req: VercelRequest, res: VercelResponse) {
  let sb: ReturnType<typeof getServiceSupabase>
  try { sb = getServiceSupabase() } catch (err) { return res.status(500).json({ ok: false, error: msg(err) }) }

  const [snap] = await Promise.allSettled([refreshMarketSnapshot(sb)])
  const out: Record<string, unknown> = {}
  if (snap.status === 'fulfilled') {
    const { snapshot, errors } = snap.value
    console.log('[cron] market snapshot', { as_of: snapshot.as_of, spx: snapshot.spx_close, source: snapshot.source })
    out.snapshot = snapshot
    out.sourceErrors = errors
  } else {
    console.error('[cron] market snapshot failed:', msg(snap.reason))
    out.error = msg(snap.reason)
  }
  const ok = snap.status === 'fulfilled'
  return res.status(ok ? 200 : 500).json({ ok, ...out })
}
