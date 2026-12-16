import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import AuthGate from './components/AuthGate'
import { StoreProvider } from './lib/store'
import { SyncProvider } from './lib/sync'
import './styles.css'

// HashRouter: GitHub Pages has no server-side rewrites for deep links.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <StoreProvider>
        <SyncProvider>
          <AuthGate>
            <App />
          </AuthGate>
        </SyncProvider>
      </StoreProvider>
    </HashRouter>
  </StrictMode>,
)
