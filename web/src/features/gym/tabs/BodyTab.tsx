// Body: weigh-in on top, weight chart (daily dots, 7-day average, weekly
// gain band), this week's review card, and tape measurements (latest,
// per-site charts, Navy body-fat estimate, add form).

import { useMemo, useState, type FormEvent } from 'react'
import { logMeasurements, rpc, useGym, type BodyData, type LatestMeasure, type MeasureEntry, type Measurements, type WeekReview } from '../lib/api'
import { addDays, cap, dayNum, isoFromDay, monthDay, num, shortDay, signedPct } from '../lib/format'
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
  const { data, error, loading, reload, mutate } = useGym<BodyData>('gym_body')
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
  const week = data.this_week ?? data.weekly?.[0] ?? null
  const weighedToday = data.today ? byDate.get(data.today)?.w ?? null : null
  const thisYear = data.today ? Number(data.today.slice(0, 4)) : undefined

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />

      <Section title="Weigh-in">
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
        <WeighIn logged={weighedToday} onDone={reload} />
        {week?.calorie_call && <p className="gym-call"><span className="faint">Calorie call:</span> {week.calorie_call}</p>}
      </Section>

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

      <Section title="This week">
        {!week ? <Empty>No weeks yet.</Empty> : <WeekCard w={week} thisYear={thisYear} />}
      </Section>

      {data.measurements && data.today && (
        <MeasurementsSection m={data.measurements} today={data.today} thisYear={thisYear}
          onSaved={m => mutate(d => ({ ...d, measurements: m }))} />
      )}
    </div>
  )
}

function WeighIn({ logged, onDone }: { logged: number | null; onDone: () => void }) {
  const [editing, setEditing] = useState(false)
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
    <>
      {logged != null && !editing ? (
        <p className="gym-small">
          <span className="faint">Logged today:</span> {num(logged, 1)} lb{' '}
          <button type="button" className="link-btn" onClick={() => setEditing(true)}>Change</button>
        </p>
      ) : (
        <form className="gym-inline-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="gym-weight">Today&apos;s weight in pounds</label>
          <input id="gym-weight" className="input" inputMode="decimal" placeholder="Today's weight (lb)"
            value={val} onChange={e => setVal(e.target.value)} autoComplete="off" />
          <button type="submit" className="btn btn--primary" disabled={busy || !val}>Log</button>
          {logged != null && <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>Cancel</button>}
        </form>
      )}
      {err && <p className="gym-err">{err}</p>}
    </>
  )
}

function WeekCard({ w, thisYear }: { w: WeekReview; thisYear?: number }) {
  return (
    <div className="gym-card stack gym-tight">
      <p className="faint gym-small">Week of {monthDay(w.week_of, thisYear)}</p>
      <div className="gym-stats">
        <div className="gym-stat">
          <span className="gym-stat__value">{num(w.avg_weight_lb, 1)}</span>
          <span className="gym-stat__label">avg lb · {w.weigh_ins} weigh-in{w.weigh_ins === 1 ? '' : 's'}</span>
        </div>
        <div className="gym-stat">
          <span className="gym-stat__value">{signedPct(w.pct_change)}</span>
          <span className="gym-stat__label">change</span>
        </div>
        <div className="gym-stat">
          <span className="gym-stat__value">{w.avg_kcal == null ? '–' : num(w.avg_kcal)}</span>
          <span className="gym-stat__label">avg kcal{w.avg_target_kcal != null ? ` / ${num(w.avg_target_kcal)}` : ''}</span>
        </div>
        <div className="gym-stat">
          <span className="gym-stat__value">{w.workouts ?? 0}</span>
          <span className="gym-stat__label">workouts</span>
        </div>
      </div>
    </div>
  )
}

// ---- Measurements ----------------------------------------------------

type Side = 'L' | 'R' | null
const mKey = (site: string, side: Side) => `${site}|${side ?? ''}`

function inches(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '–'
  return `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}″`
}

function Change({ n, label }: { n: number | null | undefined; label: string }) {
  if (n == null) return null
  const v = Number(n)
  const cls = v > 0 ? 'gym-up' : v < 0 ? 'gym-down' : 'faint'
  const txt = `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  return <span className={`gym-num ${cls}`}> {txt} <span className="faint">{label}</span></span>
}

function siteName(site: string, side: Side, flexed: boolean): string {
  return `${cap(site)}${side ? ` ${side}` : ''}${flexed ? ' (flexed)' : ''}`
}

function MeasurementsSection({ m, today, thisYear, onSaved }: {
  m: Measurements; today: string; thisYear?: number; onSaved: (m: Measurements) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const latest = new Map(m.latest.map(l => [mKey(l.site, l.side), l]))
  const rows: { key: string; site: string; side: Side; flexed: boolean; l: LatestMeasure | undefined }[] = []
  for (const s of m.sites) {
    for (const side of (s.sided ? ['L', 'R'] : [null]) as Side[]) {
      const key = mKey(s.site, side)
      rows.push({ key, site: s.site, side, flexed: !!s.flexed, l: latest.get(key) })
    }
  }
  const shown = rows.filter(r => r.l)
  const bf = m.body_fat

  return (
    <Section title="Measurements" aside={!adding ? <button type="button" className="btn btn--sm" onClick={() => setAdding(true)}>Add measurements</button> : null}>
      {adding && <MeasureForm m={m} today={today} onCancel={() => setAdding(false)} onSaved={x => { onSaved(x); setAdding(false) }} />}

      <div className="gym-card stack gym-tight">
        <p className="faint gym-small">Body fat</p>
        {bf ? (
          <>
            <p><span className="gym-bodyfat__value">{num(bf.body_fat_pct, 1)}%</span> <span className="faint gym-small">(Navy method estimate, ±3–4%)</span></p>
            <p className="faint gym-small">Neck {inches(bf.neck_in)} · navel {inches(bf.navel_in)} · height {inches(bf.height_in)} · {shortDay(bf.measured_on)}</p>
          </>
        ) : <p className="muted gym-small">Add neck and navel to estimate.</p>}
      </div>

      {shown.length === 0 ? <Empty>No measurements yet.</Empty> : (
        <ul className="gym-measure">
          {shown.map(r => {
            const l = r.l!
            const isOpen = open === r.key
            const pts = m.history
              .filter(h => h.site === r.site && (h.side ?? null) === r.side)
              .map(h => ({ d: h.d, y: Number(h.inches) }))
              .sort((a, b) => (a.d < b.d ? -1 : 1))
            const name = siteName(r.site, r.side, r.flexed)
            return (
              <li key={r.key}>
                <button type="button" className="gym-measure__btn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.key)}>
                  <span>{name} <span className="faint">· {shortDay(l.measured_on)}</span></span>
                  <span className="gym-measure__val">
                    <strong className="gym-num">{inches(l.inches)}</strong>
                    {l.first_on && l.first_on !== l.measured_on && <Change n={l.change_since_first} label="since first" />}
                    {l.prev_on && <Change n={l.change_since_prev} label="since last" />}
                  </span>
                </button>
                {isOpen && (
                  <div className="gym-measure__chart">
                    <LineChart dots={pts} line={pts.length > 1 ? pts : []} height={160}
                      yLabel={v => num(v, 1)} ariaLabel={`${name} in inches over time`}
                      readout={d => {
                        const p = pts.find(x => x.d === d)
                        return <><strong>{monthDay(d, thisYear)}</strong>{p && <> · {inches(p.y)}</>}</>
                      }} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

function MeasureForm({ m, today, onCancel, onSaved }: {
  m: Measurements; today: string; onCancel: () => void; onSaved: (m: Measurements) => void
}) {
  const [date, setDate] = useState(today)
  // Typed values per site|side; untouched fields fall back to that date's saved value.
  const [vals, setVals] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const minDate = addDays(today, -60)

  const saved = useMemo(() => {
    const r = new Map<string, number>()
    for (const h of m.history) if (h.d === date) r.set(mKey(h.site, h.side ?? null), Number(h.inches))
    return r
  }, [m.history, date])

  const value = (k: string) => vals[k] ?? (saved.has(k) ? String(saved.get(k)) : '')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (date < minDate || date > today) { setErr('Pick a date in the last 60 days.'); return }
    const entries: MeasureEntry[] = []
    for (const s of m.sites) {
      for (const side of (s.sided ? ['L', 'R'] : [null]) as Side[]) {
        const k = mKey(s.site, side)
        if (!(k in vals)) continue
        const raw = vals[k].trim()
        const flexed = s.site === 'biceps' || !!s.flexed
        if (raw === '') {
          if (saved.has(k)) entries.push({ site: s.site, side, flexed, inches: null })
          continue
        }
        const n = Number(raw)
        if (!Number.isFinite(n) || n <= 0 || n > 100) { setErr(`${siteName(s.site, side, false)}: enter inches.`); return }
        if (saved.get(k) !== n) entries.push({ site: s.site, side, flexed, inches: n })
      }
    }
    if (!entries.length) { setErr('Nothing to save.'); return }
    setBusy(true); setErr(null)
    try { onSaved(await logMeasurements(date, entries)) }
    catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Failed') }
    finally { setBusy(false) }
  }

  return (
    <form className="gym-card stack gym-tight" onSubmit={submit}>
      <div className="gym-inline-form">
        <label htmlFor="gym-mdate" className="faint gym-small">Date</label>
        <input id="gym-mdate" className="input" type="date" min={minDate} max={today} value={date}
          onChange={e => { setDate(e.target.value || today); setVals({}) }} />
      </div>
      <div className="gym-mform">
        {m.sites.map(s => (
          <div key={s.site} className="gym-mform__row">
            <span>{cap(s.site)}{s.site === 'biceps' || s.flexed ? <span className="faint"> (flexed)</span> : null}</span>
            <span className="gym-mform__inputs">
              {(s.sided ? ['L', 'R'] : [null]).map(side => {
                const k = mKey(s.site, side as Side)
                return (
                  <input key={k} className="input" inputMode="decimal" autoComplete="off"
                    placeholder={side ? `${side} in` : 'in'}
                    aria-label={`${cap(s.site)}${side ? ` ${side === 'L' ? 'left' : 'right'}` : ''}, inches`}
                    value={value(k)} onChange={e => setVals(v => ({ ...v, [k]: e.target.value }))} />
                )
              })}
            </span>
          </div>
        ))}
      </div>
      {err && <p className="gym-err" role="alert">{err}</p>}
      <p className="faint gym-small">Only changed fields are sent. Clear a saved value to delete it.</p>
      <div className="gym-actions">
        <button type="submit" className="btn btn--primary" disabled={busy}>Save</button>
        <button type="button" className="btn btn--ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
