// Display font: gothic (default) or hitmarker. Same pattern as accent.ts:
// localStorage `mheu_font` (read pre-paint by index.html), and
// profiles.ui_font when signed in — the profile wins on sign-in, an unset
// profile gets the device value. The DOM side is <html data-font="…">;
// tokens.css maps it to --font-display, --caps and --track.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useProfile } from '../context/ProfileContext'

export const FONTS = ['gothic', 'hitmarker'] as const
export type Font = typeof FONTS[number]
export const FONT_LABELS: Record<Font, string> = { gothic: 'Gothic', hitmarker: 'Hitmarker' }

const DEFAULT_FONT: Font = 'gothic'
const STORAGE_KEY = 'mheu_font'

export function isFont(v: unknown): v is Font {
  return typeof v === 'string' && (FONTS as readonly string[]).includes(v)
}

function readStored(): Font {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return isFont(v) ? v : DEFAULT_FONT
  } catch {
    return DEFAULT_FONT
  }
}

let current: Font = typeof window === 'undefined' ? DEFAULT_FONT : readStored()
const listeners = new Set<() => void>()

function apply(f: Font) {
  current = f
  document.documentElement.dataset.font = f
  try { localStorage.setItem(STORAGE_KEY, f) } catch { /* private mode */ }
  listeners.forEach(l => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export function useFont(): { font: Font; setFont: (f: Font) => void } {
  const font = useSyncExternalStore(subscribe, () => current, () => DEFAULT_FONT)
  const { user } = useAuth()
  const { patchProfile } = useProfile()

  const setFont = useCallback((f: Font) => {
    apply(f)
    if (!user) return
    patchProfile({ ui_font: f })
    supabase.from('profiles').update({ ui_font: f }).eq('id', user.id)
      .then(({ error }) => { if (error) console.warn('[font] save failed:', error.message) })
  }, [user, patchProfile])

  return { font, setFont }
}

/** Mounted once in the shell: reconciles device and account on sign-in. */
export function useFontSync(): void {
  const { user } = useAuth()
  const { profile, patchProfile } = useProfile()

  useEffect(() => {
    if (!user || !profile || profile.id !== user.id) return
    if (isFont(profile.ui_font)) {
      if (profile.ui_font !== current) apply(profile.ui_font)
      return
    }
    const local = current
    patchProfile({ ui_font: local })
    supabase.from('profiles').update({ ui_font: local }).eq('id', user.id)
      .then(({ error }) => { if (error) console.warn('[font] push failed:', error.message) })
  }, [user, profile, patchProfile])
}
