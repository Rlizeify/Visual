// Food: planned meals by day with day totals vs target; tick a meal as
// eaten (writes food_log); planned vs eaten once food_log has rows.

import { useState } from 'react'
import { rpc, useGym, type FoodData, type PlannedMeal } from '../lib/api'
import { addDays, num, shortDay, slotLabel } from '../lib/format'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'

export default function FoodTab() {
  // null = this week (SQL starts it at coach.today_local()).
  const [from, setFrom] = useState<string | null>(null)
  const { data, error, loading, reload } = useGym<FoodData>('gym_food', from ? { p_from: from, p_to: addDays(from, 6) } : undefined)

  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.days) return <Loading />
  const t = data.targets
  const actual = new Map((data.actual ?? []).map(a => [a.day, a]))
  const anyPlanned = data.days.some(d => d.meals.length > 0)
  const realToday = data.today ?? ''
  const shift = (weeks: number) => data.from && setFrom(addDays(data.from, weeks * 7))

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />

      <div className="gym-weeknav">
        <button type="button" className="btn btn--sm" disabled={loading} onClick={() => shift(-1)}>Previous</button>
        <span className="gym-num">{data.from && shortDay(data.from)} – {data.to && shortDay(data.to)}</span>
        <button type="button" className="btn btn--sm" disabled={loading} onClick={() => shift(1)}>Next</button>
      </div>
      {from !== null && <div><button type="button" className="link-btn" onClick={() => setFrom(null)}>Back to this week</button></div>}

      {t && <p className="faint gym-small">Target {num(t.kcal)} kcal · {num(t.protein_g)} g protein a day.</p>}

      {!anyPlanned ? <Empty>No meals planned for these days yet.</Empty> : data.days.map(d => {
        const a = actual.get(d.d)
        const ateSomething = a && a.actual_kcal != null && Number(a.actual_kcal) > 0
        return (
          <Section key={d.d} title={d.d === realToday ? `Today · ${shortDay(d.d)}` : shortDay(d.d)}
            aside={d.meals.length ? (
              <span className="gym-num gym-small">
                <span className={t && Number(d.kcal) < t.kcal * 0.95 ? 'gym-under' : ''}>{num(d.kcal)}</span>
                {t && <span className="faint"> / {num(t.kcal)}</span>} kcal ·{' '}
                <span className={t && Number(d.protein_g) < t.protein_g ? 'gym-under' : ''}>{num(d.protein_g)}</span>
                {t && <span className="faint"> / {num(t.protein_g)}</span>} g
              </span>
            ) : null}>
            {d.meals.length === 0 ? <Empty>Nothing planned.</Empty> : (
              <ul className="gym-list">
                {d.meals.map(m => <MealRow key={m.slot + m.name} m={m} canTick={d.d <= realToday} onDone={reload} />)}
              </ul>
            )}
            {ateSomething && (
              <p className="gym-small">
                <span className="faint">Eaten:</span> <span className="gym-num">{num(a.actual_kcal)} kcal · {num(a.actual_protein_g)} g protein</span>
              </p>
            )}
          </Section>
        )
      })}
      {(data.logged ?? 0) === 0 && anyPlanned && (
        <p className="faint gym-small">Nothing logged as eaten this week yet. Tick a meal, or send NetDiary screenshots in chat.</p>
      )}
    </div>
  )
}

function MealRow({ m, canTick, onDone }: { m: PlannedMeal; canTick: boolean; onDone: () => void }) {
  const [eaten, setEaten] = useState(m.eaten)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)

  async function toggle() {
    const next = !eaten
    setEaten(next); setBusy(true); setErr(false)
    try { await rpc('gym_meal_eaten', { p_plan_ids: m.plan_ids, p_eaten: next }); onDone() }
    catch { setEaten(!next); setErr(true) }
    finally { setBusy(false) }
  }

  return (
    <li className="gym-list__row gym-meal">
      {canTick ? (
        <button type="button" className={`gym-check${eaten ? ' is-on' : ''}`} aria-pressed={eaten} disabled={busy}
          aria-label={`${eaten ? 'Untick' : 'Tick'} ${m.name} as eaten`} onClick={toggle}>
          <span aria-hidden>{eaten ? '✓' : ''}</span>
        </button>
      ) : <span className="gym-check is-off" aria-hidden />}
      <span className="gym-meal__name">
        <span className="faint">{slotLabel(m.slot)}</span> {m.name}
        {err && <span className="gym-err"> Couldn&apos;t save.</span>}
      </span>
      <span className="gym-num">{num(m.kcal)} kcal · {num(m.protein_g)} g</span>
    </li>
  )
}
