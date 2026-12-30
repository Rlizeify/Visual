// Skills: the calisthenics skill tree (gym_skills). Tracks grouped by
// area; each is a vertical chain of steps. Tap a step for its sheet:
// numbers, cues, and "I can already do this" / Undo (gym_skill_mark),
// which return the whole payload, so the tree re-renders from it.
// A List · Tree toggle (remembered) switches to the game-style tree
// (components/SkillTree); the list view is unchanged.

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Sheet from '../../../components/Sheet'
import { markSkill, type SkillNode, type SkillTrack, type SkillsData } from '../lib/api'
import { cap, monthDay, shortDay } from '../lib/format'
import { Empty, Section, TabFrame, Updated } from '../components/TabStatus'
import Segmented from '../../../components/Segmented'
import { readStored, writeStored } from '../../../lib/storage'
import { useGym, useGymStore, type GymQuery } from '../lib/useGym'
import { useBodyScrollLock } from '../../../lib/swipeToDismiss'
import SkillTree, { type SkillTreeHandle } from '../components/SkillTree'
import { AREA_LABEL, buildGraph, layoutTree, type Graph } from '../lib/skillTree'

type ViewKey = 'list' | 'tree'
const VIEW_KEY = 'mheu_gym_skills_view'

const VIEWS = [{ value: 'list', label: 'List' }, { value: 'tree', label: 'Tree' }] as const
const LIST_ORDER = ['pull', 'push', 'balance', 'legs', 'core']

const STATUS_LABEL = { mastered: 'Mastered', current: 'Working on', locked: 'Locked' } as const

export default function SkillsTab({ active }: { active: boolean }) {
  const q = useGym('gym_skills', { active })
  return <TabFrame q={q} header={false}>{data => <Skills q={q} data={data} active={active} />}</TabFrame>
}

function Skills({ q, data, active }: { q: GymQuery<SkillsData>; data: SkillsData; active: boolean }) {
  const store = useGymStore()
  // Node ids as strings (the tree's graph keys); the list passes numbers.
  const [open, setOpen] = useState<string | null>(null)
  const [view, setViewState] = useState<ViewKey>(() => (readStored(VIEW_KEY) === 'tree' ? 'tree' : 'list'))
  const [treeShown, setTreeShown] = useState(view === 'tree')
  const listY = useRef(0)
  const treeRef = useRef<SkillTreeHandle>(null)

  function setView(v: ViewKey) {
    if (v === view) return
    if (v === 'tree') { listY.current = window.scrollY; window.scrollTo(0, 0) }
    setViewState(v); setTreeShown(s => s || v === 'tree'); writeStored(VIEW_KEY, v)
  }
  // The tree owns the page: no body scroll (or iOS rubber-band) behind
  // it. Back in the list, its scroll position comes back.
  useBodyScrollLock(active && view === 'tree')
  useLayoutEffect(() => {
    if (view === 'list' && listY.current) { window.scrollTo(0, listY.current); listY.current = 0 }
  }, [view])
  const box = useFullBox(active && view === 'tree')

  const tracks = data.tracks
  const graph = useMemo(() => buildGraph(tracks), [tracks])
  const layout = useMemo(() => layoutTree(graph), [graph])

  const thisYear = Number(data.today.slice(0, 4))
  const areas = [...LIST_ORDER, ...new Set(tracks.map(t => t.area as string).filter(a => !LIST_ORDER.includes(a)))]
  const groups = areas.map(key => ({ key, label: AREA_LABEL[key] ?? cap(key), tracks: tracks.filter(t => t.area === key) }))
    .filter(g => g.tracks.length > 0)

  let sel: { track: SkillTrack; node: SkillNode } | null = null
  for (const t of tracks) {
    const n = t.nodes.find(x => String(x.id) === open)
    if (n) { sel = { track: t, node: n }; break }
  }

  const links = view === 'tree' && open && graph.nodes.has(open) ? treeLinks(graph, open) : undefined
  const jump = (id: string) => { setOpen(id); treeRef.current?.focus(id) }

  return (
    <>
      {view === 'list' && (
        <div className="gym-skills-bar">
          <Segmented look="pill" label="Skills view" options={VIEWS} value={view} onChange={setView} />
          <Updated q={q} />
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
      {treeShown && (
        <div hidden={view !== 'tree'} className="st-full" style={box}>
          {graph.nodes.size === 0 ? <Empty>No skill tracks yet.</Empty> : (
            <SkillTree ref={treeRef} graph={graph} layout={layout} selected={view === 'tree' ? open : null} onSelect={setOpen} />
          )}
          <div className="st-overlay st-overlay--tl">
            <Segmented look="pill" label="Skills view" options={VIEWS} value={view} onChange={setView} />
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
        <NodeSheet track={sel.track} node={sel.node}
          thisYear={thisYear} links={links} onJump={jump}
          onClose={() => setOpen(null)}
          onData={d => { q.patch(() => d); store.invalidate('gym_today', 'gym_day') }} />
      )}
    </>
  )
}

/** Tree sheet extras: what this step needs (missing ones flagged) and
 *  what it opens up; each jumps to that node. */
function treeLinks(graph: Graph, id: string) {
  const me = graph.nodes.get(id)!
  const item = (x: string): SheetLink => {
    const n = graph.nodes.get(x)!
    return { id: x, label: `${n.track.name}: ${n.node.exercise}`, goal: n.node.goal, mastered: n.status === 'mastered' }
  }
  return {
    requires: me.requires.filter(x => graph.nodes.has(x)).map(item),
    unlocks: graph.unlocks(id).map(item),
    missing: graph.missing(id).length,
    locked: me.status === 'locked',
  }
}

function TrackCard({ t, onOpen }: { t: SkillTrack; onOpen: (id: number) => void }) {
  const nodes = [...t.nodes].sort((a, b) => a.step - b.step)
  const done = nodes.filter(n => n.status === 'mastered').length
  // Skills from other tracks, under the step that needs them.
  const gates = nodes.filter(n => n.status !== 'mastered')
    .map(n => ({ step: n.step, needs: (t.requires ?? []).filter(r => n.requires?.includes(r.node_id)) }))
    .filter(g => g.needs.length > 0)
  return (
    <article className="gym-card gym-track">
      <header className="gym-track__head">
        <h3 className="gym-track__name">{t.name}</h3>
        <span className="faint gym-num gym-small">{done}/{nodes.length}</span>
      </header>
      {t.days?.length ? <p className="faint gym-small">{t.days.join(' · ')}</p> : null}
      {t.description && <p className="muted gym-small">{t.description}</p>}
      {gates.map(g => (
        <div key={g.step} className="gym-track__req">
          <p className="faint gym-small">{g.step === nodes[0].step ? 'Unlocks after:' : `Step ${g.step} also needs:`}</p>
          <ul>
            {g.needs.map(r => (
              <li key={r.node_id} className={r.mastered ? 'is-met' : undefined}>
                <span className="gym-track__tick" aria-hidden>{r.mastered ? '✓' : ''}</span>
                <span>{r.track}: {r.exercise}{r.goal ? <span className="faint"> · {r.goal}</span> : null}</span>
                <span className="sr-only">{r.mastered ? ' (done)' : ' (not yet)'}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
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
  links?: ReturnType<typeof treeLinks>
  onJump?: (id: string) => void
  onClose: () => void; onData: (d: SkillsData) => void
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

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

  return (
    <Sheet title={node.exercise} eyebrow={`${track.name} · step ${node.step}/${steps}`} busy={busy} onClose={onClose}>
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
    </Sheet>
  )
}

function LinkList({ title, items, onJump }: { title: string; items: SheetLink[]; onJump?: (id: string) => void }) {
  return (
    <section className="sheet__group">
      <h3 className="sheet__group-title">{title}</h3>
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
