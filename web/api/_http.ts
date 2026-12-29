import type { VercelRequest, VercelResponse } from '@vercel/node'

export type Handler = (req: VercelRequest, res: VercelResponse) => unknown

export function methodNotAllowed(res: VercelResponse, allowed: string[]) {
  res.setHeader('Allow', allowed.join(', '))
  return res.status(405).json({ error: 'Method not allowed' })
}

/** Runs a handler. Anything it throws is logged here and answered with a
 *  message that gives nothing away: database and config errors name
 *  tables and settings. */
export async function run(name: string, handler: Handler, req: VercelRequest, res: VercelResponse) {
  try {
    return await handler(req, res)
  } catch (err) {
    console.error(`[${name}]`, err)
    if (!res.headersSent) return res.status(500).json({ error: 'Something went wrong. Try again in a minute.' })
  }
}

/** For Supabase results: `const rows = must(await sb.from(…).select(…))`. */
export function must<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message)
  if (r.data === null || r.data === undefined) throw new Error('query returned nothing')
  return r.data
}
