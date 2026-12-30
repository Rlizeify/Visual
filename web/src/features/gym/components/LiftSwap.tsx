// Per-lift swap: "Swapped from …" + Undo on the row, and a bottom sheet
// of alternatives (gym_swap_options). Swapped state is read only from the
// server's swapped / default_exercise fields, never kept here.

import { useEffect, useState } from 'react'
import Sheet from '../../../components/Sheet'
import { swapExercise, swapOptions, type Lift, type SwapOption } from '../lib/api'
import { shortDay } from '../lib/format'
import { groupSwapOptions, repRange, swapErrorMessage } from '../lib/swap'
import { useGymStore } from '../lib/useGym'

export function LiftSwap({ date, lift, onSession }: {
  date: string; lift: Lift
  /** The day's new lifts, to show right away. */
  onSession: (s: Lift[]) => void
}) {
  const store = useGymStore()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  function changed(session: Lift[]) {
    onSession(session)
    store.invalidate('gym_today', 'gym_day', 'gym_training')
  }

  async function undo() {
    setBusy(true); setErr(null)
    try { changed((await swapExercise(date, lift.sort_order, null, false)).session) }
    catch (e) { setErr(swapErrorMessage(e)) }
    finally { setBusy(false) }
  }

  return (
    <>
      {lift.swapped && (
        <p className="gym-small gym-swapped">
          <span className="faint">Swapped from</span> {lift.default_exercise ?? 'the planned lift'}
        </p>
      )}
      <div className="gym-actions gym-lift__actions">
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => { setErr(null); setOpen(true) }}>Swap</button>
        {lift.swapped && <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={undo}>Undo</button>}
      </div>
      {err && <p className="gym-err" role="alert">{err}</p>}
      {open && (
        <SwapSheet date={date} lift={lift} rowBusy={setBusy}
          onClose={() => setOpen(false)}
          onSession={s => { setOpen(false); changed(s) }} />
      )}
    </>
  )
}

function SwapSheet({ date, lift, rowBusy, onClose, onSession }: {
  date: string; lift: Lift; rowBusy: (b: boolean) => void
  onClose: () => void; onSession: (s: Lift[]) => void
}) {
  const [options, setOptions] = useState<SwapOption[] | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [keep, setKeep] = useState(false) // unchecked on every open (sheet mounts fresh)

  useEffect(() => {
    let live = true
    swapOptions(date, lift.sort_order)
      .then(o => { if (live) setOptions(o) })
      .catch(e => { if (live) setLoadErr(swapErrorMessage(e)) })
    return () => { live = false }
  }, [date, lift.sort_order])

  async function pick(o: SwapOption) {
    if (keep && !window.confirm(`Use ${o.exercise} instead of ${lift.exercise} from now on?`)) return
    // Back to the plan for just this day = undo, not a swap to the default by name.
    const undo = !keep && lift.swapped && o.is_default
    setBusy(true); rowBusy(true); setErr(null)
    try {
      const r = await swapExercise(date, lift.sort_order, undo ? null : o.exercise, keep)
      onSession(r.session)
    } catch (e) {
      setErr(swapErrorMessage(e))
    } finally {
      setBusy(false); rowBusy(false)
    }
  }

  const groups = options ? groupSwapOptions(options) : null
  const muscle = lift.muscle?.trim()
  const sections = groups ? [
    { title: 'Same position', items: groups.same },
    { title: muscle ? `Other ${muscle} lifts` : 'Other lifts', items: groups.other },
  ].filter(s => s.items.length > 0) : []

  return (
    <Sheet title={lift.exercise} eyebrow={`${shortDay(date)} · swap`} busy={busy} onClose={onClose}
      toolbar={<>
        <label className="gym-swap__keep">
          <input type="checkbox" checked={keep} disabled={busy} onChange={e => setKeep(e.target.checked)} />
          <span>Use from now on</span>
        </label>
        {err && <p className="gym-err" role="alert">{err}</p>}
      </>}>
      {loadErr ? <p className="gym-err" role="alert">{loadErr}</p>
        : !groups ? <p className="faint gym-loading">Loading…</p>
        : sections.length === 0 ? <p className="faint gym-empty">No other lifts for this slot.</p>
        : sections.map(s => (
          <section key={s.title} className="sheet__group">
            <h3 className="sheet__group-title">{s.title}</h3>
            <ul className="gym-swap__list">
              {s.items.map(o => <li key={o.exercise}><OptionButton o={o} disabled={busy} onPick={pick} /></li>)}
            </ul>
          </section>
        ))}
    </Sheet>
  )
}

function OptionButton({ o, disabled, onPick }: { o: SwapOption; disabled: boolean; onPick: (o: SwapOption) => void }) {
  const reps = repRange(o.rep_low, o.rep_high)
  return (
    <button type="button" className="gym-opt" disabled={disabled} onClick={() => onPick(o)}>
      <span className="gym-opt__head">
        <span className="gym-opt__name">
          {o.exercise}
          {o.keeper && <span className="gym-star" title="Keeper" aria-label="Keeper"> ★</span>}
        </span>
        {reps && <span className="faint gym-num gym-opt__reps">{reps}</span>}
      </span>
      <span className="gym-small">
        {o.last_sets
          ? <><span className="faint">Last{o.last_date ? ` ${shortDay(o.last_date)}` : ''}:</span> <span className="gym-num">{o.last_sets}</span></>
          : <span className="faint">No history</span>}
      </span>
      {(o.next_up || o.plateaued) && (
        <span className="gym-flags">
          {o.next_up && <span className="gym-flag is-pos">Next in rotation</span>}
          {o.plateaued && <span className="gym-flag is-neg">Plateaued</span>}
        </span>
      )}
    </button>
  )
}
