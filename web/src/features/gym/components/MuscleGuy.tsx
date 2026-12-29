// The muscle man beside today's workout: fills as lifts are checked off,
// poses when the last one is. Drawing and movement: lib/muscleGuy.ts.

import { useEffect, useId, useRef } from 'react'
import { createMuscleGuy, type MuscleGuy as Guy } from '../lib/muscleGuy'

/** Resolves once `el` is on screen (or after 1.5s, if scrolling is cut short). */
function onScreen(el: Element): Promise<void> {
  return new Promise(ok => {
    const end = () => { io.disconnect(); clearTimeout(t); ok() }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) end() }, { threshold: 0.9 })
    const t = setTimeout(end, 1500)
    io.observe(el)
  })
}

export function MuscleGuy({ label, done, total, finished }: {
  /** Session name; picks the lit muscles and the poses. */
  label: string
  done: number
  total: number
  /** Goes up by one each time a tap completes the list. */
  finished: number
}) {
  const id = 'mg' + useId().replace(/:/g, '')
  const btn = useRef<HTMLButtonElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const guy = useRef<Guy | null>(null)
  const seen = useRef(finished)
  const full = total > 0 && done >= total
  const level = total > 0 ? Math.min(1, done / total) : 0

  useEffect(() => {
    if (!svg.current) return
    const g = createMuscleGuy(svg.current, id)
    guy.current = g
    return () => { g.destroy(); guy.current = null }
  }, [id])

  useEffect(() => { guy.current?.setDay(label) }, [label])

  useEffect(() => {
    const g = guy.current, el = btn.current
    if (!g || !el) return
    let live = true
    if (level < 1) g.rest()
    if (finished !== seen.current && level >= 1) {
      // The last box is usually far down the list: bring him into view first.
      seen.current = finished
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
      void onScreen(el).then(() => (live ? g.setLevel(1, true) : undefined)).then(() => { if (live) g.flex() })
    } else void g.setLevel(level, true)
    return () => { live = false }
  }, [level, finished])

  return (
    <button ref={btn} type="button" className="gym-guy" disabled={!full} onClick={() => guy.current?.flex()}
      aria-label={full ? 'All lifts done. Show another pose' : `${done} of ${total} lifts done`}>
      <svg ref={svg} viewBox="-112 -46 224 442" aria-hidden="true" />
    </button>
  )
}
