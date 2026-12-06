// Pantry: allergies pinned, use-up queue, expiring soon, this week's
// shopping list by store, stock on hand by category (correct a count).

import { useState, type FormEvent } from 'react'
import { rpc, useGym, type PantryData, type StockRow } from '../lib/api'
import { cap, money, num, shortDay } from '../lib/format'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'

export default function PantryTab() {
  const { data, error, loading, reload } = useGym<PantryData>('gym_pantry')
  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.on_hand) return <Loading />

  const restr = data.restrictions ?? []
  const allergies = restr.filter(r => r.kind === 'allergy')
  const others = restr.filter(r => r.kind !== 'allergy')

  const stores = new Map<string, NonNullable<PantryData['shopping']>>()
  for (const s of data.shopping ?? []) {
    const k = s.store || 'Any store'
    stores.set(k, [...(stores.get(k) ?? []), s])
  }

  const cats = new Map<string, StockRow[]>()
  for (const r of data.on_hand) {
    const k = r.category || 'other'
    cats.set(k, [...(cats.get(k) ?? []), r])
  }

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />

      {allergies.length > 0 && (
        <div className="gym-allergy" role="note">
          <p className="label">Allergies: never buy or plan</p>
          <p className="gym-allergy__terms">{allergies.map(a => a.term).join(' · ')}</p>
        </div>
      )}
      {others.length > 0 && (
        <ul className="gym-chips">
          {others.map(r => (
            <li key={r.id} className={`gym-chip is-${r.kind}`} title={r.notes ?? undefined}>
              <span className="faint">{r.kind}</span> {r.term}
            </li>
          ))}
        </ul>
      )}

      <Section title="Use-up queue">
        {!data.use_up?.length ? <Empty>Nothing queued to use up.</Empty> : (
          <ol className="gym-list gym-list--numbered">
            {data.use_up.map(u => (
              <li key={u.food_id} className="gym-useup">
                <p><strong>{u.name}</strong> <span className="faint">· {num(u.on_hand)} {u.base_unit}{u.next_expiry ? ` · expires ${shortDay(u.next_expiry)}` : ''}</span></p>
                {u.use_up_how && <p className="muted gym-small">{u.use_up_how}</p>}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title="Expiring soon">
        {!data.expiring?.length ? <Empty>Nothing expiring in the next few days.</Empty> : (
          <ul className="gym-list">
            {data.expiring.map(x => (
              <li key={x.food_id} className="gym-list__row">
                <span>{x.name} <span className="faint">· {num(x.on_hand)} {x.base_unit}</span></span>
                <span className="gym-warn-text">{x.next_expiry ? shortDay(x.next_expiry) : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Shopping list" aside={data.shopping_from && data.shopping_to ? <span className="faint gym-small">{shortDay(data.shopping_from)} – {shortDay(data.shopping_to)}</span> : null}>
        {stores.size === 0 ? <Empty>Nothing to buy for the planned week.</Empty> : (
          <div className="stack gym-tight">
            {[...stores.entries()].map(([store, items]) => {
              const total = items.reduce((s, i) => s + (Number(i.est_cost) || 0), 0)
              return (
                <div key={store} className="gym-card">
                  <div className="gym-section__head">
                    <h3 className="gym-store">{store}</h3>
                    {total > 0 && <span className="faint gym-num">≈ {money(total)}</span>}
                  </div>
                  <ul className="gym-list">
                    {items.map(i => (
                      <li key={i.food_id} className="gym-list__row">
                        <span>{i.food}</span>
                        <span className="gym-num">{num(i.packages_to_buy)} × {i.package_label ?? 'pkg'}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </Section>

      <Section title="On hand">
        {data.on_hand.length === 0 ? <Empty>No stock recorded.</Empty> : (
          <div className="stack gym-tight">
            {[...cats.entries()].map(([cat, rows]) => (
              <div key={cat}>
                <p className="gym-pos__label faint">{cap(cat)}</p>
                <ul className="gym-list">
                  {rows.map(r => <StockItem key={r.food_id} r={r} onDone={reload} />)}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

function StockItem({ r, onDone }: { r: StockRow; onDone: () => void }) {
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = Number(val)
    if (val.trim() === '' || !Number.isFinite(n) || n < 0) { setErr('Enter a count of 0 or more.'); return }
    setBusy(true); setErr(null)
    try {
      await rpc('gym_set_stock', { p_food_id: r.food_id, p_observed: n })
      setEditing(false); setVal(''); onDone()
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Failed') }
    finally { setBusy(false) }
  }

  return (
    <li className="gym-stock">
      <div className="gym-list__row">
        <span>
          {r.name}
          <span className="faint"> · {num(r.on_hand, Number(r.on_hand) % 1 ? 1 : 0)} {r.base_unit}
            {r.packages_on_hand != null && r.package_label ? ` (${num(r.packages_on_hand, 1)} ${r.package_label})` : ''}
            {r.next_expiry ? ` · exp ${shortDay(r.next_expiry)}` : ''}
          </span>
        </span>
        {!editing && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setEditing(true); setVal(String(r.on_hand)) }}>Fix count</button>}
      </div>
      {editing && (
        <form className="gym-inline-form" onSubmit={submit}>
          <label className="sr-only" htmlFor={`stock-${r.food_id}`}>{r.name} on hand, in {r.base_unit}</label>
          <input id={`stock-${r.food_id}`} className="input" inputMode="decimal" value={val}
            onChange={e => setVal(e.target.value)} autoComplete="off" />
          <span className="faint">{r.base_unit}</span>
          <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>Save</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setEditing(false); setErr(null) }}>Cancel</button>
        </form>
      )}
      {err && <p className="gym-err">{err}</p>}
    </li>
  )
}
