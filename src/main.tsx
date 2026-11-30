import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { App } from './app'
import { initializeTheme } from './app/theme'
import { AuthProvider } from './features/auth/AuthProvider'
import { ActionAuthorizationProvider } from './features/auth/ActionAuthorizationProvider'
import { createAppQueryClient } from './app/queryClient'
import { API_BASE_URL } from './features/auth/auth.api'
import './style.css'
import './audit.css'
import './theme.css'
import './mobile.css'

initializeTheme()

// Open the connection to the API server while the app is still loading.
try {
  const apiOrigin = new URL(API_BASE_URL, window.location.href).origin
  if (apiOrigin !== window.location.origin) {
    const link = document.createElement('link')
    link.rel = 'preconnect'
    link.href = apiOrigin
    link.crossOrigin = 'use-credentials'
    document.head.appendChild(link)
  }
} catch { /* preconnect is only a hint */ }

const queryClient = createAppQueryClient()

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ActionAuthorizationProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
        </ActionAuthorizationProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
