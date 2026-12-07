// Skills: the calisthenics skill tree (gym_skills). Tracks grouped by
// area; each is a vertical chain of steps. Tap a step for its sheet:
// numbers, cues, and "I can already do this" / Undo (gym_skill_mark),
// which return the whole payload, so the tree re-renders from it.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { markSkill, useGym, type SkillArea, type SkillNode, type SkillTrack, type SkillsData } from '../lib/api'
import { monthDay, shortDay } from '../lib/format'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'
import { useBodyScrollLock, useSwipeToDismiss } from '../../../lib/swipeToDismiss'

const AREAS: { key: SkillArea; label: string }[] = [
  { key: 'pull', label: 'Pull' },
  { key: 'push', label: 'Push' },
  { key: 'balance', label: 'Balance' },
  { key: 'legs', label: 'Legs' },
  { key: 'core', label: 'Core' },
]

const STATUS_LABEL = { mastered: 'Mastered', current: 'Working on', locked: 'Locked' } as const

export default function SkillsTab() {
  const { data, error, loading, reload, mutate } = useGym<SkillsData>('gym_skills')
  const [open, setOpen] = useState<number | null>(null)

  if (error && !data) return <Failed message={error} onRetry={reload} />
  if (data?.role === 'viewer') return <NoCoachData />
  if (!data?.tracks) return <Loading />
  const tracks = data.tracks
  const thisYear = data.today ? Number(data.today.slice(0, 4)) : undefined
  const known = new Set(AREAS.map(a => a.key))
  const groups = [
    ...AREAS.map(a => ({ ...a, tracks: tracks.filter(t => t.area === a.key) })),
    { key: 'other', label: 'Other', tracks: tracks.filter(t => !known.has(t.area)) },
  ].filter(g => g.tracks.length > 0)

  let sel: { track: SkillTrack; node: SkillNode } | null = null
  for (const t of tracks) {
    const n = t.nodes.find(x => x.id === open)
    if (n) { sel = { track: t, node: n }; break }
  }

  return (
    <div className="stack gym-tab">
      <Updated at={data.updated_at} loading={loading} onReload={reload} />
      {groups.length === 0 && <Empty>No skill tracks yet.</Empty>}
      {groups.map(g => (
        <Section key={g.key} title={g.label}>
          <div className="gym-tree">
            {g.tracks.map(t => <TrackCard key={t.id} t={t} onOpen={setOpen} />)}
          </div>
        </Section>
      ))}
      {sel && (
        <NodeSheet track={sel.track} node={sel.node} thisYear={thisYear}
          onClose={() => setOpen(null)}
          onData={d => mutate(old => ({ ...old, ...d }))} />
      )}
    </div>
  )
}

function TrackCard({ t, onOpen }: { t: SkillTrack; onOpen: (id: number) => void }) {
  const nodes = [...t.nodes].sort((a, b) => a.step - b.step)
  const done = nodes.filter(n => n.status === 'mastered').length
  return (
    <article className="gym-card gym-track">
      <header className="gym-track__head">
        <h3 className="gym-track__name">{t.name}</h3>
        <span className="faint gym-num gym-small">{done}/{nodes.length}</span>
      </header>
      {t.days?.length ? <p className="faint gym-small">{t.days.join(' · ')}</p> : null}
      {t.description && <p className="muted gym-small">{t.description}</p>}
      {t.requires?.length ? (
        <div className="gym-track__req">
          <p className="faint gym-small">Unlocks after:</p>
          <ul>
            {t.requires.map(r => (
              <li key={r.node_id} className={r.mastered ? 'is-met' : undefined}>
                <span className="gym-track__tick" aria-hidden>{r.mastered ? '✓' : ''}</span>
                <span>{r.track}: {r.exercise}{r.goal ? <span className="faint"> · {r.goal}</span> : null}</span>
                <span className="sr-only">{r.mastered ? ' (done)' : ' (not yet)'}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <ol className="gym-chain">
        {nodes.map(n => (
          <li key={n.id} className={`gym-node is-${n.status}`}>
            <button type="button" className="gym-node__btn" onClick={() => onOpen(n.id)}
              aria-label={`Step ${n.step}: ${n.exercise}, ${STATUS_LABEL[n.status] ?? n.status}`}>
              <span className="gym-node__dot" aria-hidden>{n.status === 'mastered' ? '✓' : n.step}</span>
              <span className="gym-node__text">
                <span className="gym-node__name">{n.exercise}</span>
                {n.goal && <span className="faint gym-num gym-small">{n.goal}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </article>
  )
}

function NodeSheet({ track, node, thisYear, onClose, onData }: {
  track: SkillTrack; node: SkillNode; thisYear?: number
  onClose: () => void; onData: (d: SkillsData) => void
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const overlay = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)

  useBodyScrollLock()
  useSwipeToDismiss({ overlayRef: overlay, panelRef: panel, handleRef: handle, scrollRef: body, enabled: !busy, onDismiss: onClose })
  useEffect(() => { panel.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  async function mark(mastered: boolean) {
    setBusy(true); setErr(null)
    try { onData(await markSkill(node.id, mastered)) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Failed') }
    finally { setBusy(false) }
  }

  const steps = track.nodes.length
  const cues = node.cues || track.cues
  const by = node.mastered_by === 'logged' ? 'from your log' : node.mastered_by === 'marked' ? 'marked by you'
    : node.mastered_by === 'implied' ? 'a later step is done' : null

  return createPortal(
    <div ref={overlay} className="gym-sheet" onClick={() => { if (!busy) onClose() }}>
      <div ref={panel} className="gym-sheet__panel gym-sheet--skill" role="dialog" aria-modal="true" aria-labelledby="gym-node-title"
        tabIndex={-1} onClick={e => e.stopPropagation()}>
        <div ref={handle} className="gym-sheet__drag">
          <span className="gym-sheet__grabber" aria-hidden="true" />
          <div className="gym-sheet__head">
            <div className="gym-sheet__titles">
              <p className="eyebrow">{track.name} · step {node.step}/{steps}</p>
              <h2 id="gym-node-title" className="gym-sheet__title">{node.exercise}</h2>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={busy}>Close</button>
          </div>
        </div>
        <div ref={body} className="gym-sheet__body" aria-busy={busy}>
          <dl className="gym-facts">
            <div><dt>Status</dt><dd className={`gym-node-status is-${node.status}`}>{STATUS_LABEL[node.status] ?? node.status}</dd></div>
            <div><dt>Goal</dt><dd className="gym-num">{node.goal ?? '–'}</dd></div>
            <div><dt>Last</dt><dd className="gym-num">{node.last_sets
              ? <>{node.last_sets}{node.last_date && <span className="faint"> · {shortDay(node.last_date)}</span>}</>
              : <span className="faint">No history yet</span>}</dd></div>
            <div><dt>Best</dt><dd className="gym-num">{node.best_sets ?? <span className="faint">–</span>}</dd></div>
            {node.status === 'mastered' && (
              <div><dt>Mastered</dt><dd>{node.mastered_on ? monthDay(node.mastered_on, thisYear) : '–'}{by && <span className="faint"> · {by}</span>}</dd></div>
            )}
          </dl>
          {cues && <p className="muted gym-small">{cues}</p>}
          {err && <p className="gym-err" role="alert">{err}</p>}
          <div className="gym-actions">
            {node.status !== 'mastered' && (
              <button type="button" className="btn btn--sm gym-skill-btn" disabled={busy} onClick={() => mark(true)}>I can already do this</button>
            )}
            {node.mastered_by === 'marked' && (
              <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => mark(false)}>Undo</button>
            )}
          </div>
          {node.status !== 'mastered' && node.step > 1 && <p className="faint gym-small">Marks the earlier steps too.</p>}
          {node.mastered_by === 'marked' && <p className="faint gym-small">Undo also clears later steps you marked.</p>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
