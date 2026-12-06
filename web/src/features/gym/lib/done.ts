// "Done" check-offs for today's lifts. Device-only on purpose (the phone
// at the gym is what matters): localStorage, one key per date, holding
// slot → exercise so a later swap in that slot reads as not done. Keys
// for days before today are dropped on load.

import { useCallback, useEffect, useState } from 'react'
import { dayNum } from './format'

const PREFIX = 'mheu_gym_done:'

/** sort_order (as string) → exercise name that was checked off. */
export type DoneMap = Readonly<Record<string, string>>

export interface DoneSlot { sort_order: number; exercise: string }

export function isDone(map: DoneMap, l: DoneSlot): boolean {
  return map[String(l.sort_order)] === l.exercise
}

export function toggleDone(map: DoneMap, l: DoneSlot): DoneMap {
  const k = String(l.sort_order)
  const next = { ...map }
  if (isDone(map, l)) delete next[k]
  else next[k] = l.exercise
  return next
}

/** Storage keys of ours for dates before `today` (YYYY-MM-DD, Eastern). */
export function staleDoneKeys(keys: readonly string[], today: string): string[] {
  const t = dayNum(today)
  return keys.filter(k => {
    if (!k.startsWith(PREFIX)) return false
    const d = k.slice(PREFIX.length)
    return !/^\d{4}-\d{2}-\d{2}$/.test(d) || dayNum(d) < t
  })
}

export function parseDone(raw: string | null): DoneMap {
  if (!raw) return {}
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string')) as DoneMap
  } catch {
    return {}
  }
}

/** Check-offs for `date`; prunes older days once `today` is known. */
export function useDoneLifts(date: string, today: string | undefined) {
  const key = PREFIX + date
  const [map, setMap] = useState<DoneMap>(() => {
    try { return parseDone(localStorage.getItem(key)) } catch { return {} }
  })

  useEffect(() => {
    try { setMap(parseDone(localStorage.getItem(key))) } catch { setMap({}) }
  }, [key])

  useEffect(() => {
    if (!today) return
    try {
      const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
      for (const k of staleDoneKeys(keys, today)) localStorage.removeItem(k)
    } catch { /* storage unavailable */ }
  }, [today])

  const toggle = useCallback((l: DoneSlot) => {
    setMap(m => {
      const next = toggleDone(m, l)
      try {
        if (Object.keys(next).length) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
      } catch { /* private mode: still works until reload */ }
      return next
    })
  }, [key])

  return { isDone: (l: DoneSlot) => isDone(map, l), toggle }
}
