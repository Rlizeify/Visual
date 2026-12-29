// Supabase clients for the API. Both throw when the env is missing; the
// dispatchers (index.ts, cron.ts) log that and answer with a plain 500.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

function client(keyName: 'SUPABASE_SERVICE_ROLE_KEY' | 'SUPABASE_ANON_KEY'): SupabaseClient {
  const url = process.env.SUPABASE_URL
  const key = process.env[keyName]
  if (!url || !key) throw new Error(`SUPABASE_URL or ${keyName} missing — set them in Vercel env`)
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

let _service: SupabaseClient | null = null

/** Service role: bypasses RLS. Reused while the function instance is warm. */
export function service(): SupabaseClient {
  return (_service ??= client('SUPABASE_SERVICE_ROLE_KEY'))
}

/** Public key. A new client each time: it takes on the user who signs in. */
export function anon(): SupabaseClient {
  return client('SUPABASE_ANON_KEY')
}
