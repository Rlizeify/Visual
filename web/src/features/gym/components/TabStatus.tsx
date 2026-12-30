// The frame and small pieces every gym tab shares.

import type { ReactNode } from 'react'
import type { Base } from '../lib/api'
import { stampTime } from '../lib/format'
import type { GymQuery } from '../lib/useGym'

/** Every tab's outer shell: loading, failed, not the owner, or the content
 *  with an "Updated" line. `auto` tabs reload by themselves, so their
 *  button shows only when that failed. */
export function TabFrame<T extends Base>({ q, auto, header = true, children }: {
  q: GymQuery<T>
  auto?: boolean
  /** false: the tab places <Updated> itself. */
  header?: boolean
  children: (data: T) => ReactNode
}) {
  if (!q.data) return q.error ? <Failed message={q.error} onRetry={q.reload} /> : <Loading />
  if (q.data.role !== 'owner') return <NoCoachData />
  return (
    <div className="stack gym-tab">
      {header && <Updated q={q} auto={auto} />}
      {children(q.data)}
    </div>
  )
}

export function Updated({ q, auto }: { q: Omit<GymQuery<Base>, 'patch'>; auto?: boolean }) {
  return (
    <div className="gym-updated">
      <span className={q.error ? 'gym-err' : 'faint'}>
        {q.loading ? 'Updating…' : q.error ? 'Couldn\u2019t update' : `Updated ${stampTime(q.data?.updated_at)}`}
      </span>
      {(!auto || q.error) && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={q.reload} disabled={q.loading}>{q.error ? 'Try again' : 'Refresh'}</button>
      )}
    </div>
  )
}

export function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="stack" role="alert">
      <p className="alert">Couldn&apos;t load this tab: {message}</p>
      <div><button type="button" className="btn" onClick={onRetry}>Try again</button></div>
    </div>
  )
}

export function Loading() {
  return <p className="faint gym-loading">Loading…</p>
}

/** A 'gym' grantee who isn't the coach data's owner. */
function NoCoachData() {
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
