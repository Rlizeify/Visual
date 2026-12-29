import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { User, AuthError } from '@supabase/supabase-js'
import { signOutHere, supabase } from '../lib/supabase'

interface AuthContextType {
  user: User | null
  loading: boolean
  signUp: (email: string, password: string, username: string) => Promise<{ error: AuthError | null }>
  signIn: (identifier: string, password: string, isUsername?: boolean) => Promise<{ error: AuthError | null }>
  signInWithSpotify: () => Promise<{ error: AuthError | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Fires once with the stored session (INITIAL_SESSION), then on every
    // change. Supabase also repeats SIGNED_IN each time the tab regains
    // focus: keep the old object then, or every effect that depends on
    // `user` would run again mid-use.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null
      setUser(prev => (prev && next && prev.id === next.id && prev.updated_at === next.updated_at ? prev : next))
      setLoading(false)
      // A sign-in link leaves its tokens (or a bare `#`) in the address
      // bar. They have been read by now.
      const { hash, pathname, search } = window.location
      if (hash === '#' || /(access|refresh|provider)_token=/.test(hash)) window.history.replaceState(null, '', pathname + search)
    })

    return () => subscription.unsubscribe()
  }, [])

  const signUp = async (email: string, password: string, username: string) => {
    // The signup trigger (handle_new_user) copies the username to the profile.
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { username } } })
    return { error }
  }

  const signIn = async (identifier: string, password: string, isUsername = false) => {
    // Username sign-in goes through a single server endpoint that does
    // both the username→email resolution and the password check, so the
    // client never sees the email and a probing attacker can't enumerate
    // usernames (every failure returns the same "Invalid credentials").
    if (isUsername) {
      try {
        const res = await fetch('/api/auth?action=signin-username', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: identifier.toLowerCase(), password }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.access_token || !data.refresh_token) {
          return { error: { message: data.error || 'Invalid credentials', name: 'AuthError', status: res.status || 401 } as AuthError }
        }
        const { error } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        })
        return { error }
      } catch {
        return { error: { message: 'Could not reach sign-in service', name: 'AuthError', status: 500 } as AuthError }
      }
    }

    const { error } = await supabase.auth.signInWithPassword({ email: identifier, password })
    return { error }
  }

  const signInWithSpotify = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'spotify',
      options: {
        redirectTo: window.location.origin + '/callback',
        scopes: [
          'user-read-email',
          'user-read-private',
          'playlist-read-private',
          'playlist-read-collaborative',
          'user-read-playback-state',
          'user-modify-playback-state',
          'user-read-currently-playing',
        ].join(' '),
      },
    })
    return { error }
  }

  const signOut = async () => {
    await signOutHere()
    setUser(null) // offline, Supabase sends no event
  }

  return (
    <AuthContext.Provider value={{ user, loading, signUp, signIn, signInWithSpotify, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
