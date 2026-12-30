import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { AuthProvider } from './auth/AuthProvider'
import { ConfigMissing } from './components/ConfigMissing'
import { configMissing } from './lib/supabase'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configMissing ? (
      <ConfigMissing />
    ) : (
      <AuthProvider>
        <App />
      </AuthProvider>
    )}
  </StrictMode>,
)
