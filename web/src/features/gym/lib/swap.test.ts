import { describe, it, expect } from 'vitest'
import { groupSwapOptions, isSwappableDate, repRange, swapErrorMessage, OUT_OF_RANGE } from './swap'
import type { SwapOption } from './api'

class RpcError extends Error { constructor(m: string, public code: string) { super(m) } }

const opt = (exercise: string, rank: number, same: boolean, extra: Partial<SwapOption> = {}): SwapOption => ({
  exercise, rank, same_position: same, slot_position: null, is_default: false, is_showing: false,
  next_up: false, keeper: false, equipment: null, rep_low: null, rep_high: null, cues: null,
  last_date: null, last_sets: null, plateaued: false, days_since_pr: null, ...extra,
})

describe('groupSwapOptions', () => {
  it('splits by same_position and drops the showing row', () => {
    const g = groupSwapOptions([
      opt('Showing', 1, true, { is_showing: true, is_default: true }),
      opt('A', 2, true), opt('X', 3, false), opt('B', 4, true), opt('Y', 5, false),
    ])
    expect(g.same.map(o => o.exercise)).toEqual(['A', 'B'])
    expect(g.other.map(o => o.exercise)).toEqual(['X', 'Y'])
  })

  it('keeps the RPC order even when rank is out of order', () => {
    const g = groupSwapOptions([opt('C', 9, true), opt('A', 1, true), opt('B', 5, true)])
    expect(g.same.map(o => o.exercise)).toEqual(['C', 'A', 'B'])
  })

  it('keeps the default when it is not showing (swapped row)', () => {
    const g = groupSwapOptions([opt('Swap', 2, true, { is_showing: true }), opt('Default', 1, true, { is_default: true })])
    expect(g.same.map(o => o.exercise)).toEqual(['Default'])
  })

  it('returns empty groups for no options', () => {
    expect(groupSwapOptions([])).toEqual({ same: [], other: [] })
  })
})

describe('isSwappableDate', () => {
  const today = '2026-12-06'
  it('allows yesterday through 14 days out', () => {
    expect(isSwappableDate('2026-12-05', today)).toBe(true)
    expect(isSwappableDate(today, today)).toBe(true)
    expect(isSwappableDate('2026-12-20', today)).toBe(true)
  })
  it('rejects outside the window, across month/year ends', () => {
    expect(isSwappableDate('2026-12-04', today)).toBe(false)
    expect(isSwappableDate('2026-12-21', today)).toBe(false)
    expect(isSwappableDate('2027-01-01', '2026-12-31')).toBe(true)
    expect(isSwappableDate('2026-12-31', '2027-01-01')).toBe(true)
  })
  it('is false without a today', () => {
    expect(isSwappableDate(today, undefined)).toBe(false)
  })
})

describe('repRange', () => {
  it('formats ranges, single numbers and nulls', () => {
    expect(repRange(8, 12)).toBe('8–12 reps')
    expect(repRange(10, 10)).toBe('10 reps')
    expect(repRange(null, null)).toBeNull()
  })
})

describe('swapErrorMessage', () => {
  it('uses the DB message for 22023, or the fallback when empty', () => {
    expect(swapErrorMessage(new RpcError('date out of range', '22023'))).toBe('date out of range')
    expect(swapErrorMessage(new RpcError('', '22023'))).toBe(OUT_OF_RANGE)
    expect(swapErrorMessage(new RpcError('boom', 'P0001'))).toBe('boom')
  })
})
