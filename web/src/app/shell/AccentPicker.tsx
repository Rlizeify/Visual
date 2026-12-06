import { ACCENTS, ACCENT_LABELS, DEFAULT_SIGNALS, SIGNALS, SIGNAL_LABELS, useAccent, useSignals, type SignalChoice, type SignalKind } from '../accent'

/** Three swatches. Works signed in (saves to profile) or as a guest (device only). */
export default function AccentPicker({ compact = false }: { compact?: boolean }) {
  const { accent, setAccent } = useAccent()
  return (
    <div className={`accent-picker${compact ? ' accent-picker--compact' : ''}`} role="radiogroup" aria-label="Accent color">
      {ACCENTS.map(a => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={accent === a}
          aria-label={ACCENT_LABELS[a]}
          title={ACCENT_LABELS[a]}
          className={`accent-swatch accent-swatch--${a}`}
          onClick={() => setAccent(a)}
        />
      ))}
    </div>
  )
}

/** Positive / negative color for the accent: Auto (the accent's default
 *  pair) or a pinned color. Saved like the accent. */
export function SignalPicker({ kind, label }: { kind: SignalKind; label: string }) {
  const { accent } = useAccent()
  const { signals, setSignal } = useSignals()
  const current = signals[kind]
  const auto = DEFAULT_SIGNALS[accent][kind]
  const choices: SignalChoice[] = ['auto', ...SIGNALS]
  return (
    <div className="accent-picker accent-picker--wrap" role="radiogroup" aria-label={`${label} color`}>
      {choices.map(c => {
        const name = c === 'auto' ? `Auto (${SIGNAL_LABELS[auto]})` : SIGNAL_LABELS[c]
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={current === c}
            aria-label={name}
            title={name}
            className={`accent-swatch signal-swatch--${c === 'auto' ? auto : c}${c === 'auto' ? ' signal-swatch--auto' : ''}`}
            onClick={() => setSignal(kind, c)}
          >{c === 'auto' && <span className="signal-swatch__auto" aria-hidden>A</span>}</button>
        )
      })}
    </div>
  )
}
