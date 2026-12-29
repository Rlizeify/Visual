// Page loading. If it drags on, offers a reload and a sign-out. It never
// clears saved data by itself: check-offs and guest investing data live in
// localStorage, and slow signal is not a reason to lose them.

import { useEffect, useState } from 'react'
import { signOutHere } from '../lib/supabase'

const SLOW_MS = 5000
const STUCK_MS = 15000

export default function LoadingScreen({ label = 'Loading MHEU' }: { label?: string }) {
  const [stage, setStage] = useState<'normal' | 'slow' | 'stuck'>('normal')

  useEffect(() => {
    const slow = setTimeout(() => setStage('slow'), SLOW_MS)
    const stuck = setTimeout(() => setStage('stuck'), STUCK_MS)
    return () => { clearTimeout(slow); clearTimeout(stuck) }
  }, [])

  return (
    <div className="loading">
      <div className="loading__mark">MHEU</div>
      <div className="loading__spinner" role="status" aria-label={label} />
      {stage === 'slow' && <p className="muted" aria-live="polite">Taking longer than usual…</p>}
      {stage === 'stuck' && (
        <div className="card loading__help stack" aria-live="polite">
          <p>Still loading. Check your connection, then try again.</p>
          <button type="button" className="btn btn--primary btn--block" onClick={() => window.location.reload()}>Try again</button>
          <button type="button" className="btn btn--block"
            onClick={async () => { await signOutHere(); window.location.href = '/login' }}>Sign out</button>
        </div>
      )}
    </div>
  )
}
