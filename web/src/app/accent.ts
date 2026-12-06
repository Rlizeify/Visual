// Accent toggle: red (default) / teal / purple. A fixed list — there is
// no custom hex and no admin palette.
//
// Storage:
//   - Everyone: localStorage `mheu_accent` (also read by the pre-paint
//     script in index.html, so a reload never flashes the wrong color).
//   - Signed in: profiles.accent_color. On sign-in the profile value
//     wins; if the profile has none, the device value is pushed up.
//
// The DOM side is just <html data-accent="…">; tokens.css does the rest.
//
// Signals: a positive / negative color pair that goes with the accent
// (--pos / --neg, and site-wide --success / --danger). 'auto' = the
// accent's default pair; any other value pins a color. Same storage
// pattern: localStorage `mheu_pos` / `mheu_neg` (pre-paint too) and
// profiles.signal_pos / signal_neg. <html data-pos / data-neg>.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'

export const ACCENTS = ['red', 'teal', 'purple'] as const
type Accent = typeof ACCENTS[number]
const DEFAULT_ACCENT: Accent = 'red'
export const ACCENT_LABELS: Record<Accent, string> = { red: 'Red', teal: 'Teal', purple: 'Purple' }

const STORAGE_KEY = 'mheu_accent'

function isAccent(v: unknown): v is Accent {
  return typeof v === 'string' && (ACCENTS as readonly string[]).includes(v)
}

/** Profile values written before the accent migration were hex. Same
 *  mapping as 20261103000003_accent_enum.sql: purple stays purple,
 *  everything else (incl. the old teal default) becomes red. */
export function normalizeAccent(v: string | null | undefined): Accent | null {
  if (!v) return null
  if (isAccent(v)) return v
  return v.trim().toLowerCase() === '#a855f7' ? 'purple' : 'red'
}

function readStored(): Accent {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return isAccent(v) ? v : DEFAULT_ACCENT
  } catch {
    return DEFAULT_ACCENT
  }
}

let current: Accent = typeof window === 'undefined' ? DEFAULT_ACCENT : readStored()
const listeners = new Set<() => void>()

function apply(a: Accent) {
  current = a
  document.documentElement.dataset.accent = a
  try { localStorage.setItem(STORAGE_KEY, a) } catch { /* private mode */ }
  listeners.forEach(l => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export const SIGNALS = ['green', 'gold', 'amber', 'orange', 'coral', 'sky'] as const
export type Signal = typeof SIGNALS[number]
export type SignalChoice = Signal | 'auto'
export type SignalKind = 'pos' | 'neg'
export const SIGNAL_LABELS: Record<Signal, string> = {
  green: 'Green', gold: 'Gold', amber: 'Amber', orange: 'Orange', coral: 'Coral', sky: 'Sky',
}
/** Mirrors the per-accent defaults in tokens.css. */
export const DEFAULT_SIGNALS: Record<Accent, Record<SignalKind, Signal>> = {
  red: { pos: 'green', neg: 'amber' },
  teal: { pos: 'gold', neg: 'coral' },
  purple: { pos: 'green', neg: 'orange' },
}
const SIGNAL_KEYS: Record<SignalKind, string> = { pos: 'mheu_pos', neg: 'mheu_neg' }
const SIGNAL_COLS = { pos: 'signal_pos', neg: 'signal_neg' } as const

export function isSignalChoice(v: unknown): v is SignalChoice {
  return v === 'auto' || (typeof v === 'string' && (SIGNALS as readonly string[]).includes(v))
}

function readSignal(k: SignalKind): SignalChoice {
  try {
    const v = localStorage.getItem(SIGNAL_KEYS[k])
    return isSignalChoice(v) ? v : 'auto'
  } catch {
    return 'auto'
  }
}

let signals: Record<SignalKind, SignalChoice> = typeof window === 'undefined'
  ? { pos: 'auto', neg: 'auto' }
  : { pos: readSignal('pos'), neg: readSignal('neg') }

function applySignal(k: SignalKind, v: SignalChoice) {
  signals = { ...signals, [k]: v }
  const ds = document.documentElement.dataset
  if (v === 'auto') delete ds[k]; else ds[k] = v
  try { localStorage.setItem(SIGNAL_KEYS[k], v) } catch { /* private mode */ }
  listeners.forEach(l => l())
}

/** The pos/neg picks ('auto' = follow the accent) and setters. */
export function useSignals(): {
  signals: Record<SignalKind, SignalChoice>
  setSignal: (k: SignalKind, v: SignalChoice) => void
} {
  const value = useSyncExternalStore(subscribe, () => signals, () => signals)
  const { user } = useAuth()
  const { patchProfile } = useProfile()

  const setSignal = useCallback((k: SignalKind, v: SignalChoice) => {
    applySignal(k, v)
    if (!user) return
    const col = SIGNAL_COLS[k]
    patchProfile({ [col]: v })
    supabase.from('profiles').update({ [col]: v }).eq('id', user.id)
      .then(({ error }) => { if (error) console.warn('[signal] save failed:', error.message) })
  }, [user, patchProfile])

  return { signals: value, setSignal }
}

export function useAccent(): { accent: Accent; setAccent: (a: Accent) => void } {
  const accent = useSyncExternalStore(subscribe, () => current, () => DEFAULT_ACCENT)
  const { user } = useAuth()
  const { patchProfile } = useProfile()

  const setAccent = useCallback((a: Accent) => {
    apply(a)
    if (!user) return
    patchProfile({ accent_color: a })
    supabase.from('profiles').update({ accent_color: a }).eq('id', user.id)
      .then(({ error }) => { if (error) console.warn('[accent] save failed:', error.message) })
  }, [user, patchProfile])

  return { accent, setAccent }
}

/** Mounted once in the shell: reconciles device and account on sign-in. */
export function useAccentSync(): void {
  const { user } = useAuth()
  const { profile, patchProfile } = useProfile()

  // Signals: a profile value wins; an unset (NULL) column gets the device's.
  useEffect(() => {
    if (!user || !profile || profile.id !== user.id) return
    for (const k of ['pos', 'neg'] as const) {
      const col = SIGNAL_COLS[k]
      const fromProfile = profile[col]
      if (isSignalChoice(fromProfile)) {
        if (fromProfile !== signals[k]) applySignal(k, fromProfile)
        continue
      }
      const local = signals[k]
      patchProfile({ [col]: local })
      supabase.from('profiles').update({ [col]: local }).eq('id', user.id)
        .then(({ error }) => { if (error) console.warn('[signal] push failed:', error.message) })
    }
  }, [user, profile, patchProfile])

  useEffect(() => {
    if (!user || !profile || profile.id !== user.id) return
    const fromProfile = normalizeAccent(profile.accent_color)
    if (fromProfile) {
      if (fromProfile !== current) apply(fromProfile)
      return
    }
    const local = current
    patchProfile({ accent_color: local })
    supabase.from('profiles').update({ accent_color: local }).eq('id', user.id)
      .then(({ error }) => { if (error) console.warn('[accent] push failed:', error.message) })
  }, [user, profile, patchProfile])
}
