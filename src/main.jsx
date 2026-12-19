import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { DEMO } from './lib/supabase'
import { AuthProvider } from './auth'
import App from './App'
import { ConfirmProvider } from './components/Confirm'
import './lib/install'
import './lib/storage'
import './lib/theme'
import './styles.css'

const Router = DEMO ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <AuthProvider>
        <ConfirmProvider>
          <App />
        </ConfirmProvider>
      </AuthProvider>
    </Router>
  </StrictMode>
)

if (matchMedia('(display-mode: standalone)').matches) screen.orientation?.lock?.('portrait').catch(() => {})

if ('serviceWorker' in navigator && import.meta.env.PROD && !DEMO) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}
