import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'
import { startSync } from './sync'
import { applyTheme } from './theme'

applyTheme()

startSync()
// Acronym glossary (spelled out on answer sides): now, and again after the first sync.
void import('./acronyms').then((a) => { void a.loadGlossary(); setTimeout(() => void a.loadGlossary(), 8000) })
// Twin cards (same concept in several chapters) share one schedule: line them up once per launch, after the first sync.
setTimeout(() => void import('./twinStore').then((t) => t.alignTwins()), 8000)

// Ask the browser not to evict our database under storage pressure.
navigator.storage?.persist?.().catch(() => {})

// Installed iPhone apps can hang on to an old version for a long time. Check for a
// new version on launch, whenever the app comes back to the screen, and hourly;
// a found update installs and reloads automatically (registerType: autoUpdate).
// The due count on the app icon: on launch, when the app comes back, and every 15 min.
void import('./appBadge').then(({ updateAppBadge }) => {
  setTimeout(updateAppBadge, 5000)
  document.addEventListener('visibilitychange', () => void updateAppBadge())
  setInterval(updateAppBadge, 15 * 60_000)
})

registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => void reg.update().catch(() => {})
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    setInterval(check, 60 * 60_000)
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
