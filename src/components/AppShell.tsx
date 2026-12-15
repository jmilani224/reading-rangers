import { useState, type ReactNode } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import Link from './Link.tsx'

// The frame around every signed-in page: the brand (a link home) and Sign out.
export default function AppShell({ wide = false, children }: { wide?: boolean; children: ReactNode }) {
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)

  async function onSignOut() {
    setSigningOut(true)
    setSignOutError(null)
    try {
      // Local scope: this device signs out even when offline, which matters on a shared family or
      // classroom computer; other devices stay signed in. On success the session listener in App
      // switches to the sign-in page.
      const { error } = await getSupabase().auth.signOut({ scope: 'local' })
      if (error) setSignOutError(`Could not sign out: ${error.message}`)
    } catch (caught) {
      console.error('signOut failed', caught)
      setSignOutError('Could not reach the sign-in service to sign out. Try again.')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <main className={wide ? 'page wide' : 'page narrow'}>
      <header className="topbar">
        <Link to="/" className="brand">
          Reading Rangers
        </Link>
        <button type="button" className="secondary" onClick={onSignOut} disabled={signingOut}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </header>
      {signOutError && (
        <p role="alert" className="message error">
          {signOutError}
        </p>
      )}
      {children}
    </main>
  )
}
