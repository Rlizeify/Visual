import { describe, it, expect } from 'vitest'
import { shouldDismiss, dragOffset, releaseVelocity, MAX_LIFT } from './swipeToDismiss'

describe('shouldDismiss', () => {
  const h = 600
  it('dismisses past 25% of the height', () => {
    expect(shouldDismiss(151, 0, h)).toBe(true)
    expect(shouldDismiss(150, 0, h)).toBe(false)
  })
  it('dismisses on a fast downward flick even when short', () => {
    expect(shouldDismiss(40, 0.6, h)).toBe(true)
    expect(shouldDismiss(40, 0.5, h)).toBe(false)
  })
  it('springs back on a slow short drag', () => {
    expect(shouldDismiss(60, 0.1, h)).toBe(false)
  })
  it('never dismisses at or above rest, whatever the speed', () => {
    expect(shouldDismiss(0, 2, h)).toBe(false)
    expect(shouldDismiss(-20, 2, h)).toBe(false)
  })
  it('ignores an upward flick at the end of a long drag only by distance', () => {
    expect(shouldDismiss(400, -1, h)).toBe(true)
    expect(shouldDismiss(100, -1, h)).toBe(false)
  })
})

describe('dragOffset', () => {
  it('follows 1:1 downward', () => {
    expect(dragOffset(0)).toBe(0)
    expect(dragOffset(123)).toBe(123)
  })
  it('resists upward and never passes the clamp', () => {
    const small = dragOffset(-10)
    expect(small).toBeLessThan(0)
    expect(small).toBeGreaterThan(-10)
    expect(dragOffset(-100)).toBeLessThan(small)
    expect(dragOffset(-100000)).toBeGreaterThanOrEqual(-MAX_LIFT)
  })
})

describe('releaseVelocity', () => {
  it('measures px/ms over the recent window only', () => {
    const s = [{ t: 0, y: 0 }, { t: 480, y: 10 }, { t: 540, y: 30 }, { t: 580, y: 70 }]
    expect(releaseVelocity(s)).toBeCloseTo(1, 5)
  })
  it('is 0 with too few samples or no time', () => {
    expect(releaseVelocity([{ t: 0, y: 0 }])).toBe(0)
    expect(releaseVelocity([{ t: 5, y: 0 }, { t: 5, y: 9 }])).toBe(0)
  })
  it('is negative when moving up', () => {
    expect(releaseVelocity([{ t: 0, y: 100 }, { t: 50, y: 50 }])).toBeLessThan(0)
  })
})
