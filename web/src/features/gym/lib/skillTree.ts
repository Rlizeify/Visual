// Pure helpers for the Skills "Tree" view: the graph (edges derived from
// the gym_skills payload, never hardcoded), a radial layout, and node
// face text. No React here.
//
// Edges:
//  - root → step 1 of every track whose first step has no gate;
//  - step N-1 → step N inside a track (implicit);
//  - gate: each id in a node's `requires` → that node. When the payload
//    has no per-step `requires`, a track's `requires` gate its first step.

import type { NodeStatus, SkillArea, SkillNode, SkillTrack } from './api'

export const ROOT = 'root'
export const AREA_ORDER: SkillArea[] = ['pull', 'push', 'legs', 'core', 'balance']
export const AREA_LABEL: Record<string, string> = { pull: 'Pull', push: 'Push', legs: 'Legs', core: 'Core', balance: 'Balance' }

export interface TreeNode {
  id: string
  node: SkillNode
  track: SkillTrack
  status: NodeStatus
  /** Requirement ids (previous step + gates). */
  requires: string[]
}

export interface TreeEdge { from: string; to: string; kind: 'root' | 'step' | 'gate' }

export interface Graph {
  nodes: Map<string, TreeNode>
  edges: TreeEdge[]
  /** Tracks in display order: by area, then payload order. */
  tracks: SkillTrack[]
  unlocks: (id: string) => string[]
  missing: (id: string) => string[]
}

const sid = (v: unknown) => String(v)

/** mastered_on set counts as mastered whatever `status` says. */
export function nodeStatus(n: SkillNode): NodeStatus {
  if (n.mastered_on || n.status === 'mastered') return 'mastered'
  return n.status === 'current' ? 'current' : 'locked'
}

export function orderTracks(tracks: readonly SkillTrack[]): SkillTrack[] {
  const rank = (a: string) => { const i = AREA_ORDER.indexOf(a as SkillArea); return i < 0 ? AREA_ORDER.length : i }
  return tracks.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t.area) - rank(b.t.area) || a.i - b.i).map(x => x.t)
}

export function buildGraph(input: readonly SkillTrack[]): Graph {
  const tracks = orderTracks(input)
  const perStep = tracks.some(t => t.nodes.some(n => Array.isArray(n.requires)))
  const nodes = new Map<string, TreeNode>()
  const edges: TreeEdge[] = []

  for (const t of tracks) {
    const steps = [...t.nodes].sort((a, b) => a.step - b.step)
    steps.forEach((n, i) => {
      const gates = perStep
        ? (n.requires ?? []).map(sid)
        : i === 0 ? (t.requires ?? []).map(r => sid(r.node_id)) : []
      const prev = i > 0 ? sid(steps[i - 1].id) : null
      nodes.set(sid(n.id), { id: sid(n.id), node: n, track: t, status: nodeStatus(n), requires: [...(prev ? [prev] : []), ...gates] })
    })
  }
  for (const tn of nodes.values()) {
    const [prev, ...rest] = tn.requires
    const isFirst = !tn.track.nodes.some(n => n.step < tn.node.step)
    if (isFirst) {
      const gates = tn.requires.filter(r => nodes.has(r))
      if (!gates.length) edges.push({ from: ROOT, to: tn.id, kind: 'root' })
      for (const g of gates) edges.push({ from: g, to: tn.id, kind: 'gate' })
    } else {
      if (prev && nodes.has(prev)) edges.push({ from: prev, to: tn.id, kind: 'step' })
      for (const g of rest) if (nodes.has(g) && g !== prev) edges.push({ from: g, to: tn.id, kind: 'gate' })
    }
  }
  const out = new Map<string, string[]>()
  for (const e of edges) if (e.from !== ROOT) out.set(e.from, [...(out.get(e.from) ?? []), e.to])

  return {
    nodes, edges, tracks,
    unlocks: id => out.get(id) ?? [],
    missing: id => (nodes.get(id)?.requires ?? []).filter(r => nodes.get(r) && nodes.get(r)!.status !== 'mastered'),
  }
}

// ---- Layout --------------------------------------------------------------

export const NODE_R = 22
/** Smallest radius for step 1; grows with the track count so labels on
 *  neighbouring rays never touch (MIN_ARC apart). */
export const STEP1_R = 300
export const STEP_GAP = 112
const MIN_ARC = 132
const WING_GAP = 0.8 // empty slots between areas

export interface Pos { x: number; y: number }
export interface Layout {
  pos: Map<string, Pos>
  /** Step-1 radius used. */
  r1: number
  /** Ray angle of each track (radians, 0 = right, clockwise). */
  angle: Map<string, number>
  /** Half the angle between neighbouring tracks. */
  halfSlot: number
  wings: { area: string; angle: number }[]
  bounds: { x0: number; y0: number; x1: number; y1: number }
}

const polar = (r: number, a: number): Pos => ({ x: r * Math.cos(a), y: r * Math.sin(a) })

/** Areas as wings around a central Start node; step 1 nearest the root,
 *  later steps outward along the track's ray. */
export function layoutTree(g: Graph): Layout {
  const pos = new Map<string, Pos>()
  const angle = new Map<string, number>()
  const tracks = g.tracks
  const areas = [...new Set(tracks.map(t => t.area))]
  const slots = Math.max(1, tracks.length + areas.length * WING_GAP)
  const slot = (2 * Math.PI) / slots
  const r1 = Math.max(STEP1_R, MIN_ARC / slot)
  const wings: Layout['wings'] = []
  let a = -Math.PI / 2 + (WING_GAP / 2) * slot
  for (const area of areas) {
    const inWing = tracks.filter(t => t.area === area)
    const first = a
    for (const t of inWing) {
      angle.set(sid(t.id), a)
      const steps = [...t.nodes].sort((p, q) => p.step - q.step)
      steps.forEach((n, i) => pos.set(sid(n.id), polar(r1 + i * STEP_GAP, a)))
      a += slot
    }
    wings.push({ area, angle: (first + a - slot) / 2 })
    a += WING_GAP * slot
  }
  pos.set(ROOT, { x: 0, y: 0 })
  let x0 = -60, y0 = -60, x1 = 60, y1 = 60
  for (const p of pos.values()) {
    x0 = Math.min(x0, p.x - 70); x1 = Math.max(x1, p.x + 70)
    y0 = Math.min(y0, p.y - NODE_R - 10); y1 = Math.max(y1, p.y + NODE_R + 44)
  }
  return { pos, r1, angle, halfSlot: slot / 2, wings, bounds: { x0, y0, x1, y1 } }
}

/** SVG path for an edge. Root and step edges are straight; gates leave
 *  sideways into the channel between rays, cross the empty middle, and
 *  come up the channel beside the target, so they never cross a node. */
export function edgePath(e: TreeEdge, g: Graph, l: Layout): string {
  const A = l.pos.get(e.from)!, B = l.pos.get(e.to)!
  const f = (p: Pos) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  if (e.kind !== 'gate') return `M${f(A)}L${f(B)}`
  const ta = l.angle.get(sid(g.nodes.get(e.from)!.track.id))!
  const tb = l.angle.get(sid(g.nodes.get(e.to)!.track.id))!
  let d = tb - ta
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  const s = d >= 0 ? 1 : -1
  const ca = ta + s * l.halfSlot, cb = tb - s * l.halfSlot
  const rA = Math.hypot(A.x, A.y), rB = Math.hypot(B.x, B.y)
  // Inside the step-1 ring only spokes live: curves cross there.
  const rin = l.r1 * 0.72
  const Pa = polar(rin, ca), Pb = polar(rin, cb)
  return `M${f(A)}C${f(polar(rA, ca))} ${f(polar(rin + 40, ca))} ${f(Pa)}`
    + `C${f(polar(rin * 0.7, ca))} ${f(polar(rin * 0.7, cb))} ${f(Pb)}`
    + `C${f(polar(rin + 40, cb))} ${f(polar(rB, cb))} ${f(B)}`
}

// ---- Node face -----------------------------------------------------------

/** "Negative pull-up" fits; longer names are cut with an ellipsis. */
export function shortName(name: string, max = 16): string {
  const s = name.trim()
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`
}

/** Progress toward the goal from best_sets, e.g. goal "3×10", best
 *  "10, 9, 8" → 8 of 10 (the weakest of the goal's sets). Null when it
 *  can't be read. Seconds and per-side goals read the same way. */
export function progress(goal: string | null | undefined, best: string | null | undefined): { have: number; need: number } | null {
  if (!goal || !best) return null
  const m = goal.match(/(\d+)\s*[×x]\s*(\d+)/i)
  if (!m) return null
  const sets = Number(m[1]), need = Number(m[2])
  const nums = (best.match(/\d+(\.\d+)?/g) ?? []).map(Number)
  if (!need || !nums.length) return null
  const counted = nums.slice(0, sets)
  const have = Math.min(...counted)
  return { have: Math.min(have, need), need }
}
