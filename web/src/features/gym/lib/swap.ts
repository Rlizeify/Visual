// Pure helpers for the per-lift swap sheet. No fetching here.

import type { SwapOption } from './api'
import { dayNum } from './format'

export interface SwapGroups { same: SwapOption[]; other: SwapOption[] }

/** Same position first, then the rest; the showing lift is dropped.
 *  Keeps the RPC's rank order: never re-sorts. */
export function groupSwapOptions(options: readonly SwapOption[]): SwapGroups {
  const same: SwapOption[] = []
  const other: SwapOption[] = []
  for (const o of options) {
    if (o.is_showing) continue
    ;(o.same_position ? same : other).push(o)
  }
  return { same, other }
}

/** Swaps are allowed from yesterday through 14 days out. `today` is the
 *  page's Eastern calendar day from SQL (gym_today.today), never a UTC
 *  ISO date from the browser. */
export function isSwappableDate(date: string, today: string | undefined | null): boolean {
  if (!today) return false
  const diff = dayNum(date) - dayNum(today)
  return diff >= -1 && diff <= 14
}

/** "8–12 reps", "10 reps", or null. */
export function repRange(low: number | null | undefined, high: number | null | undefined): string | null {
  if (low == null && high == null) return null
  if (low == null || high == null || low === high) return `${low ?? high} reps`
  return `${low}–${high} reps`
}

export const OUT_OF_RANGE = 'Swaps only work on lift days from yesterday to 2 weeks out'

export function swapErrorMessage(e: unknown): string {
  // RpcError (api.ts) carries the SQLSTATE as `code`.
  if (e instanceof Error && (e as Error & { code?: unknown }).code === '22023') return e.message.trim() || OUT_OF_RANGE
  return e instanceof Error && e.message ? e.message : 'Request failed'
}
