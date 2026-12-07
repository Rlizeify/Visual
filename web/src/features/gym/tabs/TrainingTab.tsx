// Training: Muscle / Position filters, rotation board (muscle ×
// position, current highlighted, keepers starred, days since PR), tap an
// exercise for its score chart and sessions; then recent pain and the
// workout log (holds show seconds; skill work in teal).

import { useMemo, useState } from 'react'
import { useGym, type BoardExercise, type LoggedSet, type Session, type TrainingData } from '../lib/api'
import { cap, monthDay, num, shortDay } from '../lib/format'
import LineChart from '../components/LineChart'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'

const POSITIONS = ['lengthened', 'shortened', 'neutral']

export default function TrainingTab() {
  const { data, error, loading, reload } = useGym<TrainingData>('gym_training')
  const [open, setOpen] = useState<number | null>(null)
  const [logCount, setLogCount] = useState(10)
  const [muscle, setMuscle] = useState('all')
  const [position, setPosition] = useState('all')

  const sessionsBy = useMemo(() => {
    const m = new Map<number, Session[]>()
    for (const s of data?.sessions ?? []) {
      const a = m.get(s.exercise_id) ?? []
      a.push(s)
      m.set(s.exercise_id, a)
    }
    return m
  }, [data])

  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.board) return <Loading />
  const thisYear = data.today ? Number(data.today.slice(0, 4)) : undefined
  const board = data.board
    .filter(m => muscle === 'all' || m.muscle.toLowerCase() === muscle.toLowerCase())
    .map(m => position === 'all' ? m : { ...m, exercises: m.exercises.filter(e => (e.position_key ?? 'none') === position) })
    .filter(m => m.exercises.length > 0)
  const muscles = data.filters?.muscles ?? [...new Set(data.board.map(m => m.muscle))]
  const positions = data.filters?.positions ?? ['lengthened', 'neutral', 'shortened', 'none']
  const workouts = data.workouts ?? []

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />

      <div className="gym-filters">
        <label>
          Muscle
          <select className="select" value={muscle} onChange={e => setMuscle(e.target.value)}>
            <option value="all">All</option>
            {muscles.map(m => <option key={m} value={m}>{cap(m)}</option>)}
          </select>
        </label>
        <label>
          Position
          <select className="select" value={position} onChange={e => setPosition(e.target.value)}>
            <option value="all">All</option>
            {positions.map(p => <option key={p} value={p}>{positionLabel(p)}</option>)}
          </select>
        </label>
      </div>

      <Section title="Rotation">
        {board.length === 0 ? <Empty>{muscle === 'all' && position === 'all' ? 'No exercises yet.' : 'No exercises match these filters.'}</Empty> : (
          <div className="gym-board">
            {board.map(m => {
              const pos = (e: BoardExercise) => e.position || (e.position_key === 'none' ? 'fixed' : 'other')
              const positions = [...POSITIONS, ...new Set(m.exercises.map(pos).filter(p => !POSITIONS.includes(p)))]
                .filter(p => m.exercises.some(e => pos(e) === p))
              return (
                <div key={m.muscle} className="gym-card gym-muscle">
                  <h3 className="gym-muscle__name">{cap(m.muscle)}</h3>
                  {positions.map(p => (
                    <div key={p} className="gym-pos">
                      <p className="gym-pos__label faint">{cap(p)}</p>
                      <ul className="gym-pos__list">
                        {m.exercises.filter(e => pos(e) === p).map(e => (
                          <ExerciseItem key={e.id} e={e} open={open === e.id}
                            onToggle={() => setOpen(open === e.id ? null : e.id)}
                            sessions={sessionsBy.get(e.id) ?? []} thisYear={thisYear} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </Section>

      <Section title="Pain notes, last 60 days">
        {!data.pain?.length ? <Empty>No pain logged.</Empty> : (
          <ul className="gym-list">
            {data.pain.map((p, i) => (
              <li key={i} className="gym-list__row">
                <span>{p.exercise}{p.location ? <span className="faint"> · {p.location}</span> : null}{p.note ? <span className="faint"> · {p.note}</span> : null}</span>
                <span className="faint">{shortDay(p.d)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Workout log">
        {workouts.length === 0 ? <Empty>No workouts logged.</Empty> : (
          <div className="stack gym-tight">
            {workouts.slice(0, logCount).map(w => (
              <details key={w.id} className="gym-card gym-workout">
                <summary>
                  <span><strong>{shortDay(w.d)}</strong> · {w.label ?? 'Workout'}</span>
                  <span className="faint">{w.gym ?? ''}</span>
                </summary>
                {w.notes && <p className="muted gym-small">{w.notes}</p>}
                <ul className="gym-workout__list">
                  {w.exercises.map(x => (
                    <li key={x.exercise_id}>
                      <p className={x.is_skill ? 'gym-skill-text' : undefined}>
                        {x.name}
                        {x.comparable === false && <span className="gym-flag">not comparable</span>}
                        {x.increase_next && <span className="gym-flag is-pos">go up next</span>}
                      </p>
                      <p className="gym-num gym-small">{x.sets.map(setText).join(', ') || '–'}</p>
                      {(x.setting || x.notes) && (
                        <p className="faint gym-small">{[x.setting && `setting ${x.setting}`, x.notes].filter(Boolean).join(' · ')}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
            {logCount < workouts.length && (
              <div><button type="button" className="btn btn--sm" onClick={() => setLogCount(c => c + 20)}>Show more</button></div>
            )}
          </div>
        )}
      </Section>
    </div>
  )
}

const positionLabel = (p: string) => (p === 'none' ? 'Fixed' : cap(p))

function setText(s: LoggedSet): string {
  const w = s.lb === null ? 'BW' : num(s.lb, Number(s.lb) % 1 ? 1 : 0)
  // Holds log seconds, not reps.
  const amt = s.sec != null ? `${num(s.sec)}s` : `${s.reps ?? '?'}`
  const body = s.sec != null && s.lb === null ? amt : `${w}×${amt}`
  let t = `${s.warmup ? 'w ' : ''}${body}${s.fail ? 'f' : ''}`
  if (s.partials) t += `+${s.partials}p`
  if (s.pain) t += ` (pain${s.pain_location ? `: ${s.pain_location}` : ''})`
  return t
}

function ExerciseItem({ e, open, onToggle, sessions, thisYear }: {
  e: BoardExercise; open: boolean; onToggle: () => void; sessions: Session[]; thisYear?: number
}) {
  const pts = sessions.filter(s => s.score !== null).map(s => ({ d: s.d, y: Number(s.score) }))
  const byDate = new Map(sessions.map(s => [s.d, s]))
  return (
    <li className={`gym-ex${e.is_current ? ' is-current' : ''}`}>
      <button type="button" className="gym-ex__btn" aria-expanded={open} onClick={onToggle}>
        <span className="gym-ex__name">
          {e.name}{e.keeper && <span className="gym-star" aria-label="Keeper"> ★</span>}
        </span>
        <span className="gym-ex__meta faint">
          {e.is_current
            ? (e.days_since_pr != null ? `${e.days_since_pr}d since PR` : 'current')
            : `${sessions.length || 'no'} session${sessions.length === 1 ? '' : 's'}`}
          {e.plateaued && <span className="gym-flag is-neg">plateau</span>}
        </span>
      </button>
      {open && (
        <div className="gym-ex__detail">
          {pts.length === 0 ? <Empty>No scored sessions yet.</Empty> : (
            <LineChart
              dots={pts}
              line={pts.length > 1 ? pts : []}
              height={170}
              yLabel={v => num(v, 0)}
              ariaLabel={`${e.name} score by session`}
              readout={d => {
                const s = byDate.get(d)
                return <><strong>{monthDay(d, thisYear)}</strong>{s?.best_set ? <> · {s.best_set}</> : null}{s?.score != null && <span className="faint"> · score {num(s.score, 1)}</span>}</>
              }}
            />
          )}
          {sessions.length > 0 && (
            <ul className="gym-list">
              {[...sessions].reverse().map(s => (
                <li key={s.d} className="gym-list__row">
                  <span>{shortDay(s.d)} <span className="faint">· {s.sets} sets</span></span>
                  <span className="gym-num">{s.best_set ?? ''}{s.e1rm != null && <span className="faint"> · e1RM {num(s.e1rm, 1)}</span>}</span>
                </li>
              ))}
            </ul>
          )}
          {e.current_since && <p className="faint gym-small">Current since {shortDay(e.current_since)}{e.all_time_best != null ? ` · best ${num(e.all_time_best, 1)}` : ''}</p>}
        </div>
      )}
    </li>
  )
}
