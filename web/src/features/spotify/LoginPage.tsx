// /spotify-login — link Spotify to the signed-in account.

import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { buildAuthUrl, type CallbackErrorReason } from '../../services/spotify/auth'
import { useAuth } from '../../context/AuthContext'
import { isSpotifyLinked, useSpotifyLink } from '../../app/spotifySession'
import LoadingScreen from '../../components/LoadingScreen'
import '../../pages/auth/auth.css'

const ERROR_COPY: Record<CallbackErrorReason, string> = {
  access_denied:         'You declined the Spotify permission prompt. Try again to continue.',
  state_mismatch:        'Something interfered with the sign-in (security check failed). Try again from this device.',
  missing_code:          'Sign-in state was lost between Spotify and this page. Try again.',
  token_exchange_failed: "Spotify couldn't complete the sign-in. Try again — if it keeps failing, the app may need to be reconnected.",
  network:               "Couldn't reach Spotify. Check your connection and try again.",
}

function isErrorReason(s: string | null): s is CallbackErrorReason {
  return s !== null && Object.prototype.hasOwnProperty.call(ERROR_COPY, s)
}

export default function LoginPage() {
  const { user, loading } = useAuth()
  const link = useSpotifyLink()
  const [authUrl, setAuthUrl] = useState<string | null>(null)
  const [params] = useSearchParams()
  const rawError = params.get('error')
  const errorReason = isErrorReason(rawError) ? rawError : null

  useEffect(() => { buildAuthUrl().then(setAuthUrl) }, [])

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login?next=%2Fspotify-login" replace />
  if (isSpotifyLinked(link)) return <Navigate to="/m" replace />

  return (
    <main className="page auth">
      <div className="container container--narrow">
        <section className="card auth__card">
          <p className="eyebrow">Visualizer</p>
          <h1 className="auth__title">Connect Spotify</h1>
          <p className="muted">
            The visualizer shows what you&apos;re playing and lets you control playback. MHEU never
            stores your Spotify password.
          </p>
          {errorReason && <p className="alert" role="alert">{ERROR_COPY[errorReason]}</p>}
          <button type="button" className="btn btn--spotify btn--block"
            onClick={() => { if (authUrl) window.location.href = authUrl }} disabled={!authUrl}>
            Continue with Spotify
          </button>
          <Link to="/" className="link-btn auth__alt">Not now</Link>
        </section>
      </div>
    </main>
  )
}
