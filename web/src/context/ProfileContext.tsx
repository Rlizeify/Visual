// Centralized profile row cache.
//
// Boot path previously fired one `profiles?select=...` query per
// consumer (accent, nav avatar/username). U13 audit caught 5+ duplicate queries
// on a single /m load. This context fetches the columns we actually
// need ONCE per auth-id change and exposes them to every consumer.
//
// Writers (avatar upload, accent picker) call
// `patchProfile()` to merge their successful write into the cached
// row so downstream consumers see the new value without refetching.
//
// Deliberately narrow column set: only the columns the BOOT PATH
// reads. On-demand surfaces like ProfileDropdown still fetch their
// own extra columns (display_name, etc.) — that fetch is gated on
// dropdown open and not in the boot critical path.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { supabase } from '../lib/supabase'
import { DEFAULT_FEATURES } from '../lib/features'

interface BootProfile {
  id: string
  username: string | null
  avatar_url: string | null
  /** 'red' | 'teal' | 'purple' (legacy rows may still hold a hex — see app/accent.ts). */
  accent_color: string | null
  /** Signal color picks: 'auto' | a SIGNALS name; NULL = never set (app/accent.ts). */
  signal_pos: string | null
  signal_neg: string | null
  /** Display font: a FONTS key; NULL = never set (app/font.ts). */
  ui_font: string | null
  /** UI gate only; /api/admin/* re-checks server-side. */
  is_admin: boolean | null
}

interface ProfileContextValue {
  profile: BootProfile | null
  /** Feature keys granted to this user (public.feature_access). UI gate
   *  only — RLS has_feature() enforces on the data. Empty until loaded. */
  features: ReadonlySet<string>
  loading: boolean
  /** Merge a successful local write into the cached row. No network. */
  patchProfile: (patch: Partial<BootProfile>) => void
  /** Force re-fetch (used after a write that couldn't optimistically patch). */
  refresh: () => Promise<void>
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined)

const SELECT_COLS = 'id, username, avatar_url, accent_color, signal_pos, signal_neg, ui_font, is_admin'

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [profile, setProfile] = useState<BootProfile | null>(null)
  const [features, setFeatures] = useState<ReadonlySet<string>>(new Set())
  const [loading, setLoading] = useState(false)
  // Track the user id whose profile is in `profile`. Guards against
  // stale writes if the auth user changes while a fetch is in flight.
  const lastFetchedFor = useRef<string | null>(null)

  const fetchProfile = useCallback(async (userId: string) => {
    setLoading(true)
    const [{ data, error }, grants] = await Promise.all([
      supabase.from('profiles').select(SELECT_COLS).eq('id', userId).maybeSingle(),
      supabase.from('feature_access').select('feature').eq('user_id', userId),
    ])
    if (lastFetchedFor.current !== userId) return // user changed mid-flight
    if (grants.error) {
      // Fall back to the defaults; RLS still guards every feature's data.
      console.warn('[profile] feature fetch failed:', grants.error.message)
      setFeatures(new Set(DEFAULT_FEATURES))
    } else {
      setFeatures(new Set(grants.data.map(g => g.feature as string)))
    }
    if (error) {
      console.warn('[profile] fetch failed:', error.message)
      setProfile(null)
    } else if (data) {
      setProfile(data as BootProfile)
    } else {
      setProfile(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!user) {
      lastFetchedFor.current = null
      setProfile(null)
      setFeatures(new Set())
      return
    }
    lastFetchedFor.current = user.id
    void fetchProfile(user.id)
  }, [user?.id, fetchProfile])

  const patchProfile = useCallback((patch: Partial<BootProfile>) => {
    setProfile(p => (p ? { ...p, ...patch } : p))
  }, [])

  const refresh = useCallback(async () => {
    if (!user) return
    await fetchProfile(user.id)
  }, [user, fetchProfile])

  return (
    <ProfileContext.Provider value={{ profile, features, loading, patchProfile, refresh }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>')
  return ctx
}
