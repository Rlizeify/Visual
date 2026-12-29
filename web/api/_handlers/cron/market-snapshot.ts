// Weekdays after the US close (vercel.json; 16:00 ET = 20:00/21:00 UTC).
// The page's own GET refreshes on demand when this one is stale.

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { service } from '../../_db.js'
import { refreshMarketSnapshot } from '../market-snapshot.js'

export async function handler(_req: VercelRequest, res: VercelResponse) {
  const { snapshot, errors } = await refreshMarketSnapshot(service())
  return res.status(200).json({ ok: true, snapshot, sourceErrors: errors })
}
