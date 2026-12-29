// Unified API dispatcher: one Vercel function (the Hobby plan has a limit)
// for every route. vercel.json rewrites /api/<path> here with ?_route=.
//
// `_route` rather than `action`, which handlers use for their own
// sub-routes. Auth lives in each handler, never here: some GETs are public.

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { run, type Handler } from './_http.js'
import { handler as auth } from './_handlers/auth.js'
import { handler as health } from './_handlers/health.js'
import { handler as marketSnapshot } from './_handlers/market-snapshot.js'
import { handler as adminUsers } from './_handlers/admin/users.js'
import { handler as adminPresets } from './_handlers/admin/presets.js'

const ROUTES: Record<string, Handler> = {
  auth,
  health,
  'market-snapshot': marketSnapshot,
  'admin.users': adminUsers,
  'admin.presets': adminPresets,
}

export default function handler(req: VercelRequest, res: VercelResponse) {
  const route = String(req.query._route ?? '')
  if (!Object.hasOwn(ROUTES, route)) return res.status(404).json({ error: 'Unknown route' })
  return run(route, ROUTES[route], req, res)
}
