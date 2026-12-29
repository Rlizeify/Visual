import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

/** Signs out, even offline: Supabase keeps the session when its server
 *  can't be reached, so then the stored copy is dropped by hand. */
export async function signOutHere(): Promise<void> {
  const timeout = new Promise<{ error: unknown }>(r => setTimeout(r, 4000, { error: 'timeout' }))
  const { error } = await Promise.race([supabase.auth.signOut(), timeout]).catch(e => ({ error: e }))
  if (!error) return
  try {
    for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k)
  } catch { /* private mode */ }
}
