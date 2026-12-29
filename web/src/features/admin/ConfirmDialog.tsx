import { useState } from 'react'
import Sheet from '../../components/Sheet'

/** For actions that can't be undone: the button stays off until the user
 *  types `phrase`. */
export default function ConfirmDialog({ title, message, confirmLabel, phrase, onConfirm, onCancel }: {
  title: string
  message: string
  confirmLabel: string
  phrase: string
  onConfirm: () => Promise<void>
  onCancel: () => void
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    try { await onConfirm() } finally { setBusy(false) }
  }

  return (
    <Sheet title={title} busy={busy} onClose={onCancel}>
      <p>{message}</p>
      <label className="field">
        <span>Type {phrase} to confirm</span>
        <input className="input" value={typed} onChange={e => setTyped(e.target.value)} autoFocus autoComplete="off" />
      </label>
      <div className="sheet__actions">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className="btn btn--danger" onClick={confirm} disabled={busy || typed !== phrase}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}
