// Today: modeled on the 4:08 AM email. Day + headline, quick inputs
// (weight, skip/lift), alerts, lifts with aim and last time, meals,
// use-up item, recent pain, next 7 days.

import { useState, type FormEvent } from 'react'
import { rpc, useGym, type Lift, type TodayData } from '../lib/api'
import { cap, longDay, num, shortDay, slotLabel, wallTime } from '../lib/format'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'

export default function TodayTab() {
  const { data, error, loading, reload } = useGym<TodayData>('gym_today')
  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.brief) return <Loading />
  const b = data.brief
  const lifting = b.day.kind === 'lift'
  const goUp = b.session.filter(l => l.call === 'go up').length

  const headline = lifting
    ? `${b.session.length} lift${b.session.length === 1 ? '' : 's'}${goUp ? ` · ${goUp} go up` : ''}`
    : `${cap(b.day.kind)} day`
  const mealKcal = b.meals_today.reduce((s, m) => s + (Number(m.kcal) || 0), 0)
  const mealProtein = b.meals_today.reduce((s, m) => s + (Number(m.protein_g) || 0), 0)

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

      <WeightCard data={data} onDone={reload} />

      {(b.alerts.length > 0 || b.training_alert?.systemic_stall) && (
        <Section title="Alerts">
          <div className="stack gym-tight">
            {b.training_alert?.systemic_stall && (
              <p className="alert alert--warn">
                Systemic stall: {b.training_alert.plateaued_lifts} lifts plateaued
                {b.training_alert.plateaued_exercises?.length ? ` (${b.training_alert.plateaued_exercises.join(', ')})` : ''}.
              </p>
            )}
            {b.alerts.map((a, i) => (
              <p key={i} className="alert alert--warn"><span><strong>{cap(a.area)}:</strong> {a.message}</span></p>
            ))}
          </div>
        </Section>
      )}

      {lifting && (
        <Section title="Lifts">
          {b.session.length === 0
            ? <Empty>No lifts scheduled.</Empty>
            : <ol className="gym-lifts">{b.session.map(l => <LiftRow key={l.sort_order} l={l} repFloor={data.rep_floor} />)}</ol>}
        </Section>
      )}

      <Section title="Meals" aside={b.meals_today.length ? <span className="faint gym-num">{num(mealKcal)} kcal · {num(mealProtein)} g protein</span> : null}>
        {b.meals_today.length === 0
          ? <Empty>No meals planned for today.</Empty>
          : (
            <ul className="gym-list">
              {b.meals_today.map((m, i) => (
                <li key={i} className="gym-list__row">
                  <span><span className="faint">{slotLabel(m.slot)}</span> {m.meal ?? ''}</span>
                  <span className="gym-num">{num(m.kcal)} kcal · {num(m.protein_g)} g</span>
                </li>
              ))}
            </ul>
          )}
        {b.targets && <p className="faint gym-small">Target {num(b.targets.kcal)} kcal · {num(b.targets.protein_g)} g protein. Shakes and milk are on the Food tab.</p>}
      </Section>

      {b.use_up_today && (
        <Section title="Use up today">
          <div className="gym-card">
            <p><strong>{b.use_up_today.name}</strong> <span className="faint">· {num(b.use_up_today.on_hand)} {b.use_up_today.base_unit} on hand</span></p>
            {b.use_up_today.how && <p className="muted gym-small">{b.use_up_today.how}</p>}
          </div>
        </Section>
      )}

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
            {(data.schedule ?? []).map(s => (
              <li key={s.on_date} className={`gym-strip__day${s.on_date === data.today ? ' is-today' : ''}${s.override ? ` is-${s.override}` : ''}`}>
                <span className="gym-strip__dow">{s.dow}</span>
                <span className="gym-strip__label">{s.label}</span>
                {s.override && <span className="gym-strip__mark">{s.override === 'skip' ? 'skipped' : 'extra lift'}</span>}
              </li>
            ))}
          </ol>
        </div>
      </Section>
    </div>
  )
}

function LiftRow({ l, repFloor }: { l: Lift; repFloor?: number }) {
  const aim = l.target_lb !== null && l.target_lb !== undefined
    ? `${num(l.target_lb, Number(l.target_lb) % 1 ? 1 : 0)} lb, ${repFloor ?? 8}+ reps`
    : null
  return (
    <li className="gym-lift">
      <div className="gym-lift__head">
        <span className="gym-lift__name">
          {l.exercise}
          {l.keeper && <span className="gym-star" title="Keeper" aria-label="Keeper"> ★</span>}
        </span>
        {l.sets ? <span className="faint gym-num">{l.sets} sets</span> : null}
      </div>
      <p className="faint gym-small">{[cap(l.muscle), l.slot_position].filter(Boolean).join(' · ')}</p>
      {aim && <p className="gym-lift__aim">{aim}</p>}
      {l.call && <p className={l.call === 'go up' ? 'gym-lift__call is-up' : 'gym-lift__call'}>{cap(l.call)}</p>}
      {l.last_sets && (
        <p className="gym-small">
          <span className="faint">Last{l.last_date ? ` ${shortDay(l.last_date)}` : ''}:</span> <span className="gym-num">{l.last_sets}</span>
          {l.last_setting ? <span className="faint"> · setting {l.last_setting}</span> : null}
        </p>
      )}
      {(l.pain_last_time || l.light_headed_before || l.plateaued) && (
        <div className="gym-flags">
          {l.pain_last_time && <span className="gym-flag is-danger">Pain last time</span>}
          {l.light_headed_before && <span className="gym-flag is-warn">Light-headed before</span>}
          {l.plateaued && <span className="gym-flag is-warn">Plateau</span>}
        </div>
      )}
      {l.cues && <p className="muted gym-small">{l.cues}</p>}
    </li>
  )
}

function DayActions({ data, lifting, onDone }: { data: TodayData; lifting: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const ov = data.override

  async function act(action: 'skip' | 'lift' | 'clear') {
    if (action === 'skip' && !window.confirm('Skip today? Every later lift day moves back one.')) return
    setBusy(true); setErr(null)
    try { await rpc('gym_set_day', { p_action: action }); onDone() }
    catch (e) { setErr(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  return (
    <div className="gym-actions">
      {ov ? (
        <>
          <span className="gym-flag">{ov.status === 'skip' ? 'Skipped' : 'Extra lift day'}</span>
          <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('clear')}>Undo</button>
        </>
      ) : lifting ? (
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('skip')}>Skip today</button>
      ) : (
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => act('lift')}>Lift today</button>
      )}
      {err && <span className="gym-err">{err}</span>}
    </div>
  )
}

function WeightCard({ data, onDone }: { data: TodayData; onDone: () => void }) {
  const w = data.brief?.weight
  const logged = data.weighed_today
  const [editing, setEditing] = useState(!logged)
  const [val, setVal] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = Number(val)
    if (!Number.isFinite(n) || n < 80 || n > 400) { setErr('Enter a weight between 80 and 400 lb.'); return }
    setBusy(true); setErr(null)
    try {
      await rpc('gym_log_weight', { p_weight_lb: n })
      setVal(''); setEditing(false); onDone()
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Failed') }
    finally { setBusy(false) }
  }

  return (
    <Section title="Weight">
      <div className="gym-stats">
        <div className="gym-stat">
          <span className="gym-stat__value">{num(w?.weight_lb, 1)}</span>
          <span className="gym-stat__label">lb{w?.metric_date && w.metric_date !== data.today ? ` · ${shortDay(w.metric_date)}` : ''}</span>
        </div>
        <div className="gym-stat">
          <span className="gym-stat__value">{num(w?.avg7_lb, 1)}</span>
          <span className="gym-stat__label">7-day avg · {w?.weigh_ins_7d ?? 0} weigh-in{w?.weigh_ins_7d === 1 ? '' : 's'}</span>
        </div>
      </div>
      {logged && !editing ? (
        <p className="gym-small">
          <span className="faint">Logged today:</span> {num(logged.weight_lb, 1)} lb{logged.weighed_at ? ` at ${wallTime(logged.weighed_at)}` : ''}{' '}
          <button type="button" className="link-btn" onClick={() => setEditing(true)}>Change</button>
        </p>
      ) : (
        <form className="gym-inline-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="gym-weight">Today&apos;s weight in pounds</label>
          <input id="gym-weight" className="input" inputMode="decimal" placeholder="Today's weight (lb)"
            value={val} onChange={e => setVal(e.target.value)} autoComplete="off" />
          <button type="submit" className="btn btn--primary" disabled={busy || !val}>Log</button>
          {logged && <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>Cancel</button>}
        </form>
      )}
      {err && <p className="gym-err">{err}</p>}
    </Section>
  )
}
