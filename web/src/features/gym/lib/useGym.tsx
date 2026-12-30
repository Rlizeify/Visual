// The gym page's data. One entry per SQL function + arguments, shared by
// every tab, so they can't disagree. After a change, `invalidate` what it
// touched: the visible tab reloads now, hidden ones when they're opened.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { rpc, type Payloads } from './api'

export interface GymQuery<T> {
  data: T | null
  /** The last attempt failed; `data` may still hold the one before. */
  error: string | null
  loading: boolean
  reload: () => Promise<void>
  /** Patch the loaded data in place, e.g. with what a change returned. */
  patch: (fn: (d: T) => T) => void
}

interface Entry { data: unknown; error: string | null; loading: boolean; at: number; stale: boolean }
const EMPTY: Entry = { data: null, error: null, loading: false, at: 0, stale: true }

type Fn = keyof Payloads
const keyOf = (fn: Fn, args?: object) => `${fn}${args ? JSON.stringify(args) : ''}`

/** Exported for its tests; pages use the hooks below. */
export function createStore() {
  const entries = new Map<string, Entry>()
  const running = new Map<string, number>()
  const listeners = new Set<() => void>()
  let n = 0

  const get = (key: string) => entries.get(key) ?? EMPTY
  const put = (key: string, patch: Partial<Entry>) => {
    entries.set(key, { ...get(key), ...patch })
    listeners.forEach(l => l())
  }

  return {
    get,
    put,
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
    async load(fn: Fn, args?: object) {
      const key = keyOf(fn, args)
      const mine = ++n
      running.set(key, mine)
      put(key, { loading: true, stale: false })
      const result = await rpc(fn, args as Record<string, unknown>).then(
        data => ({ data, error: null, at: Date.now() }),
        e => ({ error: e instanceof Error ? e.message : 'Request failed' }),
      )
      // A newer request took over: its answer is the one to show.
      if (running.get(key) === mine) put(key, { ...result, loading: false })
    },
    invalidate(...fns: Fn[]) {
      for (const key of entries.keys()) if (fns.some(fn => key === fn || key.startsWith(`${fn}{`))) put(key, { stale: true })
    },
  }
}

type Store = ReturnType<typeof createStore>
const StoreContext = createContext<Store | null>(null)

/** Around the gym page. Leaving the page drops the data. */
export function GymData({ children }: { children: ReactNode }) {
  const [store] = useState(createStore)
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

/** For changes: `useGymStore().invalidate('gym_today', …)`. */
export function useGymStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useGymStore must be used inside <GymData>')
  return store
}

const MINUTE = 60_000

/** One gym function's data. While `active`, it loads what is missing or
 *  out of date, now and whenever the phone comes back to the page. */
export function useGym<F extends Fn>(fn: F, { args, active = true, maxAge = 5 * MINUTE }: {
  args?: Record<string, unknown>; active?: boolean; maxAge?: number
} = {}): GymQuery<Payloads[F]> {
  const store = useGymStore()
  const key = keyOf(fn, args)
  const entry = useSyncExternalStore(store.subscribe, () => store.get(key))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for args
  const reload = useCallback(() => store.load(fn, args), [store, key])

  // Something changed it while it was showing.
  const outdated = active && entry.stale && !entry.loading
  useEffect(() => { if (outdated && !document.hidden) void reload() }, [outdated, reload])

  // Opened, or back from another tab or app: also when it's old or failed.
  useEffect(() => {
    if (!active) return
    const check = () => {
      const e = store.get(key)
      if (!document.hidden && !e.loading && (e.stale || e.error || Date.now() - e.at > maxAge)) void reload()
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [store, key, active, maxAge, reload])

  const patch = useCallback((f: (d: Payloads[F]) => Payloads[F]) => {
    const e = store.get(key)
    if (e.data) store.put(key, { data: f(e.data as Payloads[F]) })
  }, [store, key])

  return useMemo(() => ({
    data: entry.data as Payloads[F] | null, error: entry.error, loading: entry.loading, reload, patch,
  }), [entry, reload, patch])
}
