// Shared loading / error / "updated" bits for every gym tab.

import type { ReactNode } from 'react'
import { stampTime } from '../lib/format'

export function Updated({ at, loading, onReload }: { at?: string; loading: boolean; onReload: () => void }) {
  return (
    <div className="gym-updated">
      <span className="faint">{loading ? 'Updating…' : at ? `Updated ${stampTime(at)}` : ''}</span>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onReload} disabled={loading}>Refresh</button>
    </div>
  )
}

export function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="stack">
      <p className="alert">Couldn&apos;t load this tab: {message}</p>
      <div><button type="button" className="btn" onClick={onRetry}>Try again</button></div>
    </div>
  )
}

export function Loading() {
  return <p className="faint gym-loading">Loading…</p>
}

/** A 'gym' grantee who isn't the coach data's owner. */
export function NoCoachData() {
  return (
    <div className="gym-card stack gym-tight gym-nodata">
      <h1 className="gym-hero__title">No coach data yet</h1>
      <p className="muted">Gym is turned on for this account, but there&apos;s no coaching data set up for it.</p>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="gym-empty faint">{children}</p>
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="gym-section">
      <div className="gym-section__head">
        <h2 className="label">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
