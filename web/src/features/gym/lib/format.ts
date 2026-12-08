// Display helpers. Dates from SQL are already America/New_York calendar
// days ('YYYY-MM-DD'); format them as UTC so the browser can't shift them.

const TZ = 'America/New_York'

export function dayNum(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

export function isoFromDay(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10)
}

export function addDays(iso: string, days: number): string {
  return isoFromDay(dayNum(iso) + days)
}

function asUtc(iso: string): Date {
  return new Date(dayNum(iso) * 86_400_000)
}

/** "Sun, Dec 6" */
export function shortDay(iso: string): string {
  return asUtc(iso).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
}

/** "Sunday, December 6" */
export function longDay(iso: string): string {
  return asUtc(iso).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' })
}

/** "Dec 6" or "Dec 6, 2025" when not this year. */
export function monthDay(iso: string, thisYear?: number): string {
  const d = asUtc(iso)
  const withYear = thisYear !== undefined && d.getUTCFullYear() !== thisYear
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) })
}

/** "5:13 AM" (Eastern) from a timestamp. */
export function stampTime(ts: string | null | undefined): string {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
}

export function num(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '–'
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function signedPct(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return '–'
  const v = Number(n)
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%`
}

export function cap(s: string | null | undefined): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}
