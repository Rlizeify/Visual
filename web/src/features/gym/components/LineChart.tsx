// Small SVG line chart for dates on x: optional dots, a line, and a
// shaded band. Sized by ResizeObserver (CSS pixels). No chart library.
//
// Plain charts: tap or drag to read a point.
// With `view` + `zoom` (Body weight): the x-window is controlled by the
// parent; pinch zooms, a horizontal one-finger drag pans, tap-and-hold
// scrubs the readout, double-tap resets. Vertical drags stay page scroll
// (touch-action: pan-y; we only cancel touchmove once we own a gesture).
// Desktop: drag scrubs, trackpad pinch (ctrl+wheel) zooms, sideways
// wheel pans, double-click resets.

import { useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { dayNum, isoFromDay, monthDay } from '../lib/format'
import { clampView, splitAtGaps, zoomView, type View } from '../lib/weightChart'

export interface Pt { d: string; y: number }
export interface BandPt { d: string; lo: number; hi: number }

export interface Zoom {
  /** Data limits for zoom/pan, in day numbers. */
  min: number
  max: number
  minSpan: number
  onView: (v: View) => void
  /** Double-tap: back to the preset. */
  onReset: () => void
}

interface Props {
  dots?: Pt[]
  line?: Pt[]
  band?: BandPt[]
  /** Shown in the readout for the nearest dot/line point. */
  readout: (d: string) => ReactNode
  /** `step` is the tick spacing: use it to pick decimals (stepDigits). */
  yLabel: (v: number, step: number) => string
  ariaLabel: string
  height?: number
  /** Visible x-window (day numbers). Default: the data's extent. */
  view?: View | null
  /** Break the line where neighbours are more than this many days apart
   *  (a faint dashed connector marks the gap). */
  breakGapDays?: number
  zoom?: Zoom
}

const PAD = { l: 40, r: 10, t: 10, b: 22 }
const HOLD_MS = 280
const SLOP = 8
const DOUBLE_TAP_MS = 320

/** Decimals that keep neighbouring y labels distinct. */
export function stepDigits(step: number): number {
  let d = 0
  while (d < 3 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-6) d++
  return d
}

function niceStep(range: number, target = 4): number {
  const raw = range / target || 1
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw) ?? raw
}

type Mode = 'idle' | 'pending' | 'scrub' | 'pan' | 'pinch' | 'scroll' | 'done'

export default function LineChart({ dots = [], line = [], band = [], readout, yLabel, ariaLabel, height, view, breakGapDays, zoom }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const clipId = useId().replace(/:/g, '')
  const [W, setW] = useState(320)
  const H = height ?? Math.round(Math.min(300, Math.max(180, W * 0.55)))
  const [sel, setSel] = useState<string | null>(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ---- x-window -----------------------------------------------------
  const allDates = useMemo(() => {
    const s = new Set<string>()
    for (const p of dots) s.add(p.d)
    for (const p of line) s.add(p.d)
    return [...s].sort()
  }, [dots, line])

  let x0: number, x1: number
  if (view) { x0 = view.x0; x1 = view.x1 } else {
    const xs = [...allDates.map(dayNum), ...band.map(b => dayNum(b.d))]
    x0 = xs.length ? Math.min(...xs) : 0
    x1 = xs.length ? Math.max(...xs) : 1
  }
  // A single day: half a day each side, so the one tick is that date.
  if (x1 - x0 < 1) { const m = (x0 + x1) / 2; x0 = m - 0.5; x1 = m + 0.5 }
  const inView = (d: string) => { const n = dayNum(d); return n >= x0 - 1e-6 && n <= x1 + 1e-6 }
  const dates = view ? allDates.filter(inView) : allDates

  const plotW = W - PAD.l - PAD.r
  const sx = (n: number) => PAD.l + (n - x0) / (x1 - x0) * plotW

  // Live geometry for the gesture handlers (they outlive a render).
  const geo = useRef({ x0, x1, plotW, W, dates, zoom })
  geo.current = { x0, x1, plotW, W, dates, zoom }

  // ---- y-scale from what is visible ----------------------------------
  const ys: number[] = []
  for (const p of dots) if (inView(p.d)) ys.push(p.y)
  for (const b of band) if (inView(b.d)) ys.push(b.lo, b.hi)
  for (let i = 0; i < line.length; i++) {
    const p = line[i]
    if (inView(p.d)) { ys.push(p.y); continue }
    // A segment crossing an edge: its value at the edge counts too.
    const q = line[i + 1]
    if (!q) continue
    const a = dayNum(p.d), b = dayNum(q.d)
    if (breakGapDays !== undefined && b - a > breakGapDays) continue
    for (const edge of [x0, x1]) {
      if (a < edge && b > edge) ys.push(p.y + (q.y - p.y) * (edge - a) / (b - a))
    }
  }

  // ---- gestures (zoomable only) --------------------------------------
  const g = useRef({
    mode: 'idle' as Mode,
    pts: new Map<number, { x: number; y: number }>(),
    start: { x: 0, y: 0, t: 0 },
    startView: { x0: 0, x1: 1 } as View,
    pinch: { dist: 1, midFrac: 0 },
    hold: 0 as ReturnType<typeof setTimeout> | 0,
    lastTap: { t: 0, x: 0 },
    raf: 0,
    pending: null as View | null,
  })

  const toSvgX = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    return (clientX - rect.left) / rect.width * geo.current.W
  }
  const frac = (clientX: number) => (toSvgX(clientX) - PAD.l) / geo.current.plotW

  function pick(clientX: number) {
    const { x0: a, x1: b, plotW: pw, dates: ds } = geo.current
    if (!ds.length) return
    const n = a + (toSvgX(clientX) - PAD.l) / pw * (b - a)
    let best = ds[0], bestD = Infinity
    for (const d of ds) {
      const dist = Math.abs(dayNum(d) - n)
      if (dist < bestD) { bestD = dist; best = d }
    }
    setSel(best)
  }

  function emit(v: View) {
    const z = geo.current.zoom
    if (!z) return
    g.current.pending = clampView(v, z.min, z.max, z.minSpan)
    if (g.current.raf) return
    g.current.raf = requestAnimationFrame(() => {
      g.current.raf = 0
      if (g.current.pending) z.onView(g.current.pending)
    })
  }

  const clearHold = () => { if (g.current.hold) { clearTimeout(g.current.hold); g.current.hold = 0 } }

  function onDown(e: PointerEvent<SVGSVGElement>) {
    if (!zoom || e.pointerType === 'mouse') {
      (e.target as Element).setPointerCapture?.(e.pointerId)
      pick(e.clientX)
      return
    }
    const s = g.current
    s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    svgRef.current?.setPointerCapture?.(e.pointerId)
    if (s.pts.size === 2) {
      clearHold()
      const [p, q] = [...s.pts.values()]
      s.mode = 'pinch'
      s.startView = { x0: geo.current.x0, x1: geo.current.x1 }
      s.pinch = { dist: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)), midFrac: frac((p.x + q.x) / 2) }
      return
    }
    if (s.pts.size > 2) return
    s.mode = 'pending'
    s.start = { x: e.clientX, y: e.clientY, t: e.timeStamp }
    s.startView = { x0: geo.current.x0, x1: geo.current.x1 }
    clearHold()
    s.hold = setTimeout(() => {
      s.hold = 0
      if (s.mode === 'pending') { s.mode = 'scrub'; pick(s.start.x) }
    }, HOLD_MS)
  }

  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (!zoom || e.pointerType === 'mouse') {
      if (e.pointerType === 'mouse' && e.buttons === 0) return
      pick(e.clientX)
      return
    }
    const s = g.current
    if (!s.pts.has(e.pointerId)) return
    s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (s.mode === 'pinch' && s.pts.size >= 2) {
      const [p, q] = [...s.pts.values()]
      const dist = Math.max(20, Math.hypot(p.x - q.x, p.y - q.y))
      emit(zoomView(s.startView, s.pinch.dist / dist, s.pinch.midFrac, frac((p.x + q.x) / 2)))
      return
    }
    const dx = e.clientX - s.start.x, dy = e.clientY - s.start.y
    if (s.mode === 'pending' && Math.hypot(dx, dy) > SLOP) {
      clearHold()
      s.mode = Math.abs(dx) > Math.abs(dy) ? 'pan' : 'scroll'
    }
    if (s.mode === 'scrub') pick(e.clientX)
    else if (s.mode === 'pan') {
      const span = s.startView.x1 - s.startView.x0
      const shift = -(toSvgX(e.clientX) - toSvgX(s.start.x)) / geo.current.plotW * span
      emit({ x0: s.startView.x0 + shift, x1: s.startView.x1 + shift })
    }
  }

  function onUp(e: PointerEvent<SVGSVGElement>, cancelled = false) {
    if (!zoom || e.pointerType === 'mouse') return
    const s = g.current
    s.pts.delete(e.pointerId)
    clearHold()
    if (s.mode === 'pending' && !cancelled) {
      pick(e.clientX)
      const now = e.timeStamp
      if (now - s.lastTap.t < DOUBLE_TAP_MS && Math.abs(e.clientX - s.lastTap.x) < 40) {
        s.lastTap = { t: 0, x: 0 }
        zoom.onReset()
      } else s.lastTap = { t: now, x: e.clientX }
    }
    // Lifting one finger of a pinch ends the gesture until all are up.
    s.mode = s.pts.size ? 'done' : 'idle'
  }

  // Native listeners: cancel touch scrolling only for gestures we own;
  // trackpad pinch / sideways wheel; Safari's page pinch on the chart.
  useEffect(() => {
    const el = svgRef.current
    if (!el || !zoom) return
    const onTouchMove = (e: TouchEvent) => {
      const m = g.current.mode
      if (e.cancelable && (e.touches.length > 1 || m === 'scrub' || m === 'pan' || m === 'pinch' || m === 'done')) e.preventDefault()
    }
    const onWheel = (e: WheelEvent) => {
      const { x0: a, x1: b } = geo.current
      if (e.ctrlKey) {
        e.preventDefault()
        const f = frac(e.clientX)
        emit(zoomView({ x0: a, x1: b }, Math.exp(e.deltaY * 0.01), f))
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        const shift = e.deltaX / geo.current.plotW * (b - a)
        emit({ x0: a + shift, x1: b + shift })
      }
    }
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', stop)
    return () => {
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', stop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!zoom])

  useEffect(() => () => {
    clearHold()
    if (g.current.raf) cancelAnimationFrame(g.current.raf)
  }, [])

  // Zoomed into a gap: keep the chart, or a finger that is still down would
  // lose its listeners and the gesture could never end.
  const empty = dates.length === 0
  if (empty && !zoom) return <div ref={boxRef} className="gym-empty-chart faint">No points in this range.</div>
  if (!ys.length) ys.push(0, 1)

  let y0 = Math.min(...ys), y1 = Math.max(...ys)
  const pad = (y1 - y0) * 0.08 || 1
  y0 -= pad; y1 += pad
  const sy = (v: number) => PAD.t + (y1 - v) / (y1 - y0) * (H - PAD.t - PAD.b)
  const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(dayNum(p.d)).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')

  const segments = breakGapDays === undefined ? [line] : splitAtGaps(line, breakGapDays)
  const gaps: [Pt, Pt][] = []
  for (let i = 1; i < segments.length; i++) gaps.push([segments[i - 1][segments[i - 1].length - 1], segments[i][0]])
  const bandPath = band.length > 1
    ? band.map((b, i) => `${i ? 'L' : 'M'}${sx(dayNum(b.d)).toFixed(1)},${sy(b.hi).toFixed(1)}`).join('')
      + [...band].reverse().map(b => `L${sx(dayNum(b.d)).toFixed(1)},${sy(b.lo).toFixed(1)}`).join('') + 'Z'
    : ''

  const yStep = niceStep(y1 - y0)
  const yTicks: number[] = []
  for (let i = Math.ceil(y0 / yStep); i * yStep <= y1; i++) yTicks.push(+(i * yStep).toFixed(6))

  // x ticks on whole days: the first is the window's real first day.
  const first = Math.ceil(x0 - 1e-6), last = Math.floor(x1 + 1e-6)
  const xCount = Math.max(2, Math.floor(plotW / 90))
  const xTicks = last <= first
    ? [first]
    : [...new Set(Array.from({ length: xCount }, (_, i) => Math.round(first + (last - first) * i / (xCount - 1))))]
  const thisYear = new Date().getFullYear()
  const spanYears = (x1 - x0) > 300

  const active = sel && dates.includes(sel) ? sel : dates.at(-1)
  const r = dots.length > 120 && (x1 - x0) > 120 ? 1.6 : 2.6

  return (
    <div className={`gym-chart${zoom ? ' gym-chart--zoom' : ''}`} ref={boxRef}>
      <div className="gym-chart__readout" aria-live="polite">{active ? readout(active) : <span className="faint">Nothing logged in this range.</span>}</div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={ariaLabel}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={e => onUp(e)}
        onPointerCancel={e => onUp(e, true)}
        onDoubleClick={zoom ? () => zoom.onReset() : undefined}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={PAD.l - r} y={0} width={plotW + 2 * r} height={H - PAD.b + r} />
          </clipPath>
        </defs>
        {!empty && yTicks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} className="gym-chart__grid" />
            <text x={PAD.l - 6} y={sy(t) + 4} textAnchor="end" className="gym-chart__tick">{yLabel(t, yStep)}</text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={t} x={sx(t)} y={H - 6} className="gym-chart__tick"
            textAnchor={xTicks.length === 1 ? 'middle' : i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}>
            {monthDay(isoFromDay(t), spanYears ? -1 : thisYear)}
          </text>
        ))}
        <g clipPath={`url(#${clipId})`}>
          {bandPath && <path d={bandPath} className="gym-chart__band" />}
          {dots.map(p => (
            <circle key={p.d} cx={sx(dayNum(p.d))} cy={sy(p.y)} r={r} className="gym-chart__dot" />
          ))}
          {gaps.map(([a, b]) => (
            <line key={a.d} x1={sx(dayNum(a.d))} y1={sy(a.y)} x2={sx(dayNum(b.d))} y2={sy(b.y)} className="gym-chart__gap" />
          ))}
          {segments.map(s => s.length > 1 && <path key={s[0].d} d={path(s)} className="gym-chart__line" />)}
        </g>
        {active && <line x1={sx(dayNum(active))} x2={sx(dayNum(active))} y1={PAD.t} y2={H - PAD.b} className="gym-chart__cursor" />}
      </svg>
    </div>
  )
}
