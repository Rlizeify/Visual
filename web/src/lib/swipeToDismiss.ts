// iOS-style swipe-down to dismiss for bottom sheets. No dependencies:
// styles are written straight to the DOM so a drag never re-renders React.
//
// - handle (grabber + header): pointer events + setPointerCapture, so touch
//   and mouse both drag. Give it `touch-action: none` in CSS.
// - scroll (the list): touch events; pulls the sheet only when scrolled to
//   the top and the finger moves down. A non-passive touchmove calls
//   preventDefault only then, so iOS neither scrolls nor rubber-bands.
// - overlay: gets `is-dragging` and `--sheet-dim` (1 → 0) for the scrim.

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/** Vertical movement (px) before a press becomes a drag; under it is a tap. */
export const DRAG_SLOP = 8
/** Dismiss past this share of the sheet's height... */
export const DISMISS_FRACTION = 0.25
/** ...or on a downward flick faster than this (px/ms). */
export const DISMISS_VELOCITY = 0.5
/** Upward pull approaches but never exceeds this (px). */
export const MAX_LIFT = 24
const OUT_MS = 250
const BACK_MS = 200
const VELOCITY_WINDOW_MS = 80

export function shouldDismiss(dragY: number, velocity: number, sheetHeight: number): boolean {
  if (!(dragY > 0)) return false
  return dragY > sheetHeight * DISMISS_FRACTION || velocity > DISMISS_VELOCITY
}

/** Finger offset → sheet offset: 1:1 down, damped and clamped up. */
export function dragOffset(dy: number, maxLift = MAX_LIFT): number {
  if (dy >= 0) return dy
  return -maxLift * (1 - 1 / (-dy / maxLift * 0.5 + 1))
}

export interface Sample { t: number; y: number }

/** px/ms over the last ~80ms of movement (positive = down). */
export function releaseVelocity(samples: readonly Sample[], windowMs = VELOCITY_WINDOW_MS): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  let first = last
  for (let i = samples.length - 2; i >= 0 && last.t - samples[i].t <= windowMs; i--) first = samples[i]
  const dt = last.t - first.t
  return dt > 0 ? (last.y - first.y) / dt : 0
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

interface Options {
  overlayRef: RefObject<HTMLElement>
  panelRef: RefObject<HTMLElement>
  handleRef: RefObject<HTMLElement>
  scrollRef?: RefObject<HTMLElement>
  /** When false (e.g. a request in flight) a drag always springs back. */
  enabled: boolean
  /** The sheet's normal close path; runs after the slide-out. */
  onDismiss: () => void
}

export function useSwipeToDismiss({ overlayRef, panelRef, handleRef, scrollRef, enabled, onDismiss }: Options): void {
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  useEffect(() => {
    const overlay = overlayRef.current
    const panel = panelRef.current
    const handle = handleRef.current
    const scroll = scrollRef?.current ?? null
    if (!overlay || !panel || !handle) return

    let closing = false
    let dragging = false
    let startY = 0
    let dy = 0
    let samples: Sample[] = []

    const apply = () => {
      const off = dragOffset(dy)
      panel.style.transform = `translateY(${off}px)`
      const h = panel.offsetHeight || 1
      overlay.style.setProperty('--sheet-dim', String(Math.max(0, 1 - Math.max(0, off) / h)))
    }

    // t = the input event's timeStamp (when the finger moved, not when we ran).
    const begin = (y: number, t: number) => {
      dragging = true
      startY = y
      dy = 0
      samples = [{ t, y }]
      panel.style.transition = 'none'
      overlay.classList.add('is-dragging')
    }

    const move = (y: number, t: number) => {
      dy = y - startY
      samples.push({ t, y })
      if (samples.length > 20) samples = samples.slice(-10)
      apply()
    }

    const springBack = () => {
      panel.style.transition = reducedMotion() ? 'none' : `transform ${BACK_MS}ms cubic-bezier(0.25, 1, 0.5, 1)`
      panel.style.transform = ''
      overlay.style.removeProperty('--sheet-dim')
    }

    const slideOut = () => {
      closing = true
      if (reducedMotion()) { dismissRef.current(); return }
      const rect = panel.getBoundingClientRect()
      const to = dragOffset(dy) + Math.max(0, window.innerHeight - rect.top)
      panel.style.transition = `transform ${OUT_MS}ms ease-out`
      panel.style.transform = `translateY(${to}px)`
      overlay.style.setProperty('--sheet-dim', '0')
      let done = false
      const fin = () => { if (!done) { done = true; dismissRef.current() } }
      panel.addEventListener('transitionend', fin, { once: true })
      window.setTimeout(fin, OUT_MS + 80)
    }

    const end = (cancelled: boolean) => {
      if (!dragging) return
      dragging = false
      overlay.classList.remove('is-dragging')
      const v = releaseVelocity(samples)
      if (!cancelled && enabledRef.current && shouldDismiss(dy, v, panel.offsetHeight)) slideOut()
      else springBack()
      samples = []
    }

    // A drag that ends over a button must not click it.
    const swallowNextClick = () => {
      const stop = (e: Event) => { e.stopPropagation(); e.preventDefault() }
      window.addEventListener('click', stop, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60)
    }

    // ---- Handle: pointer events (touch + mouse) -------------------------
    let pid: number | null = null
    let pStart = 0
    const onPointerDown = (e: PointerEvent) => {
      if (closing || pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
      pid = e.pointerId
      pStart = e.clientY
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== pid) return
      if (!dragging) {
        if (Math.abs(e.clientY - pStart) < DRAG_SLOP) return
        begin(e.clientY, e.timeStamp)
        try { handle.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
      }
      move(e.clientY, e.timeStamp)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== pid) return
      pid = null
      if (dragging) { swallowNextClick(); end(false) }
    }
    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerId !== pid) return
      pid = null
      end(true)
    }

    // ---- List: touch events, pull only from the top ----------------------
    let tMode: 'idle' | 'pending' | 'drag' | 'scroll' = 'idle'
    let tId = -1
    let tStart = 0
    const ourTouch = (list: TouchList) => {
      for (let i = 0; i < list.length; i++) if (list[i].identifier === tId) return list[i]
      return null
    }
    const onTouchStart = (e: TouchEvent) => {
      if (closing || e.touches.length !== 1) {
        if (tMode === 'drag') end(true)
        tMode = 'scroll'
        return
      }
      tMode = 'pending'
      tId = e.touches[0].identifier
      tStart = e.touches[0].clientY
    }
    const onTouchMove = (e: TouchEvent) => {
      if (tMode !== 'pending' && tMode !== 'drag') return
      const t = ourTouch(e.touches)
      if (!t) return
      if (tMode === 'pending') {
        const d = t.clientY - tStart
        if (scroll!.scrollTop > 0 || d < 0) { tMode = 'scroll'; return }
        if (d === 0) return
        // At the top, moving down: never let the browser scroll or bounce.
        if (e.cancelable) e.preventDefault()
        if (d < DRAG_SLOP) return
        tMode = 'drag'
        begin(t.clientY, e.timeStamp)
      }
      if (e.cancelable) e.preventDefault()
      move(t.clientY, e.timeStamp)
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (ourTouch(e.changedTouches) === null) return
      if (tMode === 'drag') end(e.type === 'touchcancel')
      tMode = 'idle'
    }

    // touch-action: none already stops scrolling here, but Chrome still
    // reads a moving release as a fling and swallows the next tap to
    // "stop" it. Cancelling the touchmoves keeps it from seeing a gesture.
    const onHandleTouchMove = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }

    handle.addEventListener('touchmove', onHandleTouchMove, { passive: false })
    handle.addEventListener('pointerdown', onPointerDown)
    handle.addEventListener('pointermove', onPointerMove)
    handle.addEventListener('pointerup', onPointerUp)
    handle.addEventListener('pointercancel', onPointerCancel)
    if (scroll) {
      scroll.addEventListener('touchstart', onTouchStart, { passive: true })
      scroll.addEventListener('touchmove', onTouchMove, { passive: false })
      scroll.addEventListener('touchend', onTouchEnd)
      scroll.addEventListener('touchcancel', onTouchEnd)
    }
    return () => {
      handle.removeEventListener('touchmove', onHandleTouchMove)
      handle.removeEventListener('pointerdown', onPointerDown)
      handle.removeEventListener('pointermove', onPointerMove)
      handle.removeEventListener('pointerup', onPointerUp)
      handle.removeEventListener('pointercancel', onPointerCancel)
      if (scroll) {
        scroll.removeEventListener('touchstart', onTouchStart)
        scroll.removeEventListener('touchmove', onTouchMove)
        scroll.removeEventListener('touchend', onTouchEnd)
        scroll.removeEventListener('touchcancel', onTouchEnd)
      }
    }
  }, [overlayRef, panelRef, handleRef, scrollRef])
}

/** Freeze the page behind a sheet, iOS Safari included (overflow: hidden
 *  alone still lets it scroll and rubber-band). Restores the scroll spot.
 *  Reference-counted, so locks can nest (a sheet over the full-page skill
 *  tree) and release in any order: the first lock freezes the page, the
 *  last release restores it. `active` false = no lock. */
let locks = 0
let saved: { y: number; position: string; top: string; width: string; overflow: string; overscroll: string } | null = null

export function useBodyScrollLock(active = true): void {
  useLayoutEffect(() => {
    if (!active) return
    const { body, documentElement: html } = document
    if (locks++ === 0) {
      const y = window.scrollY
      saved = {
        y, position: body.style.position, top: body.style.top, width: body.style.width,
        overflow: body.style.overflow, overscroll: html.style.overscrollBehavior,
      }
      body.style.position = 'fixed'
      body.style.top = `-${y}px`
      body.style.width = '100%'
      body.style.overflow = 'hidden'
      html.style.overscrollBehavior = 'none'
    }
    return () => {
      if (--locks > 0 || !saved) return
      const p = saved
      saved = null
      body.style.position = p.position
      body.style.top = p.top
      body.style.width = p.width
      body.style.overflow = p.overflow
      html.style.overscrollBehavior = p.overscroll
      window.scrollTo({ top: p.y, behavior: 'instant' as ScrollBehavior })
    }
  }, [active])
}
