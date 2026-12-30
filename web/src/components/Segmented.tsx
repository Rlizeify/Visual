// One choice out of a few, side by side. Tab reaches the chosen one,
// arrow keys move the choice.

import type { KeyboardEvent, ReactNode } from 'react'
import './segmented.css'

export interface Choice<T extends string> { value: T; label: ReactNode; disabled?: boolean }

interface Props<T extends string> {
  /** Read out for the group; not shown. */
  label: string
  options: readonly Choice<T>[]
  /** null: nothing chosen (a chart zoomed away from every preset). */
  value: T | null
  onChange: (v: T) => void
  /** equal: fills the row, same widths. wrap: natural widths, wraps. pill: small, for overlays. */
  look?: 'equal' | 'wrap' | 'pill'
}

export default function Segmented<T extends string>({ label, options, value, onChange, look = 'equal' }: Props<T>) {
  const at = options.findIndex(o => o.value === value)

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    let i = Math.max(at, 0)
    do i = (i + step + options.length) % options.length
    while (options[i].disabled && i !== at)
    onChange(options[i].value)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus()
  }

  return (
    <div className={`seg seg--${look}`} role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o, i) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} disabled={o.disabled}
          tabIndex={i === Math.max(at, 0) ? 0 : -1} className="seg__btn" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
