import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { readAuthRedirectError, readSignInLink } from './domain/signIn.ts'

const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing the #root element')

// Sign-in links come back to the app in one of three shapes. All are read before the Supabase
// client starts (it is created lazily, on first use):
// - `?token_hash=...`: removed from the URL, then exchanged only when the person taps "Finish
//   signing in" (App.tsx). Email scanners (Microsoft Defender and others) open links and run the
//   page's JavaScript; exchanging on load let a scanner spend the one-time token, which also
//   killed the typed code. Seen 2026-12-15 in the Supabase auth logs.
// - an error in the query string or hash: shown on the sign-in page, then removed so a reload does
//   not show it again (and supabase-js never sees it).
// - `#access_token=...` (Supabase's default email link): left for supabase-js to pick up.
const { search, hash, pathname } = window.location
const redirectError = readAuthRedirectError(search, hash)
const signInLink = redirectError ? null : readSignInLink(search)
if (redirectError || signInLink) {
  if (redirectError) console.error(`Sign-in link failed: ${redirectError.code}`)
  window.history.replaceState(window.history.state, '', redirectError ? pathname : pathname + hash)
}

createRoot(root).render(
  <StrictMode>
    <App authRedirectError={redirectError?.message ?? null} signInLink={signInLink} />
  </StrictMode>,
)
