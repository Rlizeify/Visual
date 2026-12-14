// Skills: the calisthenics skill tree (gym_skills). Tracks grouped by
// area; each is a vertical chain of steps. Tap a step for its sheet:
// numbers, cues, and "I can already do this" / Undo (gym_skill_mark),
// which return the whole payload, so the tree re-renders from it.
// A List · Tree toggle (remembered) switches to the game-style tree
// (components/SkillTree); the list view is unchanged.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { markSkill, useGym, type SkillArea, type SkillNode, type SkillTrack, type SkillsData } from '../lib/api'
import { monthDay, shortDay } from '../lib/format'
import { Empty, Failed, Loading, NoCoachData, Section, Updated } from '../components/TabStatus'
import { useBodyScrollLock, useSwipeToDismiss } from '../../../lib/swipeToDismiss'
import SkillTree, { type SkillTreeHandle } from '../components/SkillTree'
import { buildGraph, layoutTree } from '../lib/skillTree'
import { readPref, writePref } from '../lib/weightChart'

type ViewKey = 'list' | 'tree'
const VIEW_KEY = 'mheu_gym_skills_view'

const AREAS: { key: SkillArea; label: string }[] = [
  { key: 'pull', label: 'Pull' },
  { key: 'push', label: 'Push' },
  { key: 'balance', label: 'Balance' },
  { key: 'legs', label: 'Legs' },
  { key: 'core', label: 'Core' },
]

const STATUS_LABEL = { mastered: 'Mastered', current: 'Working on', locked: 'Locked' } as const

export default function SkillsTab({ active = true }: { active?: boolean }) {
  const { data, error, loading, reload, mutate } = useGym<SkillsData>('gym_skills')
  // Node ids as strings (the tree's graph keys); the list passes numbers.
  const [open, setOpen] = useState<string | null>(null)
  const [view, setViewState] = useState<ViewKey>(() => (readPref(VIEW_KEY) === 'tree' ? 'tree' : 'list'))
  const [treeShown, setTreeShown] = useState(view === 'tree')
  const listY = useRef(0)
  const treeRef = useRef<SkillTreeHandle>(null)

  function setView(v: ViewKey) {
    if (v === view) return
    if (v === 'tree') { listY.current = window.scrollY; window.scrollTo(0, 0) }
    setViewState(v); setTreeShown(s => s || v === 'tree'); writePref(VIEW_KEY, v)
  }
  // The tree owns the page: no body scroll (or iOS rubber-band) behind
  // it. Back in the list, its scroll position comes back.
  useBodyScrollLock(active && view === 'tree')
  useLayoutEffect(() => {
    if (view === 'list' && listY.current) { window.scrollTo(0, listY.current); listY.current = 0 }
  }, [view])
  const box = useFullBox(active && view === 'tree')

  const graph = useMemo(() => (data?.tracks ? buildGraph(data.tracks) : null), [data])
  const layout = useMemo(() => (graph ? layoutTree(graph) : null), [graph])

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
    const n = t.nodes.find(x => String(x.id) === open)
    if (n) { sel = { track: t, node: n }; break }
  }

  // Tree sheet extras: what this step needs (missing ones flagged) and
  // what it opens up; each jumps to that node.
  const links = view === 'tree' && graph && open && graph.nodes.has(open) ? (() => {
    const me = graph.nodes.get(open)!
    const item = (id: string) => {
      const n = graph.nodes.get(id)!
      return { id, label: `${n.track.name}: ${n.node.exercise}`, goal: n.node.goal, mastered: n.status === 'mastered' }
    }
    return {
      requires: me.requires.filter(id => graph.nodes.has(id)).map(item),
      unlocks: graph.unlocks(open).map(item),
      missing: graph.missing(open).length,
      locked: me.status === 'locked',
    }
  })() : undefined
  const jump = (id: string) => { setOpen(id); treeRef.current?.focus(id) }

  return (
    <div className="stack gym-tab">
      {view === 'list' && (
        <div className="gym-skills-bar">
          <ViewToggle view={view} onChange={setView} />
          <Updated at={data.updated_at} loading={loading} onReload={reload} />
        </div>
      )}
      <div hidden={view !== 'list'} className="stack gym-tab">
        {groups.length === 0 && <Empty>No skill tracks yet.</Empty>}
        {groups.map(g => (
          <Section key={g.key} title={g.label}>
            <div className="gym-tree">
              {g.tracks.map(t => <TrackCard key={t.id} t={t} onOpen={id => setOpen(String(id))} />)}
            </div>
          </Section>
        ))}
      </div>
      {treeShown && graph && layout && (
        <div hidden={view !== 'tree'} className="st-full" style={box}>
          {graph.nodes.size === 0 ? <Empty>No skill tracks yet.</Empty> : (
            <SkillTree ref={treeRef} graph={graph} layout={layout} selected={view === 'tree' ? open : null} onSelect={setOpen} />
          )}
          <div className="st-overlay st-overlay--tl">
            <ViewToggle view={view} onChange={setView} />
          </div>
          {graph.nodes.size > 0 && (
            <div className="st-overlay st-overlay--br" role="group" aria-label="Zoom">
              <button type="button" className="st-pill st-pill--icon" aria-label="Zoom in" onClick={() => treeRef.current?.zoomBy(1.4)}>+</button>
              <button type="button" className="st-pill st-pill--icon" aria-label="Zoom out" onClick={() => treeRef.current?.zoomBy(1 / 1.4)}>−</button>
              <button type="button" className="st-pill" aria-label="Fit the whole tree" onClick={() => treeRef.current?.fit()}>Fit</button>
            </div>
          )}
        </div>
      )}
      {sel && (
        <NodeSheet track={sel.track} node={view === 'tree' && graph?.nodes.get(open!) ? { ...sel.node, status: graph.nodes.get(open!)!.status } : sel.node}
          thisYear={thisYear} links={links} onJump={jump}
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

interface SheetLink { id: string; label: string; goal: string | null; mastered: boolean }

function NodeSheet({ track, node, thisYear, links, onJump, onClose, onData }: {
  track: SkillTrack; node: SkillNode; thisYear?: number
  /** Tree view only: requirements and what this step unlocks. */
  links?: { requires: SheetLink[]; unlocks: SheetLink[]; missing: number; locked: boolean }
  onJump?: (id: string) => void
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
          {links && links.locked && links.missing > 0 && (
            <p className="gym-small st-missing">Needs {links.missing} more: {links.requires.filter(r => !r.mastered).map(r => r.label).join(', ')}</p>
          )}
          {links && links.requires.length > 0 && <LinkList title="Requires" items={links.requires} onJump={onJump} />}
          {links && links.unlocks.length > 0 && <LinkList title="Unlocks" items={links.unlocks} onJump={onJump} />}
          {err && <p className="gym-err" role="alert">{err}</p>}
          <div className="gym-actions">
            {node.status !== 'mastered' && (
              <button type="button" className={`btn btn--sm ${links ? 'btn--primary' : 'gym-skill-btn'}`} disabled={busy} onClick={() => mark(true)}>I can already do this</button>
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

function LinkList({ title, items, onJump }: { title: string; items: SheetLink[]; onJump?: (id: string) => void }) {
  return (
    <section className="gym-sheet__group">
      <h3 className="label gym-sheet__group-title">{title}</h3>
      <ul className="st-links">
        {items.map(i => (
          <li key={i.id}>
            <button type="button" className={`st-link${i.mastered ? ' is-met' : ' is-unmet'}`} onClick={() => onJump?.(i.id)}>
              <span className="st-link__mark" aria-hidden>{i.mastered ? '✓' : ''}</span>
              <span className="st-link__text">{i.label}{i.goal && <span className="faint"> · {i.goal}</span>}</span>
              <span className="sr-only">{i.mastered ? ' (done)' : ' (not yet)'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ViewToggle({ view, onChange }: { view: ViewKey; onChange: (v: ViewKey) => void }) {
  return (
    <div className="st-toggle" role="radiogroup" aria-label="Skills view">
      {(['list', 'tree'] as const).map(v => (
        <button key={v} type="button" role="radio" aria-checked={view === v}
          className={`st-pill${view === v ? ' is-on' : ''}`} onClick={() => onChange(v)}>
          {v === 'list' ? 'List' : 'Tree'}
        </button>
      ))}
    </div>
  )
}

/** The box between the site header and the gym tab bar (bottom bar on
 *  phones, a sticky strip under the header on wider screens), measured
 *  so the full-page tree fills exactly that space. */
function useFullBox(active: boolean): CSSProperties | undefined {
  const [box, setBox] = useState<{ top: number; bottom: number } | null>(null)
  useLayoutEffect(() => {
    if (!active) return
    const measure = () => {
      const vh = window.innerHeight
      let top = document.querySelector('header.nav')?.getBoundingClientRect().bottom ?? 0
      let bottom = 0
      const tabs = document.querySelector('.gym-tabs')?.getBoundingClientRect()
      if (tabs && tabs.height) {
        if (tabs.top > vh / 2) bottom = Math.max(0, vh - tabs.top)
        else top = Math.max(top, tabs.bottom)
      }
      setBox(b => (b && b.top === top && b.bottom === bottom ? b : { top, bottom }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.documentElement)
    window.addEventListener('resize', measure)
    window.visualViewport?.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); window.visualViewport?.removeEventListener('resize', measure) }
  }, [active])
  return box ? { top: box.top, bottom: box.bottom } : undefined
}
