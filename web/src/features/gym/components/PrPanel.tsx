// The PR part of a lift row: what the next milestone unlocks, the "Ready
// for a PR?" button once today's sets are checked off, and the attempt
// itself. State comes from brief.pr; every tap goes through gym_pr.

import { useState } from 'react'
import { shortDay } from '../lib/format'
import { lifterLine, milestoneText, prAction, type PrAction, type PrMap, type PrState, type RankedLift } from '../lib/ranks'
import { RankMoment, type Moment } from './RankMoment'

export interface PrLive {
  /** The session's date; only today's lifts can act. */
  date: string
  /** The row is checked off. */
  checked: boolean
  /** Check the row off (after an attempt). */
  onDone: () => void
  onPr: (pr: PrMap) => void
}

function moment(action: PrAction, exercise: string, p: PrState, before: RankedLift | null, after: RankedLift | null): Moment | null {
  const from = before?.rank ?? { tier: 0, div: '', name: '' }
  const to = after?.rank ?? from
  if (action === 'unlock') return { from, to: from, title: `${p.pr_lb} unlocked`, lines: [`Your next ${exercise.toLowerCase()} session is a PR attempt.`] }
  if (action !== 'hit') return null
  const up = from.name !== to.name
  return {
    from, to, big: true, title: `${p.pr_lb} PR`,
    lines: [up ? `${from.name} to ${to.name}.` : '', after ? `${lifterLine(after.rank.pct)}.` : ''].filter(Boolean),
  }
}

export function PrPanel({ exercise, p, live }: { exercise: string; p: PrState; live?: PrLive }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [show, setShow] = useState<{ m: Moment; pr: PrMap } | null>(null)

  async function act(a: PrAction) {
    if (!live) return
    setBusy(true); setErr(null)
    try {
      const r = await prAction(exercise, a, live.date)
      const m = moment(a, exercise, p, r.before, r.after)
      if (m) { setShow({ m, pr: r.pr }); return }
      live.onPr(r.pr)
      if (a === 'missed' && !live.checked) live.onDone()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  // The row changes only once the moment is closed, so he isn't replaced mid-scene.
  function closeMoment() {
    if (!show || !live) return
    setShow(null)
    live.onPr(show.pr)
    if (show.m.big && !live.checked) live.onDone()
  }

  const undo = live && <button type="button" className="link-btn" disabled={busy} onClick={() => act('undo')}>Undo</button>
  const overlay = show && <RankMoment m={show.m} onClose={closeMoment} />
  const error = err && <p className="gym-err">{err}</p>

  if (p.phase === 'attempt') {
    return (
      <div className="gym-pr">
        <p className="gym-pr__aim">{p.pr_lb} <span>× 1</span></p>
        <p className="muted gym-small">{p.best_lb != null && `Your best is ${p.best_lb}. `}{p.held ? 'You logged pain on this lift in the last two weeks. Skip it if anything feels off.' : 'One good attempt.'}</p>
        {p.warmups && (
          <ol className="gym-pr__warm" aria-label="Warm-up sets">
            {p.warmups.map((w, i) => <li key={i}><b>{w.lb}</b><span>× {w.reps}</span></li>)}
          </ol>
        )}
        {live && (
          <div className="gym-pr__two">
            <button type="button" className="btn" disabled={busy} onClick={() => act('missed')}>Missed</button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => act('hit')}>Got it</button>
          </div>
        )}
        {error}{overlay}
      </div>
    )
  }

  const note =
    p.phase === 'goal' ? 'Every milestone done.'
    : p.phase === 'hit' ? `${p.pr_lb} PR today`
    : p.phase === 'missed' ? `${p.pr_lb} got away. Hit your sets to earn another try.`
    : p.phase === 'unlocked' ? `${p.pr_lb} unlocked for next time`
    : p.phase === 'ready' ? (p.held ? `${p.pr_lb} is on hold: pain logged in the last two weeks` : `Hit all ${p.sets} sets of ${p.reps} to unlock ${p.pr_lb}`)
    : `${milestoneText(p)} unlocks ${p.pr_lb}`
  const canUnlock = p.phase === 'ready' && !p.held && live?.checked
  return (
    <>
      {!canUnlock && <p className={`gym-pr__note${p.phase === 'climb' ? '' : ' is-hot'}`}>
        {note} {(p.phase === 'unlocked' || p.phase === 'hit' || p.phase === 'missed') && undo}
      </p>}
      {canUnlock && (
        <>
          <button type="button" className="gym-pr__go" disabled={busy} onClick={() => act('unlock')}>Ready for a PR?</button>
          <p className="faint gym-small">Only if you got {Array(p.sets ?? 3).fill(p.reps ?? 6).join(', ')}.</p>
        </>
      )}
      {error}{overlay}
    </>
  )
}

/** Milestones for one lift, done to go. */
export function PrRoad({ p }: { p: PrState }) {
  const next = p.road.find(s => !s.achieved_on)?.step
  return (
    <ol className="gym-road">
      {p.road.map(s => (
        <li key={s.step} className={s.achieved_on ? 'is-done' : s.step === next ? 'is-next' : undefined}>
          <span>{s.work_lb} × {p.reps ?? 6} × {p.sets ?? 3}</span>
          <span className="faint gym-small">{s.achieved_on ? shortDay(s.achieved_on) : ''}</span>
          <b>{s.pr_lb}</b>
        </li>
      ))}
    </ol>
  )
}
