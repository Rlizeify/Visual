// Full-screen moment: him behind, the emblem in front, embers. A PR
// unlock, a PR (with the rank-up when there is one), or a tier tapped in
// the ladder. Escape, Continue and Back-to-focus all close it.

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { TIERS, emblemSrc, sceneSrc } from '../lib/ranks'

export interface MomentRank { tier: number; div: string }

export interface Moment {
  from: MomentRank
  /** Same as `from` when nothing changed. */
  to: MomentRank
  title: string
  lines: string[]
  big?: boolean
}

export function RankMoment({ m, onClose }: { m: Moment; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    btn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
      if (e.key === 'Tab') { e.preventDefault(); btn.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      back?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (!canvas.current || !box.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const css = getComputedStyle(box.current)
    return embers(canvas.current, ['--tier', '--ember-hot', '--ember'].map(v => css.getPropertyValue(v).trim()), m.big ? 170 : 60)
  }, [m])

  const tierUp = m.from.tier !== m.to.tier
  const rankUp = tierUp || m.from.div !== m.to.div
  return createPortal(
    <div ref={box} className={`gym-moment rank-c${m.to.tier}`} role="dialog" aria-modal="true" aria-labelledby="gym-moment-t">
      <canvas ref={canvas} aria-hidden />
      <div className="gym-moment__in">
        <div className="gym-moment__art">
          <img className="gym-moment__scene" src={sceneSrc(m.from.tier)} alt="" />
          {tierUp && <img className="gym-moment__scene is-next" src={sceneSrc(m.to.tier)} alt="" />}
          <div className="gym-moment__emblem">
            {rankUp && <img className="is-old" src={emblemSrc(m.from.tier, m.from.div)} alt="" />}
            <img className={rankUp ? 'is-new' : undefined} src={emblemSrc(m.to.tier, m.to.div)} alt="" />
          </div>
        </div>
        <h2 id="gym-moment-t" className="gym-moment__title">{m.title}</h2>
        {tierUp && <p className="gym-moment__story">{TIERS[m.to.tier]?.line}</p>}
        {m.lines.map(l => <p key={l}>{l}</p>)}
        <button ref={btn} type="button" className="btn btn--primary" onClick={onClose}>Continue</button>
      </div>
    </div>,
    document.body,
  )
}

/** One burst that drifts up and burns out. Returns a stop function. */
function embers(cv: HTMLCanvasElement, colors: string[], n: number): () => void {
  const x = cv.getContext('2d')
  if (!x) return () => {}
  const d = Math.min(2, devicePixelRatio || 1)
  const W = cv.width = innerWidth * d, H = cv.height = innerHeight * d
  const P = Array.from({ length: n }, () => {
    const a = Math.random() * 2 * Math.PI, v = (2 + Math.random() * 11) * d
    return { x: W / 2, y: H * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3 * d, r: (1 + Math.random() * 2.4) * d, w: Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)], l: 1 }
  })
  x.globalCompositeOperation = 'lighter'
  let raf = 0, last = performance.now()
  const tick = (t: number) => {
    const k = Math.min(2.5, (t - last) / 16.7)
    last = t
    x.clearRect(0, 0, W, H)
    let live = false
    for (const p of P) {
      p.w += 0.05 * k; p.vx = p.vx * 0.97 + Math.sin(p.w * 2) * 0.12 * d; p.vy = p.vy * 0.965 - 0.05 * d * k
      p.x += p.vx * k; p.y += p.vy * k; p.l -= 0.007 * k
      if (p.l <= 0) continue
      live = true
      x.fillStyle = p.c
      for (const [r, o] of [[p.r, 1], [p.r * 3.4, 0.2]]) {
        x.globalAlpha = Math.min(1, p.l * 2) * o
        x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill()
      }
    }
    if (live) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(raf)
}
