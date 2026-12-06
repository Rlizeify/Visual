// Body: weight chart (daily dots, 7-day average, weekly gain band) and the
// weekly review table from coach.v_weekly_review.

import { useMemo, useState } from 'react'
import { useGym, type BodyData } from '../lib/api'
import { addDays, dayNum, isoFromDay, monthDay, num, shortDay, signedPct } from '../lib/format'
import LineChart, { type BandPt } from '../components/LineChart'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'

const RANGES = [
  { key: '4w', label: '4 weeks', days: 28 },
  { key: '3m', label: '3 months', days: 91 },
  { key: '1y', label: '1 year', days: 365 },
  { key: 'all', label: 'All', days: Infinity },
] as const
type RangeKey = (typeof RANGES)[number]['key']

export default function BodyTab() {
  const { data, error, loading, reload } = useGym<BodyData>('gym_body')
  const [range, setRange] = useState<RangeKey>('3m')

  const view = useMemo(() => {
    if (!data?.trend || !data.today) return null
    const days = RANGES.find(r => r.key === range)!.days
    const start = Number.isFinite(days) ? addDays(data.today, -days) : '0000-00-00'
    const rows = data.trend.filter(t => t.d >= start)
    const dots = rows.filter(t => t.w !== null).map(t => ({ d: t.d, y: Number(t.w) }))
    const line = rows.filter(t => t.avg7 !== null).map(t => ({ d: t.d, y: Number(t.avg7) }))

    // Target band: from the later of the range start and the current
    // targets' start, the 7-day average grows low..high % per week.
    let band: BandPt[] = []
    const b = data.band
    if (b && line.length) {
      const from = data.targets?.effective_from && data.targets.effective_from > start ? data.targets.effective_from : start
      const anchor = line.find(p => p.d >= from) ?? line[line.length - 1]
      const a0 = dayNum(anchor.d), a1 = dayNum(data.today)
      if (a1 > a0) {
        const step = Math.max(1, Math.round((a1 - a0) / 40))
        for (let n = a0; n <= a1; n += step) {
          const wk = (n - a0) / 7
          band.push({ d: isoFromDay(n), lo: anchor.y * (1 + b.low_pct / 100) ** wk, hi: anchor.y * (1 + b.high_pct / 100) ** wk })
        }
        if (dayNum(band[band.length - 1].d) !== a1) {
          const wk = (a1 - a0) / 7
          band.push({ d: data.today, lo: anchor.y * (1 + b.low_pct / 100) ** wk, hi: anchor.y * (1 + b.high_pct / 100) ** wk })
        }
      } else band = []
    }
    return { dots, line, band }
  }, [data, range])

  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.trend || !view) return <Loading />

  const byDate = new Map(data.trend.map(t => [t.d, t]))
  const latest = [...data.trend].reverse().find(t => t.w !== null)
  const week = data.weekly?.[0]
  const thisYear = data.today ? Number(data.today.slice(0, 4)) : undefined

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />

      <div className="gym-stats">
        <div className="gym-stat">
          <span className="gym-stat__value">{num(latest?.w, 1)}</span>
          <span className="gym-stat__label">lb{latest ? ` · ${shortDay(latest.d)}` : ''}</span>
        </div>
        <div className="gym-stat">
          <span className="gym-stat__value">{num(latest?.avg7, 1)}</span>
          <span className="gym-stat__label">7-day avg</span>
        </div>
        <div className="gym-stat">
          <span className="gym-stat__value">{signedPct(week?.pct_change)}</span>
          <span className="gym-stat__label">this week · goal +{data.band?.low_pct}–{data.band?.high_pct}%</span>
        </div>
      </div>
      {week?.calorie_call && <p className="gym-call"><span className="faint">Calorie call:</span> {week.calorie_call}</p>}

      <Section title="Weight">
        <div className="gym-seg" role="radiogroup" aria-label="Range">
          {RANGES.map(r => (
            <button key={r.key} type="button" role="radio" aria-checked={range === r.key}
              className={`gym-seg__btn${range === r.key ? ' is-on' : ''}`} onClick={() => setRange(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
        <LineChart
          dots={view.dots}
          line={view.line}
          band={view.band}
          yLabel={v => num(v, 0)}
          ariaLabel="Body weight with 7-day average and weekly gain band"
          readout={d => {
            const t = byDate.get(d)
            return (
              <>
                <strong>{monthDay(d, thisYear)}</strong>
                {t?.w != null && <> · {num(t.w, 1)} lb</>}
                {t?.avg7 != null && <span className="faint"> · avg {num(t.avg7, 1)}</span>}
              </>
            )
          }}
        />
        <p className="gym-legend faint">
          <span><i className="gym-legend__dot" /> daily</span>
          <span><i className="gym-legend__line" /> 7-day avg</span>
          {view.band.length > 0 && <span><i className="gym-legend__band" /> +{data.band?.low_pct}–{data.band?.high_pct}%/wk</span>}
        </p>
      </Section>

      <Section title="Weekly review">
        {!data.weekly?.length ? <Empty>No weeks yet.</Empty> : (
          <div className="table-wrap">
            <table className="table table--stack gym-table">
              <thead>
                <tr><th>Week of</th><th>Avg weight</th><th>Change</th><th>Avg kcal</th><th>Workouts</th><th>Call</th></tr>
              </thead>
              <tbody>
                {data.weekly.slice(0, 26).map(w => (
                  <tr key={w.week_of}>
                    <td data-label="Week of">{monthDay(w.week_of, thisYear)}</td>
                    <td data-label="Avg weight" className="gym-num"><span>{num(w.avg_weight_lb, 1)}<span className="faint"> ({w.weigh_ins})</span></span></td>
                    <td data-label="Change" className="gym-num">{signedPct(w.pct_change)}</td>
                    <td data-label="Avg kcal" className="gym-num">
                      <span>{w.avg_kcal == null ? '–' : num(w.avg_kcal)}{w.avg_target_kcal != null && <span className="faint"> / {num(w.avg_target_kcal)}</span>}</span>
                    </td>
                    <td data-label="Workouts" className="gym-num">{w.workouts ?? 0}</td>
                    <td data-label="Call">{w.calorie_call ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  )
}
