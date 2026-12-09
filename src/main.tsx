import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { readAuthRedirectError } from './domain/signIn.ts'

const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing the #root element')

// A failed sign-in link comes back with the error in the URL hash. Read it before the Supabase
// client starts (it is created lazily, on first use), then remove it so a reload does not show it
// again. A successful link's tokens are left for the client to pick up.
const redirectError = readAuthRedirectError(window.location.hash)
if (redirectError) {
  console.error(`Sign-in link failed: ${redirectError.code}`)
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
}

createRoot(root).render(
  <StrictMode>
    <App authRedirectError={redirectError?.message ?? null} />
  </StrictMode>,
)
