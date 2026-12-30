// Cron dispatcher: /api/cron?job=<name>, scheduled in vercel.json. Vercel
// sends Authorization: Bearer ${CRON_SECRET}. The check lives here, so the
// jobs can assume the request is authorized.

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { run, type Handler } from './_http.js'
import { handler as marketSnapshot } from './_handlers/cron/market-snapshot.js'
import { handler as keepalive } from './_handlers/cron/keepalive.js'

const JOBS: Record<string, Handler> = { keepalive, 'market-snapshot': marketSnapshot }

export default function handler(req: VercelRequest, res: VercelResponse) {
  // No secret set in production means nobody gets in, not everybody.
  const secret = process.env.CRON_SECRET
  if (process.env.NODE_ENV === 'production' && (!secret || req.headers.authorization !== `Bearer ${secret}`)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }
  const job = String(req.query.job ?? '')
  if (!Object.hasOwn(JOBS, job)) return res.status(404).json({ error: 'Unknown job' })
  return run(`cron ${job}`, JOBS[job], req, res)
}
