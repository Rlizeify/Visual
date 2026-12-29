// The user's theme picks (themeOptions.ts), one mechanism for all of them.
//
//   - Everyone: localStorage, also read by the pre-paint script in
//     index.html, so a reload never flashes the wrong look.
//   - Signed in: a profiles column. On sign-in the profile value wins; a
//     column that was never set gets the device value.
//
// The DOM side is just <html data-…>; tokens.css does the rest.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'
import { PREFS, PREF_KEYS, parsePref, type PrefKey, type ThemePrefs } from './themeOptions'

function read<K extends PrefKey>(key: K): ThemePrefs[K] {
  try {
    return parsePref(key, localStorage.getItem(PREFS[key].storage)) ?? PREFS[key].fallback
  } catch {
    return PREFS[key].fallback
  }
}

let prefs: ThemePrefs = { accent: read('accent'), pos: read('pos'), neg: read('neg'), font: read('font') }
const listeners = new Set<() => void>()

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

function apply<K extends PrefKey>(key: K, value: ThemePrefs[K]) {
  prefs = { ...prefs, [key]: value }
  const ds = document.documentElement.dataset
  if (value === 'auto') delete ds[key]; else ds[key] = value
  try { localStorage.setItem(PREFS[key].storage, value) } catch { /* private mode */ }
  listeners.forEach(l => l())
}

function save(userId: string, patch: Record<string, string>) {
  supabase.from('profiles').update(patch).eq('id', userId)
    .then(({ error }) => { if (error) console.warn('[theme] save failed:', error.message) })
}

/** One pick and its setter: `const [font, setFont] = useThemePref('font')`. */
export function useThemePref<K extends PrefKey>(key: K): [ThemePrefs[K], (v: ThemePrefs[K]) => void] {
  const value = useSyncExternalStore(subscribe, () => prefs[key])
  const { user } = useAuth()
  const { patchProfile } = useProfile()

  const set = useCallback((v: ThemePrefs[K]) => {
    apply(key, v)
    if (!user) return
    const patch = { [PREFS[key].column]: v }
    patchProfile(patch)
    save(user.id, patch)
  }, [key, user, patchProfile])

  return [value, set]
}

/** Mounted once in the shell: reconciles device and account on sign-in. */
export function useThemeSync(): void {
  const { user } = useAuth()
  const { profile, patchProfile } = useProfile()

  useEffect(() => {
    if (!user || !profile || profile.id !== user.id) return
    const unset: Record<string, string> = {}
    for (const key of PREF_KEYS) {
      const saved = parsePref(key, profile[PREFS[key].column])
      if (saved === null) unset[PREFS[key].column] = prefs[key]
      else if (saved !== prefs[key]) apply(key, saved)
    }
    if (!Object.keys(unset).length) return
    patchProfile(unset)
    save(user.id, unset)
  }, [user, profile, patchProfile])
}
