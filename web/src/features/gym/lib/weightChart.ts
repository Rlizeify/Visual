// Pure helpers for the Body weight chart: preset ranges, the visible
// x-window (day numbers), gap handling for the 7-day average, and the
// tap-to-cycle change stat. No React here.

import { dayNum } from './format'

export const RANGES = [
  { key: '1w', label: '1W', days: 7 },
  { key: '2w', label: '2W', days: 14 },
  { key: '4w', label: '4W', days: 28 },
  { key: '3m', label: '3M', days: 91 },
  { key: '1y', label: '1Y', days: 365 },
  { key: 'all', label: 'All', days: Infinity },
] as const
export type RangeKey = (typeof RANGES)[number]['key']
export const DEFAULT_RANGE: RangeKey = '4w'
export const isRange = (k: unknown): k is RangeKey => RANGES.some(r => r.key === k)

/** Change-stat windows, in weeks. */
export const CHANGE_WEEKS = [1, 2, 4] as const
export type ChangeWeeks = (typeof CHANGE_WEEKS)[number]
export const isChangeWeeks = (n: unknown): n is ChangeWeeks => CHANGE_WEEKS.includes(n as ChangeWeeks)
export const nextChangeWeeks = (n: ChangeWeeks): ChangeWeeks => CHANGE_WEEKS[(CHANGE_WEEKS.indexOf(n) + 1) % CHANGE_WEEKS.length]

/** Visible x-window in day numbers (dayNum). */
export interface View { x0: number; x1: number }

export const GAP_DAYS = 7
export const MIN_SPAN = 7

/** A preset's window: from the first weigh-in on/after the range start
 *  (not the range start itself) to today. Null when the range has none. */
export function presetView(weighIns: readonly string[], today: string, days: number): View | null {
  const start = Number.isFinite(days) ? dayNum(today) - days : -Infinity
  const first = weighIns.map(dayNum).filter(n => n >= start).sort((a, b) => a - b)[0]
  return first === undefined ? null : { x0: first, x1: dayNum(today) }
}

/** Keep a window inside [min, max], at least `minSpan` wide (or the whole
 *  of [min, max] when that is shorter), keeping its width while it fits. */
export function clampView(v: View, min: number, max: number, minSpan = MIN_SPAN): View {
  const full = max - min
  if (full <= 0) return { x0: min, x1: max }
  const span = Math.min(full, Math.max(Math.min(minSpan, full), v.x1 - v.x0))
  let x0 = v.x0
  if (x0 < min) x0 = min
  if (x0 + span > max) x0 = max - span
  return { x0, x1: x0 + span }
}

/** Pinch: scale the window by `factor` (>1 = zoom out) keeping the day
 *  under `anchorFrac` (0..1 across the plot) at `nowFrac`. */
export function zoomView(v: View, factor: number, anchorFrac: number, nowFrac: number = anchorFrac): View {
  const span = v.x1 - v.x0
  const day = v.x0 + anchorFrac * span
  const next = span * factor
  const x0 = day - nowFrac * next
  return { x0, x1: x0 + next }
}

/** 7-day-average points that sit strictly inside a gap of more than
 *  GAP_DAYS between two weigh-ins are dropped (no line across the gap). */
export function dropAvgInGaps<T extends { d: string }>(avg: readonly T[], weighIns: readonly string[], gapDays = GAP_DAYS): T[] {
  const w = weighIns.map(dayNum).sort((a, b) => a - b)
  const gaps: [number, number][] = []
  for (let i = 1; i < w.length; i++) if (w[i] - w[i - 1] > gapDays) gaps.push([w[i - 1], w[i]])
  if (!gaps.length) return [...avg]
  return avg.filter(p => {
    const n = dayNum(p.d)
    return !gaps.some(([a, b]) => n > a && n < b)
  })
}

/** Split points (sorted by date) wherever two neighbours are more than
 *  `gapDays` apart. */
export function splitAtGaps<T extends { d: string }>(pts: readonly T[], gapDays = GAP_DAYS): T[][] {
  const out: T[][] = []
  let cur: T[] = []
  for (const p of pts) {
    if (cur.length && dayNum(p.d) - dayNum(cur[cur.length - 1].d) > gapDays) { out.push(cur); cur = [] }
    cur.push(p)
  }
  if (cur.length) out.push(cur)
  return out
}

/** % change of the 7-day average over `weeks`: the latest average vs the
 *  one closest to `weeks` earlier (within ±3 days). Null when there is none. */
export function avgChangePct(avg: readonly { d: string; y: number }[], weeks: number, tolerance = 3): number | null {
  if (!avg.length) return null
  const last = avg[avg.length - 1]
  const target = dayNum(last.d) - weeks * 7
  let best: { d: string; y: number } | null = null
  let bestDist = Infinity
  for (const p of avg) {
    const dist = Math.abs(dayNum(p.d) - target)
    if (dist <= tolerance && dist < bestDist) { best = p; bestDist = dist }
  }
  if (!best || !best.y) return null
  return (last.y / best.y - 1) * 100
}

/** "+0.25–0.5%" for a week; "+0.5–1.0%" for 2 weeks (goal scaled). */
export function goalLabel(lowPct: number, highPct: number, weeks: number): string {
  if (weeks === 1) return `+${lowPct}–${highPct}%`
  return `+${(lowPct * weeks).toFixed(1)}–${(highPct * weeks).toFixed(1)}%`
}

export const changeLabel = (weeks: number) => (weeks === 1 ? 'this week' : `${weeks} weeks`)

/** localStorage, never throwing (private mode, disabled storage). */
export function readPref(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
export function writePref(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* storage unavailable */ }
}
