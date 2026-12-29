import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Global styles first so component stylesheets can override them.
import './styles/global.css'
import App from './App'

// A tab left open across a deploy asks for page files that no longer exist:
// reload once to pick up the new version. The timestamp stops a loop.
window.addEventListener('vite:preloadError', e => {
  const KEY = 'mheu_reloaded_at'
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { return /* private mode: the error boundary offers a reload */ }
  e.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
