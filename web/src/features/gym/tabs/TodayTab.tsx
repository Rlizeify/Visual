// Today: today's workout and what's coming. Day + headline, skip/lift,
// lifts with aim and last time (check off when done), tonight's
// calisthenics at home, recent pain, next 14 days. Food isn't tracked
// here; the weigh-in is at the top of Body. Tap a day in the strip to
// preview it (gym_day), move its session onto today (gym_swap_day) or
// rest it. The schedule is a queue: a move or rest shifts what follows.
// Each lift row can swap its exercise for that date (LiftSwap). The
// muscle man in the header fills with each check-off and poses at the end.
// No Refresh button: it reloads on open and on coming back to the app.

import { useEffect, useRef, useState } from 'react'
import { rpc, withSession, type Brief, type Lift, type Override, type ScheduleDay, type TodayData } from '../lib/api'
import { cap, longDay, num, shortDay } from '../lib/format'
import { useGym, useGymStore } from '../lib/useGym'
import { Empty, Loading, Section, TabFrame } from '../components/TabStatus'
import { LiftSwap } from '../components/LiftSwap'
import { MuscleGuy } from '../components/MuscleGuy'
import { SkillItems } from '../components/SkillItems'
import { isSwappableDate, repRange } from '../lib/swap'
import { useDoneLifts } from '../lib/done'
import { PrPanel, type PrLive } from '../components/PrPanel'
import type { PrState } from '../lib/ranks'

/** Coming back after this long reloads Today (the plan is often changed
 *  from chat between looks). */
const FRESH_MS = 10_000

export default function TodayTab({ active }: { active: boolean }) {
  const q = useGym('gym_today', { active, maxAge: FRESH_MS })
  return <TabFrame q={q} auto>{data => <Today data={data} patch={q.patch} active={active} />}</TabFrame>
}

function Today({ data, patch, active }: {
  data: TodayData; patch: (fn: (d: TodayData) => TodayData) => void; active: boolean
}) {
  const store = useGymStore()
  const [sel, setSel] = useState<string | null>(null)
  const b = data.brief
  const isToday = b.date === data.today
  const done = useDoneLifts(b.date, data.today)
  const [finished, setFinished] = useState(0)

  const lifting = b.day.kind === 'lift'
  const todo = b.session.filter(l => l.call_kind !== 'skip')
  const total = todo.length
  const goUp = todo.filter(l => l.call_kind === 'up').length
  const nDone = isToday ? todo.filter(done.isDone).length : 0

  function toggle(l: Lift) {
    if (!done.isDone(l) && nDone === total - 1) setFinished(n => n + 1)
    done.toggle(l)
  }

  const headline = lifting
    ? `${nDone ? `${nDone} of ` : ''}${total} lift${total === 1 ? '' : 's'}${goUp ? ` · ${goUp} go up` : ''}`
    : `${cap(b.day.kind)} day`

  return (
    <>
      <header className={`gym-hero${lifting && total ? ' gym-hero--guy' : ''}`}>
        {lifting && total > 0 && <MuscleGuy label={b.day.label} done={nDone} total={total} finished={finished} />}
        <p className="eyebrow">{longDay(b.date)}</p>
        <h1 className="gym-hero__title">{b.day.label}</h1>
        <p className="gym-hero__line">
          {headline}
          {b.tomorrow ? <span className="faint"> · tomorrow {b.tomorrow.label}</span> : null}
        </p>
        <DayActions data={data} lifting={lifting} />
      </header>

      {lifting && (
        <Section title="Lifts">
          {b.session.length === 0
            ? <Empty>No lifts scheduled.</Empty>
            : <ol className="gym-lifts">{b.session.map(l => (
              <LiftRow key={l.sort_order} l={l} repFloor={data.rep_floor} pr={b.pr?.[l.exercise]}
                done={isToday && l.call_kind !== 'skip' ? { checked: done.isDone(l), onToggle: () => toggle(l) } : undefined}
                live={isToday ? {
                  date: b.date, checked: done.isDone(l), onDone: () => toggle(l),
                  onPr: pr => {
                    patch(d => ({ ...d, brief: { ...d.brief, pr } }))
                    store.invalidate('gym_today', 'gym_day', 'gym_ranks', 'gym_training')
                  },
                } : undefined}
                swap={isSwappableDate(b.date, data.today) ? { date: b.date, onSession: x => patch(d => withSession(d, b.date, x)) } : undefined} />
            ))}</ol>}
        </Section>
      )}

      <SkillItems items={b.skills} />

      {b.recent_pain_21d.length > 0 && (
        <Section title="Pain, last 21 days">
          <ul className="gym-list">
            {[...b.recent_pain_21d].reverse().map((p, i) => (
              <li key={i} className="gym-list__row">
                <span>{p.exercise}{p.pain_location ? <span className="faint"> · {p.pain_location}</span> : null}</span>
                <span className="faint">{shortDay(p.performed_on)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Next 14 days">
        <div className="gym-strip-wrap">
          <ol className="gym-strip">
            {data.schedule.map(s => (
              <li key={s.on_date}>
                <button type="button"
                  className={`gym-strip__day${s.on_date === data.today ? ' is-today' : ''}${s.override ? ` is-${s.override}` : ''}${s.note === 'moved' ? ' is-moved' : ''}${sel === s.on_date ? ' is-sel' : ''}`}
                  aria-pressed={sel === s.on_date}
                  aria-label={`${s.dow} ${shortDay(s.on_date)}, ${s.label}${dayTag(s.override, s.note) ? `, ${dayTag(s.override, s.note)}` : ''}: preview`}
                  onClick={() => setSel(sel === s.on_date || s.on_date === data.today ? null : s.on_date)}>
                  <span className="gym-strip__dow">{s.dow} <span className="gym-num">{Number(s.on_date.slice(8, 10))}</span></span>
                  <span className="gym-strip__label">{s.label}</span>
                  {dayTag(s.override, s.note) && <span className="gym-strip__mark">{dayTag(s.override, s.note)}</span>}
                </button>
              </li>
            ))}
          </ol>
        </div>
        {sel && (
          <DayPreview key={sel} date={sel} today={data.today} repFloor={data.rep_floor} active={active}
            onClose={() => setSel(null)}
            onMoved={schedule => { patch(d => ({ ...d, schedule })); setSel(null) }} />
        )}
      </Section>
    </>
  )
}

/** Tag for a day's override: the schedule is a queue, so a lift moved
 *  onto a date says "Moved here"; a lift on a normal off day is an extra
 *  lift day; a skip is a rest. 'auto' only records the plan as it was. */
function dayTag(status: string | null | undefined, note: string | null | undefined): string | null {
  if (status === 'skip') return 'Rest'
  if (status === 'lift' && note !== 'auto') return note === 'moved' ? 'Moved here' : 'Extra lift day'
  return null
}

/** Preview of another day, laid out like Today. */
function DayPreview({ date, today, repFloor, active, onClose, onMoved }: {
  date: string; today: string; repFloor: number; active: boolean
  onClose: () => void
  /** Its session is today's now; with the new schedule. */
  onMoved: (schedule: ScheduleDay[]) => void
}) {
  const { data, error, loading, patch } = useGym('gym_day', { args: { p_date: date }, active })
  const store = useGymStore()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const loaded = !!data
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [loaded])

  async function doToday(b: Brief) {
    setBusy(true); setMsg(null)
    try {
      onMoved(await rpc<ScheduleDay[]>('gym_swap_day', { p_session: b.day.label, p_date: today }))
      store.invalidate('gym_today', 'gym_day')
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  const b = data?.brief
  const ov = data?.override
  const lifting = b?.day.kind === 'lift'
  return (
    <div ref={ref} className="gym-card gym-preview stack gym-tight" aria-live="polite">
      <div className="gym-section__head">
        <p className="eyebrow">{longDay(date)}</p>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>Close</button>
      </div>
      {error && !data ? <p className="gym-err">{error}</p>
        : !b ? (loading ? <Loading /> : null) : (
          <>
            <h2 className="gym-preview__title">{b.day.label}</h2>
            {dayTag(ov?.status, ov?.note) && <div className="gym-flags"><span className="gym-flag">{dayTag(ov?.status, ov?.note)}</span></div>}
            <div className="gym-actions">
              {lifting && ov?.status !== 'skip' && (
                <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => doToday(b)}>Do this today</button>
              )}
              <DayButtons date={date} override={ov ?? null} lifting={lifting} restLabel="Rest this day" />
            </div>
            {msg && <p className="gym-err">{msg}</p>}
            {lifting && (b.session.length === 0
              ? <Empty>No lifts scheduled.</Empty>
              : <ol className="gym-lifts">{b.session.map(l => (
                <LiftRow key={l.sort_order} l={l} repFloor={repFloor} pr={b.pr?.[l.exercise]}
                  swap={isSwappableDate(b.date, today) ? { date: b.date, onSession: x => patch(d => withSession(d, b.date, x)) } : undefined} />
              ))}</ol>)}
            {!lifting && <Empty>{cap(b.day.kind)} day. Nothing to lift.</Empty>}
            <SkillItems items={b.skills} />
          </>
        )}
    </div>
  )
}

/** The line under the target. "Same weight" says what to beat instead. */
function callText(l: Lift): string {
  if (l.call_kind !== 'same' || !l.top_reps) return cap(l.call)
  return `Beat ${l.top_reps}${l.call_note ? ` · ${l.call_note}` : ''}`
}

function LiftRow({ l, repFloor, swap, done, pr, live }: {
  l: Lift; repFloor: number
  /** Lifts with PR milestones only. */
  pr?: PrState
  /** Today only: lets the PR part act. */
  live?: PrLive
  /** Set only for lift days inside the swap window. */
  swap?: { date: string; onSession: (s: Lift[]) => void }
  /** Today only: device-local check-off; checked rows collapse to the name. */
  done?: { checked: boolean; onToggle: () => void }
}) {
  const skip = l.call_kind === 'skip'
  const aim = l.target_lb !== null && `${num(l.target_lb, Number(l.target_lb) % 1 ? 1 : 0)} lb, ${l.rep_low ?? repFloor}+ reps`
  const head = !skip && [l.sets && `${l.sets} sets`, repRange(l.rep_low, l.rep_high)].filter(Boolean).join(' · ')
  const checked = !!done?.checked
  const name = (
    <span className="gym-lift__name">
      {l.exercise}
      {l.keeper && <span className="gym-star" title="Keeper" aria-label="Keeper"> ★</span>}
    </span>
  )
  const box = done && (
    <button type="button" className={`gym-check gym-check--pos${checked ? ' is-on' : ''}`} aria-pressed={checked}
      aria-label={`${checked ? 'Uncheck' : 'Check off'} ${l.exercise}`} onClick={done.onToggle}>
      <span aria-hidden>{checked ? '✓' : ''}</span>
    </button>
  )
  if (checked) {
    return (
      <li className="gym-lift is-done">
        <div className="gym-lift__head gym-lift__head--check">{box}{name}</div>
        {pr && pr.phase !== 'climb' && pr.phase !== 'goal' && <PrPanel exercise={l.exercise} p={pr} live={live} />}
      </li>
    )
  }
  if (pr?.phase === 'attempt') {
    return (
      <li className="gym-lift is-pr">
        <div className="gym-lift__head">{name}<span className="gym-flag">PR attempt</span></div>
        <PrPanel exercise={l.exercise} p={pr} live={live} />
      </li>
    )
  }
  return (
    <li className={`gym-lift${skip ? ' is-skip' : ''}`}>
      <div className={`gym-lift__head${box ? ' gym-lift__head--check' : ''}`}>
        {box}
        {name}
        {head && <span className="faint gym-num gym-lift__sets">{head}</span>}
      </div>
      <p className="faint gym-small">{[cap(l.muscle), l.slot_position].filter(Boolean).join(' · ')}</p>
      {aim && <p className="gym-lift__aim">{aim}</p>}
      <p className={`gym-lift__call${l.call_kind === 'up' ? ' is-up' : ''}`}>{callText(l)}</p>
      {pr && !skip && <PrPanel exercise={l.exercise} p={pr} live={live} />}
      {l.last_sets && (
        <p className="gym-small">
          <span className="faint">Last{l.last_date ? ` ${shortDay(l.last_date)}` : ''}:</span> <span className="gym-num">{l.last_sets}</span>
          {l.last_setting ? <span className="faint"> · setting {l.last_setting}</span> : null}
        </p>
      )}
      {l.other_sets && l.other_date && (
        <p className="gym-small">
          <span className="faint">At {l.other_gym ?? 'another gym'} {shortDay(l.other_date)}:</span> <span className="gym-num">{l.other_sets}</span>
        </p>
      )}
      {(l.pain_last_time || l.light_headed_before || l.plateaued) && (
        <div className="gym-flags">
          {l.pain_last_time && <span className="gym-flag is-neg">Pain last time</span>}
          {l.light_headed_before && <span className="gym-flag is-neg">Light-headed before</span>}
          {l.plateaued && <span className="gym-flag is-neg">Plateau</span>}
        </div>
      )}
      {l.cues && <p className="muted gym-small">{l.cues}</p>}
      {!swap && l.swapped && (
        <p className="gym-small gym-swapped"><span className="faint">Swapped from</span> {l.default_exercise ?? 'the planned lift'}</p>
      )}
      {swap && <LiftSwap date={swap.date} lift={l} onSession={swap.onSession} />}
    </li>
  )
}

function DayActions({ data, lifting }: { data: TodayData; lifting: boolean }) {
  const ov = data.override
  return (
    <div className="gym-actions">
      {dayTag(ov?.status, ov?.note) && <span className="gym-flag">{dayTag(ov?.status, ov?.note)}</span>}
      <DayButtons date={data.today} override={ov} lifting={lifting} restLabel="Rest today" allowLift />
    </div>
  )
}

/** Rest / undo for one date (Today and previews). Every lift day gets
 *  Rest (gym_set_day 'skip' pushes the queue back one lift day), moved
 *  ones included. A rested day gets Undo rest, a moved day Undo move, an
 *  extra lift day Undo; all 'clear'. */
function DayButtons({ date, override: ov, lifting, restLabel, allowLift }: {
  date: string; override: Override | null; lifting: boolean; restLabel: string
  /** Today only: "Lift today" on a plain rest day. */
  allowLift?: boolean
}) {
  const store = useGymStore()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function act(action: 'skip' | 'lift' | 'clear') {
    if (action === 'skip' && !window.confirm(`Rest ${longDay(date)}? Every later lift day moves back one.`)) return
    setBusy(true); setErr(null)
    try { await rpc('gym_set_day', { p_action: action, p_date: date }); store.invalidate('gym_today', 'gym_day') }
    catch (e) { setErr(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  const rested = ov?.status === 'skip'
  return (
    <>
      {rested ? (
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('clear')}>Undo rest</button>
      ) : lifting ? (
        <>
          <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('skip')}>{restLabel}</button>
          {ov && ov.note !== 'auto' && <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('clear')}>{ov.note === 'moved' ? 'Undo move' : 'Undo'}</button>}
        </>
      ) : ov ? (
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('clear')}>Undo</button>
      ) : allowLift ? (
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('lift')}>Lift today</button>
      ) : null}
      {err && <span className="gym-err">{err}</span>}
    </>
  )
}
