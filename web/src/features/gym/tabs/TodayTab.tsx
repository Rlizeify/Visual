// Today: today's workout and what's coming. Day + headline, skip/lift,
// lifts with aim and last time (check off when done), tonight's
// calisthenics at home, recent pain, next 7 days. Meals and use-up live
// on Food / Pantry; the weigh-in is at the top of Body. Tap a day in the strip to
// preview it (gym_day) and swap its session onto today (gym_swap_day).
// Each lift row can swap its exercise for that date (LiftSwap).

import { useEffect, useRef, useState } from 'react'
import { rpc, useGym, withSession, type Brief, type DayData, type Lift, type Override, type ScheduleDay, type TodayData } from '../lib/api'
import { cap, longDay, num, shortDay } from '../lib/format'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'
import { LiftSwap } from '../components/LiftSwap'
import { SkillItems } from '../components/SkillItems'
import { isSwappableDate } from '../lib/swap'
import { useDoneLifts } from '../lib/done'

export default function TodayTab() {
  const { data, error, loading, reload, mutate } = useGym<TodayData>('gym_today')
  const [sel, setSel] = useState<string | null>(null)
  const done = useDoneLifts(data?.brief?.date ?? '', data?.today)
  // Schedule returned by a swap, shown until Today reloads.
  const [swapSched, setSwapSched] = useState<ScheduleDay[] | null>(null)
  useEffect(() => { setSwapSched(null) }, [data])
  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.brief) return <Loading />
  const b = data.brief
  const lifting = b.day.kind === 'lift'
  const goUp = b.session.filter(l => l.call === 'go up').length

  const headline = lifting
    ? `${b.session.length} lift${b.session.length === 1 ? '' : 's'}${goUp ? ` · ${goUp} go up` : ''}`
    : `${cap(b.day.kind)} day`

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />

      <header className="gym-hero">
        <p className="eyebrow">{longDay(b.date)}</p>
        <h1 className="gym-hero__title">{b.day.label}</h1>
        <p className="gym-hero__line">
          {headline}
          {b.tomorrow ? <span className="faint"> · tomorrow {b.tomorrow.label}</span> : null}
        </p>
        <DayActions data={data} lifting={lifting} onDone={reload} />
      </header>

      {lifting && (
        <Section title="Lifts">
          {b.session.length === 0
            ? <Empty>No lifts scheduled.</Empty>
            : <ol className="gym-lifts">{b.session.map(l => (
              <LiftRow key={l.sort_order} l={l} repFloor={data.rep_floor}
                done={b.date === data.today ? { checked: done.isDone(l), onToggle: () => done.toggle(l) } : undefined}
                swap={isSwappableDate(b.date, data.today) ? { date: b.date, onSession: s => mutate(d => withSession(d, b.date, s)) } : undefined} />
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

      <Section title="Next 7 days">
        <div className="gym-strip-wrap">
          <ol className="gym-strip">
            {(swapSched ?? data.schedule ?? []).map(s => (
              <li key={s.on_date}>
                <button type="button"
                  className={`gym-strip__day${s.on_date === data.today ? ' is-today' : ''}${s.override ? ` is-${s.override}` : ''}${s.note === 'swapped' ? ' is-swapped' : ''}${sel === s.on_date ? ' is-sel' : ''}`}
                  aria-pressed={sel === s.on_date}
                  aria-label={`${s.dow} ${s.label}${s.note === 'swapped' ? ', swapped' : s.override === 'skip' ? ', skipped' : ''}: preview`}
                  onClick={() => setSel(sel === s.on_date || s.on_date === data.today ? null : s.on_date)}>
                  <span className="gym-strip__dow">{s.dow}</span>
                  <span className="gym-strip__label">{s.label}</span>
                  {s.override && <span className="gym-strip__mark">{stripMark(s)}</span>}
                </button>
              </li>
            ))}
          </ol>
        </div>
        {sel && data.today && (
          <DayPreview key={sel} date={sel} today={data.today} todayLabel={b.day.label} repFloor={data.rep_floor}
            onClose={() => setSel(null)}
            onChanged={sched => { if (sched) setSwapSched(sched); setSel(null); reload() }}
            onRefresh={() => { setSwapSched(null); reload() }} />
        )}
      </Section>
    </div>
  )
}

function stripMark(s: ScheduleDay): string {
  if (s.note === 'swapped') return 'swapped'
  return s.override === 'skip' ? 'skipped' : 'extra lift'
}

/** Read-only preview of another day, laid out like Today. */
function DayPreview({ date, today, todayLabel, repFloor, onClose, onChanged, onRefresh }: {
  date: string; today: string; todayLabel: string; repFloor?: number
  onClose: () => void; onChanged: (sched: ScheduleDay[] | null) => void
  /** Rest / undo on this date: Today re-fetches, the preview stays open. */
  onRefresh: () => void
}) {
  const { data, error, loading, mutate, reload } = useGym<DayData>('gym_day', { p_date: date })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [data])

  async function swap(b: Brief) {
    setBusy(true); setMsg(null)
    try {
      const sched = await rpc<ScheduleDay[]>('gym_swap_day', { p_session: b.day.label, p_date: today })
      onChanged(Array.isArray(sched) ? sched : null)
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
            {ov && <div className="gym-flags"><span className="gym-flag">{previewMark(ov)}</span></div>}
            <div className="gym-actions">
              {lifting && ov?.status !== 'skip' && b.day.label !== todayLabel && ov?.swap_with !== today && (
                <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => swap(b)}>Do this today</button>
              )}
              <DayButtons date={date} override={ov ?? null} lifting={lifting} restLabel="Rest this day"
                onDone={() => { void reload(); onRefresh() }} />
            </div>
            {msg && <p className="gym-err">{msg}</p>}
            {lifting && (b.session.length === 0
              ? <Empty>No lifts scheduled.</Empty>
              : <ol className="gym-lifts">{b.session.map(l => (
                <LiftRow key={l.sort_order} l={l} repFloor={repFloor}
                  swap={isSwappableDate(b.date, today) ? { date: b.date, onSession: s => mutate(d => withSession(d, b.date, s)) } : undefined} />
              ))}</ol>)}
            {!lifting && <Empty>{cap(b.day.kind)} day. Nothing to lift.</Empty>}
            <SkillItems items={b.skills} />
          </>
        )}
    </div>
  )
}

function previewMark(o: Override): string {
  if (o.note === 'swapped') return 'Swapped'
  return o.status === 'skip' ? 'Rest day' : 'Extra lift day'
}

function LiftRow({ l, repFloor, swap, done }: {
  l: Lift; repFloor?: number
  /** Set only for lift days inside the swap window. */
  swap?: { date: string; onSession: (s: Lift[]) => void }
  /** Today only: device-local check-off; checked rows collapse to the name. */
  done?: { checked: boolean; onToggle: () => void }
}) {
  const aim = l.target_lb !== null && l.target_lb !== undefined
    ? `${num(l.target_lb, Number(l.target_lb) % 1 ? 1 : 0)} lb, ${l.rep_low ?? repFloor ?? 8}+ reps`
    : null
  const range = l.rep_low != null && l.rep_high != null ? `${l.rep_low}–${l.rep_high} reps` : null
  const head = [l.sets ? `${l.sets} sets` : null, range].filter(Boolean).join(' · ')
  const call = l.call === 'same weight, beat reps' && l.top_reps ? `Beat ${l.top_reps}` : cap(l.call)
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
      </li>
    )
  }
  return (
    <li className="gym-lift">
      <div className={`gym-lift__head${box ? ' gym-lift__head--check' : ''}`}>
        {box}
        {name}
        {head ? <span className="faint gym-num gym-lift__sets">{head}</span> : null}
      </div>
      <p className="faint gym-small">{[cap(l.muscle), l.slot_position].filter(Boolean).join(' · ')}</p>
      {aim && <p className="gym-lift__aim">{aim}</p>}
      {l.call && <p className={l.call === 'go up' ? 'gym-lift__call is-up' : 'gym-lift__call'}>{call}</p>}
      {l.last_sets && (
        <p className="gym-small">
          <span className="faint">Last{l.last_date ? ` ${shortDay(l.last_date)}` : ''}:</span> <span className="gym-num">{l.last_sets}</span>
          {l.last_setting ? <span className="faint"> · setting {l.last_setting}</span> : null}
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

function DayActions({ data, lifting, onDone }: { data: TodayData; lifting: boolean; onDone: () => void }) {
  const ov = data.override ?? null
  if (!data.today) return null
  return (
    <div className="gym-actions">
      {ov && <span className="gym-flag">{previewMark(ov)}</span>}
      <DayButtons date={data.today} override={ov} lifting={lifting} restLabel="Rest today" allowLift onDone={onDone} />
    </div>
  )
}

/** Rest / undo for one date (Today and previews). A lift day always gets
 *  Rest, swapped or carried forward included (gym_set_day 'skip' pushes
 *  every later session back one lift day). A rested day gets Undo rest
 *  ('clear' restores the original schedule, swaps included). A swapped or
 *  extra lift day keeps its own Undo next to Rest. */
function DayButtons({ date, override: ov, lifting, restLabel, allowLift, onDone }: {
  date: string; override: Override | null; lifting: boolean; restLabel: string
  /** Today only: "Lift today" on a plain rest day. */
  allowLift?: boolean
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function act(action: 'skip' | 'lift' | 'clear') {
    if (action === 'skip' && !window.confirm(`Rest ${longDay(date)}? Every later lift day moves back one.`)) return
    setBusy(true); setErr(null)
    try { await rpc('gym_set_day', { p_action: action, p_date: date }); onDone() }
    catch (e) { setErr(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  const rested = ov?.status === 'skip'
  return (
    <>
      {rested ? (
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('clear')}>{ov?.note === 'swapped' ? 'Undo swap' : 'Undo rest'}</button>
      ) : lifting ? (
        <>
          <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('skip')}>{restLabel}</button>
          {ov && <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('clear')}>{ov.note === 'swapped' ? 'Undo swap' : 'Undo'}</button>}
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
