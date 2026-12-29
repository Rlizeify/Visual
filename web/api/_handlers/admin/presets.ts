// Visualizer preset names. GET is public (the visualizer reads them);
// POST { original_name, display_name } and DELETE { original_name } are
// for admins.

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAdmin } from '../../_admin.js'
import { service } from '../../_db.js'
import { methodNotAllowed, must } from '../../_http.js'

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

export async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') {
    const presets = must(await service().from('visualizer_presets')
      .select('original_name, display_name, updated_at').order('display_name'))
    return res.status(200).json({ presets })
  }
  if (req.method !== 'POST' && req.method !== 'DELETE') return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])

  const admin = await requireAdmin(req, res)
  if (!admin) return
  // Not trimmed: it must match the preset's own name exactly.
  const original_name = req.body?.original_name
  if (typeof original_name !== 'string' || !original_name) return res.status(400).json({ error: 'Missing original_name' })
  const table = admin.supabase.from('visualizer_presets')

  if (req.method === 'DELETE') {
    const { error } = await table.delete().eq('original_name', original_name)
    if (error) throw new Error(error.message)
    return res.status(200).json({ ok: true })
  }
  const display_name = text(req.body?.display_name)
  if (!display_name) return res.status(400).json({ error: 'Missing display_name' })
  const { error } = await table.upsert(
    { original_name, display_name, updated_at: new Date().toISOString(), updated_by: admin.user.id },
    { onConflict: 'original_name' },
  )
  if (error) throw new Error(error.message)
  return res.status(200).json({ ok: true })
}
