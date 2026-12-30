import { describe, it, expect } from 'vitest'
import { avgChangePct, clampView, dropAvgInGaps, goalLabel, nextChangeWeeks, presetView, splitAtGaps, zoomView } from './weightChart'
import { dayNum } from './format'

const today = '2026-12-13'

describe('presetView', () => {
  it('starts at the first weigh-in in range and ends today', () => {
    // 4W range starts Nov 15; data begins Dec 2 (day 18 of the range).
    expect(presetView(['2026-10-01', '2026-12-02', '2026-12-10'], today, 28)).toEqual({ x0: dayNum('2026-12-02'), x1: dayNum(today) })
  })
  it('a single weigh-in in range', () => {
    expect(presetView(['2026-12-12'], today, 7)).toEqual({ x0: dayNum('2026-12-12'), x1: dayNum(today) })
  })
  it('null when the range has none; All takes everything', () => {
    expect(presetView(['2026-10-01'], today, 7)).toBeNull()
    expect(presetView(['2025-01-01', '2026-12-01'], today, Infinity)?.x0).toBe(dayNum('2025-01-01'))
  })
})

describe('gaps', () => {
  const w = ['2026-11-01', '2026-11-03', '2026-11-20', '2026-11-22']
  const avg = ['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-10', '2026-11-20', '2026-11-22'].map((d, i) => ({ d, y: 180 + i }))
  it('drops average points inside a >7-day weigh-in gap', () => {
    expect(dropAvgInGaps(avg, w).map(p => p.d)).toEqual(['2026-11-01', '2026-11-03', '2026-11-20', '2026-11-22'])
  })
  it('splits the line at the gap', () => {
    expect(splitAtGaps(dropAvgInGaps(avg, w)).map(s => s.map(p => p.d))).toEqual([['2026-11-01', '2026-11-03'], ['2026-11-20', '2026-11-22']])
  })
  it('keeps a 7-day gap joined', () => {
    expect(splitAtGaps([{ d: '2026-11-01' }, { d: '2026-11-08' }])).toHaveLength(1)
  })
})

describe('zoom', () => {
  const min = 0, max = 100
  it('clamps to the data and to 7 days', () => {
    expect(clampView({ x0: 50, x1: 52 }, min, max)).toEqual({ x0: 50, x1: 57 })
    expect(clampView({ x0: -10, x1: 20 }, min, max)).toEqual({ x0: 0, x1: 30 })
    expect(clampView({ x0: 90, x1: 120 }, min, max)).toEqual({ x0: 70, x1: 100 })
    expect(clampView({ x0: -50, x1: 500 }, min, max)).toEqual({ x0: 0, x1: 100 })
  })
  it('less than 7 days of data: the whole of it', () => {
    expect(clampView({ x0: 3, x1: 4 }, 0, 5)).toEqual({ x0: 0, x1: 5 })
  })
  it('pinch keeps the anchor day under the fingers', () => {
    const v = zoomView({ x0: 0, x1: 100 }, 0.5, 0.5)
    expect(v).toEqual({ x0: 25, x1: 75 })
  })
})

describe('change stat', () => {
  const avg = [{ d: '2026-11-15', y: 180 }, { d: '2026-11-29', y: 181.8 }, { d: '2026-12-13', y: 183.618 }]
  it('compares the latest average with N weeks earlier', () => {
    expect(avgChangePct(avg, 2)).toBeCloseTo(1, 5)
    expect(avgChangePct(avg, 4)).toBeCloseTo(2.01, 5)
  })
  it('null when nothing is near N weeks back', () => {
    expect(avgChangePct([{ d: '2026-12-13', y: 180 }], 2)).toBeNull()
  })
  it('goal scales with the window; cycle wraps', () => {
    expect(goalLabel(0.25, 0.5)).toBe('+0.25 to +0.5%')
    expect(goalLabel(0.25, 0.5, 2)).toBe('+0.5 to +1.0%')
    expect(goalLabel(-1, -0.5)).toBe('−1 to −0.5%')
    expect(goalLabel(-0.25, 0.25, 4)).toBe('−1.0 to +1.0%')
    expect(nextChangeWeeks(1)).toBe(2)
    expect(nextChangeWeeks(4)).toBe(1)
  })
})
