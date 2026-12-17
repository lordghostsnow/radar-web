import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyTheme, loadSettings } from './lib/settings'
import './index.css'

// Apply the saved look before the first paint.
applyTheme(loadSettings().theme)

// Keep the install prompt if it fires before the Settings screen mounts.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  ;(window as unknown as { __radarInstall?: Event }).__radarInstall = e
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline support. Some hosts (and preview frames) refuse service workers;
// the app works without one.
if ('serviceWorker' in navigator && import.meta.env.PROD && window.self === window.top) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => registerSW({ immediate: true }))
    .catch(() => {})
}
