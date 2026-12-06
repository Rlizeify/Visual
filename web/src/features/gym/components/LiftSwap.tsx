// Per-lift swap: "Swapped from …" + Undo on the row, and a bottom sheet
// of alternatives (gym_swap_options). Swapped state is read only from the
// server's swapped / default_exercise fields, never kept here.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { swapExercise, swapOptions, type Lift, type SwapOption } from '../lib/api'
import { shortDay } from '../lib/format'
import { groupSwapOptions, repRange, swapErrorMessage } from '../lib/swap'
import { useBodyScrollLock, useSwipeToDismiss } from '../../../lib/swipeToDismiss'

export function LiftSwap({ date, lift, onSession }: { date: string; lift: Lift; onSession: (s: Lift[]) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function undo() {
    setBusy(true); setErr(null)
    try { onSession((await swapExercise(date, lift.sort_order, null, false)).session) }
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
          onSession={s => { setOpen(false); onSession(s) }} />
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
  const overlay = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)

  useBodyScrollLock()
  // Off while a swap is in flight, so a result never lands on a closed sheet.
  useSwipeToDismiss({ overlayRef: overlay, panelRef: panel, handleRef: handle, scrollRef: body, enabled: !busy, onDismiss: onClose })

  useEffect(() => {
    let live = true
    swapOptions(date, lift.sort_order)
      .then(o => { if (live) setOptions(o) })
      .catch(e => { if (live) setLoadErr(swapErrorMessage(e)) })
    return () => { live = false }
  }, [date, lift.sort_order])

  useEffect(() => { panel.current?.focus() }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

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

  return createPortal(
    <div ref={overlay} className="gym-sheet" onClick={() => { if (!busy) onClose() }}>
      <div ref={panel} className="gym-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="gym-sheet-title"
        tabIndex={-1} onClick={e => e.stopPropagation()}>
        <div ref={handle} className="gym-sheet__drag">
          <span className="gym-sheet__grabber" aria-hidden="true" />
          <div className="gym-sheet__head">
            <div className="gym-sheet__titles">
              <p className="eyebrow">{shortDay(date)} · swap</p>
              <h2 id="gym-sheet-title" className="gym-sheet__title">{lift.exercise}</h2>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={busy}>Close</button>
          </div>
        </div>
        <label className="gym-sheet__keep">
          <input type="checkbox" checked={keep} disabled={busy} onChange={e => setKeep(e.target.checked)} />
          <span>Use from now on</span>
        </label>
        {err && <p className="gym-err" role="alert">{err}</p>}
        <div ref={body} className="gym-sheet__body" aria-busy={busy || (!options && !loadErr)}>
          {loadErr ? <p className="gym-err" role="alert">{loadErr}</p>
            : !groups ? <p className="faint gym-loading">Loading…</p>
            : sections.length === 0 ? <p className="faint gym-empty">No other lifts for this slot.</p>
            : sections.map(s => (
              <section key={s.title} className="gym-sheet__group">
                <h3 className="label gym-sheet__group-title">{s.title}</h3>
                <ul className="gym-sheet__list">
                  {s.items.map(o => <li key={o.exercise}><OptionButton o={o} disabled={busy} onPick={pick} /></li>)}
                </ul>
              </section>
            ))}
        </div>
      </div>
    </div>,
    document.body,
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
