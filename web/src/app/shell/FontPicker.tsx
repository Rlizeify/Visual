import { FONTS, FONT_LABELS, useFont } from '../font'

/** Site-wide display font. Signed in: saved to the profile; guest: device only. */
export default function FontPicker() {
  const { font, setFont } = useFont()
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
