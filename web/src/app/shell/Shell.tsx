// App shell: one NavBar, registry-driven routes, global listeners.

import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ROUTES, routeFor } from '../routes'
import { useThemeSync } from '../theme'
import { supabase } from '../../lib/supabase'
import { useSpotifySessionSync } from '../spotifySession'
import { useSongUnlockSync } from '../songUnlock'
import { useMouseIdle } from '../../shared/hooks/useMouseIdle'
import { useObsessionEgg } from './useObsessionEgg'
import NavBar from './NavBar'
import Gate from './Gate'
import ErrorBoundary from '../../components/ErrorBoundary'
import LoadingScreen from '../../components/LoadingScreen'
import Notice from '../../components/Notice'
import './shell.css'

const Login = lazy(() => import('../../pages/auth/Login'))
const Signup = lazy(() => import('../../pages/auth/Signup'))
const ResetPassword = lazy(() => import('../../pages/auth/ResetPassword'))
const SpotifyLoginPage = lazy(() => import('../../features/spotify/LoginPage'))
const SpotifyCallback = lazy(() => import('../../features/spotify/SpotifyCallback'))

// Auth-flow pages: not in the registry (never in nav or on the landing
// page), but routed here. /admin/login now forwards to the shared login.
const AUTH_PATHS = ['/login', '/signup', '/reset-password', '/spotify-login', '/callback']

export default function Shell() {
  const location = useLocation()
  const route = routeFor(location.pathname)
  const [banner, dismissBanner] = useSpotifySessionSync()
  const pointerActive = useMouseIdle(3000)
  useSongUnlockSync()
  useThemeSync()
  useObsessionEgg()

  // A reset link that Supabase sent to the home page instead still ends up
  // at the new-password form.
  const navigate = useNavigate()
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') navigate('/reset-password', { replace: true })
    })
    return () => data.subscription.unsubscribe()
  }, [navigate])

  useEffect(() => {
    const t = route && !route.hidden && route.path !== '/' ? `${route.title} · MHEU`
      : route?.hidden ? route.title
      : 'MHEU'
    document.title = t
  }, [route])

  const showNav = route ? route.chrome === 'nav' : AUTH_PATHS.includes(location.pathname)
  const onVisualizer = route?.path === '/m'

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      {banner && (
        <div role="status" className="banner">
          <span>{banner}</span>
          <button type="button" className="btn btn--sm" onClick={dismissBanner}>Dismiss</button>
        </div>
      )}
      {showNav && <NavBar faded={onVisualizer && !pointerActive} />}
      <div id="main">
        <ErrorBoundary resetKey={location.pathname} fallback={() => (
          <Notice title="This page hit a problem"
            actions={<button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>Reload</button>}>
            Reloading usually fixes it. Your saved data is fine.
          </Notice>
        )}>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              {ROUTES.map(r => {
                const Page = r.component
                return <Route key={r.path} path={r.path} element={<Gate route={r}><Page /></Gate>} />
              })}
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/spotify-login" element={<SpotifyLoginPage />} />
              <Route path="/callback" element={<SpotifyCallback />} />
              <Route path="/admin/login" element={<Navigate to="/login?next=%2Fadmin" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </div>
    </>
  )
}
