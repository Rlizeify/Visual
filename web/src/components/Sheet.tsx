// The site's one pop-up. Portal, scroll lock, focus in and back out,
// Escape, tap outside, Close and swipe-down all live here; callers pass a
// title and content.

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock, useSwipeToDismiss } from '../lib/swipeToDismiss'
import './sheet.css'

interface Props {
  title: ReactNode
  /** Small line above the title. */
  eyebrow?: ReactNode
  /** Stays put under the header while the content scrolls. */
  toolbar?: ReactNode
  /** A request is in flight: every way of closing is off. */
  busy?: boolean
  wide?: boolean
  onClose: () => void
  children: ReactNode
}

export default function Sheet({ title, eyebrow, toolbar, busy = false, wide = false, onClose, children }: Props) {
  const overlay = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useBodyScrollLock()
  useSwipeToDismiss({ overlayRef: overlay, panelRef: panel, handleRef: handle, scrollRef: body, enabled: !busy, onDismiss: onClose })

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    // A field with autoFocus inside keeps the focus it already has.
    if (!panel.current?.contains(opener)) panel.current?.focus()
    return () => opener?.focus?.({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  return createPortal(
    <div ref={overlay} className={`sheet${wide ? ' sheet--wide' : ''}`} onClick={() => { if (!busy) onClose() }}>
      <div ref={panel} className="sheet__panel" role="dialog" aria-modal="true" aria-labelledby={titleId}
        tabIndex={-1} onClick={e => e.stopPropagation()}>
        <div ref={handle} className="sheet__drag">
          <span className="sheet__grabber" aria-hidden="true" />
          <div className="sheet__head">
            <div className="sheet__titles">
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <h2 id={titleId} className="sheet__title">{title}</h2>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onClose} disabled={busy}>Close</button>
          </div>
        </div>
        {toolbar}
        <div ref={body} className="sheet__body" aria-busy={busy}>{children}</div>
      </div>
    </div>,
    document.body,
  )
}
