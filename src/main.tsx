import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { readAuthRedirectError, readSignInLink } from './domain/signIn.ts'
import { verifySignInLink } from './lib/signInLink.ts'
import { supabaseConfig } from './lib/supabase.ts'

const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing the #root element')

// Sign-in links come back to the app in one of three shapes. All are read before the Supabase
// client starts (it is created lazily, on first use):
// - `?token_hash=...`: the app exchanges it itself (signInLink.ts). Removed from the URL first.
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
const linkSignIn = signInLink && supabaseConfig.ok ? verifySignInLink(signInLink) : null

createRoot(root).render(
  <StrictMode>
    <App authRedirectError={redirectError?.message ?? null} linkSignIn={linkSignIn} />
  </StrictMode>,
)
