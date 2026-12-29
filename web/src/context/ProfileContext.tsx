// The signed-in user's profile row and feature grants, fetched once per
// user and shared, so pages don't each query them.
//
// Writers (avatar upload, theme picks) call patchProfile() with what they
// saved, so everyone sees it without a refetch.

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { supabase } from '../lib/supabase'

interface Profile {
  id: string
  username: string | null
  avatar_url: string | null
  /** Theme picks (app/themeOptions.ts); NULL = never set. */
  accent_color: string | null
  signal_pos: string | null
  signal_neg: string | null
  ui_font: string | null
  /** UI gate only; /api/admin/* re-checks server-side. */
  is_admin: boolean | null
}

interface ProfileContextValue {
  /** The signed-in user's row; null for guests, while loading, or on error. */
  profile: Profile | null
  /** Feature keys granted to this user (public.feature_access). UI gate
   *  only: RLS has_feature() enforces on the data. */
  features: ReadonlySet<string>
  /** Couldn't load. (The Supabase client has retried for ~7 s by then.) */
  failed: boolean
  retry: () => void
  patchProfile: (patch: Partial<Profile>) => void
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined)

const SELECT_COLS = 'id, username, avatar_url, accent_color, signal_pos, signal_neg, ui_font, is_admin'
/** After a failure, keep trying this often while the page says so. */
const RETRY_MS = 8000
const NO_FEATURES: ReadonlySet<string> = new Set()

interface Loaded { profile: Profile; features: ReadonlySet<string> }

async function load(userId: string): Promise<Loaded> {
  const [row, grants] = await Promise.all([
    supabase.from('profiles').select(SELECT_COLS).eq('id', userId).single(),
    supabase.from('feature_access').select('feature').eq('user_id', userId),
  ])
  if (row.error) throw row.error
  if (grants.error) throw grants.error
  return { profile: row.data as Profile, features: new Set(grants.data.map(g => g.feature as string)) }
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    setFailed(false)
    if (!userId) { setLoaded(null); return }
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const attempt = () => {
      load(userId).then(
        r => { if (live) { setLoaded(r); setFailed(false) } },
        err => {
          if (!live) return
          console.warn('[profile] load failed:', err?.message ?? err)
          setFailed(true)
          timer = setTimeout(attempt, RETRY_MS)
        },
      )
    }
    attempt()
    return () => { live = false; clearTimeout(timer) }
  }, [userId, round])

  const retry = useCallback(() => setRound(r => r + 1), [])

  // Back online: don't wait for the next round.
  useEffect(() => {
    if (!failed) return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [failed, retry])

  const patchProfile = useCallback((patch: Partial<Profile>) => {
    setLoaded(l => (l ? { ...l, profile: { ...l.profile, ...patch } } : l))
  }, [])

  // Never hand one user's row to the next while it loads.
  const mine = loaded && loaded.profile.id === userId ? loaded : null
  return (
    <ProfileContext.Provider value={{
      profile: mine?.profile ?? null, features: mine?.features ?? NO_FEATURES, failed, retry, patchProfile,
    }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>')
  return ctx
}
