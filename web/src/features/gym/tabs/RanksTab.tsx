// Ranks: overall emblem (him behind it), the three barbell lifts with
// their road to 315, muscle groups, badges, and the eight tiers. One call
// (gym_ranks) plus today's brief for the milestones.

import { useEffect, useRef, useState } from 'react'
import { useGym, type TodayData } from '../lib/api'
import { shortDay } from '../lib/format'
import { TIERS, badgeSrc, emblemSrc, lifterLine, sceneSrc, type Rank, type RankedLift, type RanksData } from '../lib/ranks'
import { Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'
import { PrRoad } from '../components/PrPanel'
import { RankMoment, type Moment } from '../components/RankMoment'

export default function RanksTab({ active }: { active: boolean }) {
  const { data, error, loading, reload } = useGym<RanksData>('gym_ranks')
  const today = useGym<TodayData>('gym_today')
  const [show, setShow] = useState<Moment | null>(null)

  // Tabs stay mounted: a PR tapped on Today must show here on the way back.
  const first = useRef(true)
  const { reload: reloadToday } = today
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (active) { void reload(); void reloadToday() }
  }, [active, reload, reloadToday])

  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.overall) return <Loading />
  const o = data.overall
  const pr = today.data?.brief?.pr

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} error={error} onReload={reload} auto />

      <header className={`rank-hero rank-c${o.tier}`}>
        <img className="rank-hero__scene" src={sceneSrc(o.tier)} alt="" width={720} height={900} />
        <img className="rank-hero__emblem" src={emblemSrc(o.tier, o.div)} alt="" width={440} height={440} />
        <h1 className="gym-hero__title">{o.name}</h1>
        <p className="rank-hero__line">{TIERS[o.tier].line}</p>
        <p className="faint gym-small">Overall, across {data.group_count} muscle groups</p>
      </header>

      <Section title="Barbell lifts">
        <ul className="rank-list">
          {data.lifts?.map(l => (
            <li key={l.exercise}>
              <RankRow name={l.label} l={l} />
              {pr?.[l.exercise] && (
                <details className="rank-road">
                  <summary>Road to {pr[l.exercise].road[pr[l.exercise].road.length - 1]?.pr_lb}</summary>
                  <PrRoad p={pr[l.exercise]} />
                </details>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Muscle groups">
        <p className="faint gym-small">Your best lift in each group sets its rank.</p>
        <ul className="rank-list">{data.groups?.map(g => <li key={g.group}><RankRow name={g.group} l={g} withLift /></li>)}</ul>
      </Section>

      <Section title="Badges">
        <ul className="rank-badges">
          {data.badges?.map(b => (
            <li key={b.key} className={`${b.earned_on ? '' : 'is-locked'}${b.note ? ' is-wide' : ''}`}>
              <img src={badgeSrc(b.key)} alt="" width={330} height={330} loading="lazy" />
              <span className="rank-badges__name">{b.name}</span>
              <span className="faint gym-small">{b.earned_on ? shortDay(b.earned_on) : b.note ?? 'Locked'}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="The ranks">
        <ul className="rank-ladder">
          {TIERS.map((t, i) => (
            <li key={t.name} className={`rank-c${i}`}>
              <button type="button" className="rank-tile" aria-label={`See ${t.name} full size`}
                onClick={() => setShow({ from: { tier: i, div: '' }, to: { tier: i, div: '' }, title: t.name, lines: [t.line] })}>
                <img className="rank-tile__scene" src={sceneSrc(i)} alt="" width={720} height={900} loading="lazy" />
                <img className="rank-tile__emblem" src={emblemSrc(i)} alt="" width={440} height={440} loading="lazy" />
              </button>
              <h3 className="rank-ladder__name">{t.name}</h3>
              <p className="gym-small">{t.line}</p>
              <p className="faint gym-small">{t.from ? `Top ${100 - t.from}% of lifters` : 'Everyone starts here'}</p>
            </li>
          ))}
        </ul>
      </Section>

      <details className="gym-card rank-about">
        <summary>Where the percentages come from</summary>
        <p className="muted gym-small">
          One-rep max standards for men from <a href="https://strengthlevel.com/strength-standards" target="_blank" rel="noreferrer">Strength Level</a>,
          at your current weight ({data.bodyweight_lb} lb). Those are people who log lifts online, so they are stronger than a typical gym crowd.
          Maxes are estimated from your best set unless you hit a heavier single.
        </p>
        <p className="muted gym-small">
          The figure for all US men is a rough guess, since nobody has measured it. It shows once a barbell lift passes 20% of lifters.
        </p>
      </details>

      {show && <RankMoment m={show} onClose={() => setShow(null)} />}
    </div>
  )
}

function RankRow({ name, l, withLift }: { name: string; l: RankedLift; withLift?: boolean }) {
  const r: Rank = l.rank
  const src = `${withLift ? `${l.label}, ` : ''}${l.weight_lb} × ${l.reps}${l.tested ? '' : `, about a ${l.max_lb} max`}`
  return (
    <div className={`rank-row rank-c${r.tier}`}>
      <img src={emblemSrc(r.tier, r.div)} alt="" width={440} height={440} loading="lazy" />
      <div className="rank-row__body">
        <p className="rank-row__head"><span>{name}</span><span className="rank-row__rank">{r.name}</span></p>
        <div className="rank-bar" aria-hidden><i style={{ width: `${Math.max(3, Math.min(100, r.fill))}%` }} /></div>
        <p className="gym-small">{lifterLine(r.pct)}{l.us_men_pct != null && <span className="faint"> · roughly {l.us_men_pct}% of US men</span>}</p>
        <p className="faint gym-small">{src}{l.next_lb && r.next_name ? `. ${r.next_name} at ${l.next_lb}` : ''}</p>
      </div>
    </div>
  )
}
