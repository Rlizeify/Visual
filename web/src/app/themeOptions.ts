// What the user can pick: accent, positive / negative signal colors, font.
// Data only, so tests and the pre-paint check can import it.
//
// To add a pick: a list and a PREFS entry here, a nullable column on
// profiles (SELECT_COLS in ProfileContext), its <html data-…> block in
// tokens.css, a line in index.html's pre-paint script, and a picker.

export const ACCENTS = ['red', 'teal', 'purple'] as const
export const SIGNALS = ['green', 'gold', 'amber', 'orange', 'coral', 'sky'] as const
export const FONTS = ['gothic', 'hitmarker'] as const
const SIGNAL_CHOICES = ['auto', ...SIGNALS] as const

export type Accent = typeof ACCENTS[number]
export type Signal = typeof SIGNALS[number]
export type SignalKind = 'pos' | 'neg'
type SignalChoice = typeof SIGNAL_CHOICES[number]
type Font = typeof FONTS[number]

export const ACCENT_LABELS: Record<Accent, string> = { red: 'Red', teal: 'Teal', purple: 'Purple' }
export const SIGNAL_LABELS: Record<Signal, string> = {
  green: 'Green', gold: 'Gold', amber: 'Amber', orange: 'Orange', coral: 'Coral', sky: 'Sky',
}
export const FONT_LABELS: Record<Font, string> = { gothic: 'Gothic', hitmarker: 'Hitmarker' }

/** What 'auto' means per accent. Mirrors tokens.css. */
export const DEFAULT_SIGNALS: Record<Accent, Record<SignalKind, Signal>> = {
  red: { pos: 'green', neg: 'amber' },
  teal: { pos: 'gold', neg: 'coral' },
  purple: { pos: 'green', neg: 'orange' },
}

/** Profile values written before the accent migration were hex. Same
 *  mapping as 20261103000003_accent_enum.sql: purple stays purple,
 *  everything else (incl. the old teal default) becomes red. */
export function normalizeAccent(v: string | null | undefined): Accent | null {
  if (!v) return null
  if ((ACCENTS as readonly string[]).includes(v)) return v as Accent
  return v.trim().toLowerCase() === '#a855f7' ? 'purple' : 'red'
}

export interface ThemePrefs { accent: Accent; pos: SignalChoice; neg: SignalChoice; font: Font }
export type PrefKey = keyof ThemePrefs

interface PrefDef<K extends PrefKey> {
  /** localStorage key, read pre-paint by index.html. */
  storage: string
  /** profiles column; NULL there = never set. */
  column: 'accent_color' | 'signal_pos' | 'signal_neg' | 'ui_font'
  values: readonly ThemePrefs[K][]
  fallback: ThemePrefs[K]
}

/** The key is also the <html data-…> name ('auto' = no attribute). */
export const PREFS: { [K in PrefKey]: PrefDef<K> } = {
  accent: { storage: 'mheu_accent', column: 'accent_color', values: ACCENTS, fallback: 'red' },
  pos: { storage: 'mheu_pos', column: 'signal_pos', values: SIGNAL_CHOICES, fallback: 'auto' },
  neg: { storage: 'mheu_neg', column: 'signal_neg', values: SIGNAL_CHOICES, fallback: 'auto' },
  font: { storage: 'mheu_font', column: 'ui_font', values: FONTS, fallback: 'gothic' },
}
export const PREF_KEYS = Object.keys(PREFS) as PrefKey[]

/** A stored value if it is still a valid choice, else null. */
export function parsePref<K extends PrefKey>(key: K, v: string | null | undefined): ThemePrefs[K] | null {
  const value = key === 'accent' ? normalizeAccent(v) : v
  return (PREFS[key].values as readonly unknown[]).includes(value) ? value as ThemePrefs[K] : null
}
