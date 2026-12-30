// Shared by the hand-drawn charts (gym LineChart, investing WhatIfChart).

import { useEffect, useState, type RefObject } from 'react'

/** A round step that splits `range` into about `target` parts. */
export function niceStep(range: number, target = 4): number {
  const raw = range / target || 1
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw) ?? raw
}

/** The box's width in CSS pixels, so text and strokes keep their size at
 *  every screen width. */
export function useBoxWidth(ref: RefObject<HTMLElement>, { initial, min }: { initial: number; min: number }): number {
  const [w, setW] = useState(initial)
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setW(Math.max(min, Math.round(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref, min])
  return w
}
