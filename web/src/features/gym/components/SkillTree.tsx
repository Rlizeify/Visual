// Skills "Tree" view: a game-style skill tree on a pannable, zoomable SVG
// canvas. Areas are wings around a central Start node; each track runs
// outward from step 1. Edges come from the payload (lib/skillTree).
//
// Gestures (inside the canvas only; touch-action: none there, so the page
// still scrolls everywhere else): one-finger drag pans, pinch zooms,
// double-tap fits the whole tree, tap opens a node. Desktop: drag pans,
// ctrl+wheel / trackpad pinch zooms, sideways wheel pans, double-click fits.
// The transform is written straight to the DOM while a gesture runs.

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, type PointerEvent } from 'react'
import { AREA_LABEL, NODE_R, ROOT, edgePath, progress, shortName, type Graph, type Layout } from '../lib/skillTree'

export interface SkillTreeHandle {
  /** Pan (and zoom in if needed) so this node is centred. */
  focus: (id: string) => void
  /** Whole tree in view. */
  fit: () => void
  /** Zoom about the canvas centre (factor > 1 zooms in). */
  zoomBy: (factor: number) => void
}

interface Props {
  graph: Graph
  layout: Layout
  selected: string | null
  onSelect: (id: string) => void
}

interface T { k: number; x: number; y: number }

const MAX_K = 2.5
const READ_K = 0.8 // node names read at ~11px on a phone here
const GOAL_K = 0.6 // below this, goal lines are hidden
const NAME_K = 0.33 // below this, names too (wing labels stay, counter-scaled)
const SLOP = 8
const DOUBLE_TAP_MS = 320

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

const SkillTree = forwardRef<SkillTreeHandle, Props>(function SkillTree({ graph, layout, selected, onSelect }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const layer = useRef<SVGGElement>(null)
  const t = useRef<T>({ k: 1, x: 0, y: 0 })
  const size = useRef({ w: 0, h: 0 })
  const placed = useRef(false)
  const anim = useRef(0)

  const apply = useCallback(() => {
    const { k, x, y } = t.current
    layer.current?.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${k.toFixed(4)})`)
    const el = box.current
    if (el) {
      el.classList.toggle('is-far', k < GOAL_K)
      el.classList.toggle('is-tiny', k < NAME_K)
      // Wing labels keep a readable on-screen size at any zoom.
      el.style.setProperty('--st-inv', String(Math.min(5, Math.max(1, 1 / k))))
    }
  }, [])

  const minK = useCallback(() => {
    const { w, h } = size.current
    const b = layout.bounds
    return Math.min(0.5, Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0)) * 0.9)
  }, [layout])

  /** Keep some of the tree on screen. */
  const clamp = useCallback((n: T): T => {
    const { w, h } = size.current
    const b = layout.bounds
    const k = Math.max(minK(), Math.min(MAX_K, n.k))
    const m = 80
    const x = Math.min(w - m - b.x0 * k, Math.max(m - b.x1 * k, n.x))
    const y = Math.min(h - m - b.y0 * k, Math.max(m - b.y1 * k, n.y))
    return { k, x, y }
  }, [layout, minK])

  const go = useCallback((n: T, animate: boolean) => {
    cancelAnimationFrame(anim.current)
    const to = clamp(n)
    if (!animate || reduceMotion()) { t.current = to; apply(); return }
    const from = { ...t.current }
    const t0 = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 280)
      const e = 1 - (1 - p) ** 3
      t.current = { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }
      apply()
      if (p < 1) anim.current = requestAnimationFrame(step)
    }
    anim.current = requestAnimationFrame(step)
  }, [apply, clamp])

  const centreOn = useCallback((cx: number, cy: number, k: number, animate: boolean) => {
    const { w, h } = size.current
    go({ k, x: w / 2 - cx * k, y: h / 2 - cy * k }, animate)
  }, [go])

  const fitAll = useCallback((animate: boolean) => {
    const b = layout.bounds
    const { w, h } = size.current
    const k = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0)) * 0.95
    centreOn((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, k, animate)
  }, [layout, centreOn])

  /** First view, at a readable zoom: frame the largest group of "current"
   *  nodes that fits on screen together (all of them when they fit). */
  const home = useCallback(() => {
    const cur = [...graph.nodes.values()].filter(n => n.status === 'current').map(n => layout.pos.get(n.id)!).filter(Boolean)
    if (!cur.length) { fitAll(false); return }
    const { w, h } = size.current
    const frame = (ps: typeof cur) => {
      const xs = ps.map(p => p.x), ys = ps.map(p => p.y)
      return { x0: Math.min(...xs) - 70, x1: Math.max(...xs) + 70, y0: Math.min(...ys) - 40, y1: Math.max(...ys) + 70 }
    }
    const fits = (b: ReturnType<typeof frame>) => Math.min(1, w / (b.x1 - b.x0), h / (b.y1 - b.y0))
    let best = cur.slice(0, 1)
    const all = frame(cur)
    if (fits(all) >= READ_K) best = cur
    else {
      const ww = w / READ_K, hh = h / READ_K
      for (const c of cur) {
        // Current nodes in a screen-sized window anchored around c.
        const near = cur.filter(p => Math.abs(p.x - c.x) <= ww / 2 - 70 && Math.abs(p.y - c.y) <= hh / 2 - 70)
        const b = frame(near)
        if (near.length > best.length && fits(b) >= READ_K) best = near
      }
    }
    const b = frame(best)
    centreOn((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.max(READ_K, Math.min(1, fits(b))), false)
  }, [graph, layout, fitAll, centreOn])

  useImperativeHandle(ref, () => ({
    focus: (id: string) => {
      const p = layout.pos.get(id)
      if (p) centreOn(p.x, p.y + 15, Math.max(t.current.k, READ_K), true)
    },
    fit: () => fitAll(true),
    zoomBy: (f: number) => {
      const { w, h } = size.current
      const c = t.current
      const k = Math.max(minK(), Math.min(MAX_K, c.k * f))
      const wx = (w / 2 - c.x) / c.k, wy = (h / 2 - c.y) / c.k
      go({ k, x: w / 2 - wx * k, y: h / 2 - wy * k }, true)
    },
  }), [layout, centreOn, fitAll, minK, go])

  // Size; place the first view once the canvas has a size (it can mount hidden).
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      size.current = { w: r.width, h: r.height }
      if (!placed.current) { placed.current = true; home() } else { t.current = clamp(t.current); apply() }
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [home, clamp, apply])

  // ---- gestures ------------------------------------------------------
  const g = useRef({
    pts: new Map<number, { x: number; y: number }>(),
    mode: 'idle' as 'idle' | 'pending' | 'pan' | 'pinch' | 'done',
    start: { x: 0, y: 0 },
    startT: { k: 1, x: 0, y: 0 } as T,
    pinch: { dist: 1, mx: 0, my: 0 },
    downNode: null as string | null,
    lastTap: { t: 0, x: 0, y: 0 },
  })
  const local = (cx: number, cy: number) => {
    const r = box.current!.getBoundingClientRect()
    return { x: cx - r.left, y: cy - r.top }
  }

  function onDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    cancelAnimationFrame(anim.current)
    const s = g.current
    s.pts.set(e.pointerId, local(e.clientX, e.clientY))
    box.current?.setPointerCapture?.(e.pointerId)
    if (s.pts.size === 2) {
      const [a, b] = [...s.pts.values()]
      s.mode = 'pinch'
      s.startT = { ...t.current }
      s.pinch = { dist: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
      return
    }
    if (s.pts.size > 2) return
    s.mode = 'pending'
    s.start = local(e.clientX, e.clientY)
    s.startT = { ...t.current }
    s.downNode = (e.target as Element).closest?.('[data-node]')?.getAttribute('data-node') ?? null
  }

  function onMove(e: PointerEvent<HTMLDivElement>) {
    const s = g.current
    if (!s.pts.has(e.pointerId)) return
    const p = local(e.clientX, e.clientY)
    s.pts.set(e.pointerId, p)
    if (s.mode === 'pinch' && s.pts.size >= 2) {
      const [a, b] = [...s.pts.values()]
      const dist = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      const k = Math.max(minK(), Math.min(MAX_K, s.startT.k * dist / s.pinch.dist))
      // World point under the starting midpoint stays under the fingers.
      const wx = (s.pinch.mx - s.startT.x) / s.startT.k, wy = (s.pinch.my - s.startT.y) / s.startT.k
      t.current = clamp({ k, x: mx - wx * k, y: my - wy * k })
      apply()
      return
    }
    if (s.mode === 'pending' && Math.hypot(p.x - s.start.x, p.y - s.start.y) > SLOP) s.mode = 'pan'
    if (s.mode === 'pan') {
      t.current = clamp({ k: s.startT.k, x: s.startT.x + p.x - s.start.x, y: s.startT.y + p.y - s.start.y })
      apply()
    }
  }

  function onUp(e: PointerEvent<HTMLDivElement>, cancelled = false) {
    const s = g.current
    if (!s.pts.has(e.pointerId)) return
    s.pts.delete(e.pointerId)
    if (s.mode === 'pending' && !cancelled) {
      const p = local(e.clientX, e.clientY)
      const now = e.timeStamp
      const dbl = now - s.lastTap.t < DOUBLE_TAP_MS && Math.hypot(p.x - s.lastTap.x, p.y - s.lastTap.y) < 40
      if (dbl) { s.lastTap = { t: 0, x: 0, y: 0 }; fitAll(true) }
      else {
        s.lastTap = { t: now, ...p }
        if (s.downNode && s.downNode !== ROOT) onSelect(s.downNode)
      }
    }
    s.mode = s.pts.size ? 'done' : 'idle'
  }

  // Wheel and Safari's own pinch, on the canvas only.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const p = local(e.clientX, e.clientY)
      if (e.ctrlKey) {
        e.preventDefault()
        const c = t.current
        const k = Math.max(minK(), Math.min(MAX_K, c.k * Math.exp(-e.deltaY * 0.01)))
        const wx = (p.x - c.x) / c.k, wy = (p.y - c.y) / c.k
        t.current = clamp({ k, x: p.x - wx * k, y: p.y - wy * k }); apply()
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        t.current = clamp({ ...t.current, x: t.current.x - e.deltaX }); apply()
      }
    }
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', stop)
    el.addEventListener('gesturechange', stop)
    // Taps are handled on pointerup; without this the browser's follow-up
    // click lands on the sheet that tap just opened and closes it again.
    const noClick = (e: Event) => { if (e.cancelable) e.preventDefault() }
    el.addEventListener('touchend', noClick, { passive: false })
    return () => {
      el.removeEventListener('touchend', noClick)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', stop)
      el.removeEventListener('gesturechange', stop)
    }
  }, [apply, clamp, minK])

  useEffect(() => () => cancelAnimationFrame(anim.current), [])

  // ---- drawing -------------------------------------------------------
  const edges = useMemo(() => graph.edges.map(e => {
    const from = e.from === ROOT ? null : graph.nodes.get(e.from)!
    const to = graph.nodes.get(e.to)!
    const lit = from ? from.status === 'mastered' : to.status !== 'locked'
    const state = lit ? 'is-lit' : to.status === 'locked' ? 'is-locked' : ''
    return { key: `${e.from}>${e.to}`, d: edgePath(e, graph, layout), cls: `st-edge st-edge--${e.kind} ${state}` }
  }), [graph, layout])

  // Lit edges on top so they read through crossings.
  const ordered = [...edges.filter(e => !e.cls.includes('is-lit')), ...edges.filter(e => e.cls.includes('is-lit'))]

  return (
    <div ref={box} className="st-canvas" onPointerDown={onDown} onPointerMove={onMove}
      onPointerUp={e => onUp(e)} onPointerCancel={e => onUp(e, true)} onDoubleClick={() => fitAll(true)}>
      <svg className="st-svg" role="img" aria-label="Skill tree. Drag to pan, pinch to zoom, double-tap to fit. Tap a skill for details.">
        <g ref={layer}>
          {layout.wings.map(w => {
            const r = layout.r1 * 0.6
            return (
              <text key={w.area} className="st-wing" x={r * Math.cos(w.angle)} y={r * Math.sin(w.angle) + 4} textAnchor="middle">
                {(AREA_LABEL[w.area] ?? w.area).toUpperCase()}
              </text>
            )
          })}
          {ordered.map(e => <path key={e.key} d={e.d} className={e.cls} />)}
          <g className="st-root" data-node={ROOT}>
            <circle r={32} className="st-root__ring" />
            <text y={5} textAnchor="middle" className="st-root__text">Start</text>
          </g>
          {[...graph.nodes.values()].map(n => {
            const p = layout.pos.get(n.id)!
            const prog = n.status === 'current' ? progress(n.node.goal, n.node.best_sets) : null
            const C = 2 * Math.PI * (NODE_R + 5)
            return (
              <g key={n.id} data-node={n.id} transform={`translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`}
                className={`st-node is-${n.status}${selected === n.id ? ' is-sel' : ''}`}>
                {n.status === 'mastered' && <circle r={NODE_R + 11} className="st-node__glow" />}
                {n.status === 'current' && <circle r={NODE_R + 5} className="st-node__pulse" />}
                <circle r={NODE_R} className="st-node__disc" />
                {prog && (
                  <circle r={NODE_R + 5} className="st-node__prog" transform="rotate(-90)"
                    strokeDasharray={`${(C * prog.have / prog.need).toFixed(1)} ${C.toFixed(1)}`} />
                )}
                {n.status === 'mastered' && <path d="M-8,0.5 L-2.5,6 L8.5,-5.5" className="st-node__check" />}
                {n.status === 'locked' && (
                  <g className="st-node__lock">
                    <rect x={-7} y={-2} width={14} height={11} rx={2} />
                    <path d="M-4,-2 V-5.5 a4,4 0 0 1 8,0 V-2" />
                  </g>
                )}
                {n.status === 'current' && (
                  <text y={prog ? 4 : 5} textAnchor="middle" className={`st-node__in${prog ? ' st-node__in--prog' : ''}`}>
                    {prog ? `${prog.have}/${prog.need}` : n.node.step}
                  </text>
                )}
                <text textAnchor="middle" className="st-node__label">
                  <tspan x={0} y={NODE_R + 19} className="st-node__name">{shortName(n.node.exercise)}</tspan>
                  {n.node.goal && <tspan x={0} y={NODE_R + 35} className="st-node__goal">{n.node.goal}</tspan>}
                </text>
                {/* Hit area: disc + label, at least 44px tall. */}
                <rect x={-60} y={-NODE_R - 4} width={120} height={NODE_R * 2 + 44} className="st-node__hit" />
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
})

export default SkillTree
