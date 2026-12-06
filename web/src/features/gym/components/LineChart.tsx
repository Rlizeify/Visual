// Small SVG line chart for dates on x: optional dots, a line, and a
// shaded band. Sized by ResizeObserver (CSS pixels), tap/drag to read a
// point. No chart library.

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { dayNum, monthDay } from '../lib/format'

export interface Pt { d: string; y: number }
export interface BandPt { d: string; lo: number; hi: number }

interface Props {
  dots?: Pt[]
  line?: Pt[]
  band?: BandPt[]
  /** Shown in the readout for the nearest dot/line point. */
  readout: (d: string) => ReactNode
  yLabel: (v: number) => string
  ariaLabel: string
  height?: number
}

const PAD = { l: 40, r: 10, t: 10, b: 22 }

function niceStep(range: number, target = 4): number {
  const raw = range / target || 1
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw) ?? raw
}

export default function LineChart({ dots = [], line = [], band = [], readout, yLabel, ariaLabel, height }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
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

  const dates = useMemo(() => {
    const s = new Set<string>()
    for (const p of dots) s.add(p.d)
    for (const p of line) s.add(p.d)
    return [...s].sort()
  }, [dots, line])

  if (dates.length === 0) return <div ref={boxRef} className="gym-empty-chart faint">No points in this range.</div>

  const xs = [...dates.map(dayNum), ...band.map(b => dayNum(b.d))]
  let x0 = Math.min(...xs), x1 = Math.max(...xs)
  if (x1 === x0) { x0 -= 1; x1 += 1 }
  const ys = [...dots.map(p => p.y), ...line.map(p => p.y), ...band.flatMap(b => [b.lo, b.hi])]
  let y0 = Math.min(...ys), y1 = Math.max(...ys)
  const pad = (y1 - y0) * 0.08 || 1
  y0 -= pad; y1 += pad

  const sx = (n: number) => PAD.l + (n - x0) / (x1 - x0) * (W - PAD.l - PAD.r)
  const sy = (v: number) => PAD.t + (y1 - v) / (y1 - y0) * (H - PAD.t - PAD.b)
  const linePath = line.map((p, i) => `${i ? 'L' : 'M'}${sx(dayNum(p.d)).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')
  const bandPath = band.length > 1
    ? band.map((b, i) => `${i ? 'L' : 'M'}${sx(dayNum(b.d)).toFixed(1)},${sy(b.hi).toFixed(1)}`).join('')
      + [...band].reverse().map(b => `L${sx(dayNum(b.d)).toFixed(1)},${sy(b.lo).toFixed(1)}`).join('') + 'Z'
    : ''

  const yStep = niceStep(y1 - y0)
  const yTicks: number[] = []
  for (let t = Math.ceil(y0 / yStep) * yStep; t <= y1; t += yStep) yTicks.push(t)
  const xCount = Math.max(2, Math.floor((W - PAD.l - PAD.r) / 90))
  const xTicks = Array.from({ length: xCount }, (_, i) => Math.round(x0 + (x1 - x0) * i / (xCount - 1)))
  const thisYear = new Date().getFullYear()
  const spanYears = (x1 - x0) > 300

  const active = sel ?? dates[dates.length - 1]

  function onPointer(e: PointerEvent<SVGSVGElement>) {
    if (e.type === 'pointermove' && e.buttons === 0 && e.pointerType === 'mouse') return
    const rect = svgRef.current!.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width * W
    const n = x0 + (px - PAD.l) / (W - PAD.l - PAD.r) * (x1 - x0)
    let best = dates[0], bestD = Infinity
    for (const d of dates) {
      const dist = Math.abs(dayNum(d) - n)
      if (dist < bestD) { bestD = dist; best = d }
    }
    setSel(best)
  }

  const ax = sx(dayNum(active))
  return (
    <div className="gym-chart" ref={boxRef}>
      <div className="gym-chart__readout" aria-live="polite">{readout(active)}</div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={ariaLabel}
        onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); onPointer(e) }}
        onPointerMove={onPointer}
      >
        {yTicks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} className="gym-chart__grid" />
            <text x={PAD.l - 6} y={sy(t) + 4} textAnchor="end" className="gym-chart__tick">{yLabel(t)}</text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={i} x={sx(t)} y={H - 6} className="gym-chart__tick"
            textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}>
            {monthDay(new Date(t * 86_400_000).toISOString().slice(0, 10), spanYears ? -1 : thisYear)}
          </text>
        ))}
        {bandPath && <path d={bandPath} className="gym-chart__band" />}
        {dots.map(p => (
          <circle key={p.d} cx={sx(dayNum(p.d))} cy={sy(p.y)} r={dots.length > 120 ? 1.6 : 2.6} className="gym-chart__dot" />
        ))}
        {linePath && <path d={linePath} className="gym-chart__line" />}
        <line x1={ax} x2={ax} y1={PAD.t} y2={H - PAD.b} className="gym-chart__cursor" />
      </svg>
    </div>
  )
}
