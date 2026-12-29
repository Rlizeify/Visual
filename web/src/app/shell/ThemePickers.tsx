import { useThemePref } from '../theme'
import { ACCENTS, ACCENT_LABELS, DEFAULT_SIGNALS, FONTS, FONT_LABELS, PREFS, SIGNAL_LABELS, type SignalKind } from '../themeOptions'

// Signed in, every pick is saved to the profile; a guest's stays on the device.

export function AccentPicker() {
  const [accent, setAccent] = useThemePref('accent')
  return (
    <div className="accent-picker" role="radiogroup" aria-label="Accent color">
      {ACCENTS.map(a => (
        <button key={a} type="button" role="radio" aria-checked={accent === a}
          aria-label={ACCENT_LABELS[a]} title={ACCENT_LABELS[a]}
          className={`accent-swatch accent-swatch--${a}`} onClick={() => setAccent(a)} />
      ))}
    </div>
  )
}

export function FontPicker() {
  const [font, setFont] = useThemePref('font')
  return (
    <div className="font-picker" role="radiogroup" aria-label="Font">
      {FONTS.map(f => (
        <button key={f} type="button" role="radio" aria-checked={font === f}
          className={`font-picker__btn font-picker__btn--${f}`} onClick={() => setFont(f)}>
          {FONT_LABELS[f]}
        </button>
      ))}
    </div>
  )
}

/** Positive / negative color for the accent: Auto (the accent's default
 *  pair) or a pinned color. */
export function SignalPicker({ kind, label }: { kind: SignalKind; label: string }) {
  const [accent] = useThemePref('accent')
  const [current, setCurrent] = useThemePref(kind)
  const auto = DEFAULT_SIGNALS[accent][kind]
  return (
    <div className="accent-picker accent-picker--wrap" role="radiogroup" aria-label={`${label} color`}>
      {PREFS[kind].values.map(c => {
        const name = c === 'auto' ? `Auto (${SIGNAL_LABELS[auto]})` : SIGNAL_LABELS[c]
        return (
          <button key={c} type="button" role="radio" aria-checked={current === c} aria-label={name} title={name}
            className={`accent-swatch signal-swatch--${c === 'auto' ? auto : c}${c === 'auto' ? ' signal-swatch--auto' : ''}`}
            onClick={() => setCurrent(c)}
          >{c === 'auto' && <span className="signal-swatch__auto" aria-hidden>A</span>}</button>
        )
      })}
    </div>
  )
}
