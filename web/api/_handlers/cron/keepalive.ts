// Daily (vercel.json): one read and one write, because Supabase's free tier
// pauses a project after 7 idle days. Fails with a 500, so a broken
// keepalive shows in Vercel's cron logs.

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { service } from '../../_db.js'

export async function handler(_req: VercelRequest, res: VercelResponse) {
  const sb = service()
  const { data: row, error: readErr } = await sb.from('keepalive').select('ping_count').eq('id', 1).maybeSingle()
  if (readErr) throw new Error(`keepalive read: ${readErr.message}`)
  const beat = { id: 1, last_pinged_at: new Date().toISOString(), ping_count: (row?.ping_count ?? 0) + 1 }
  const { error: writeErr } = await sb.from('keepalive').upsert(beat, { onConflict: 'id' })
  if (writeErr) throw new Error(`keepalive write: ${writeErr.message}`)
  return res.status(200).json({ ok: true, ...beat })
}
