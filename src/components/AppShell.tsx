import { useState, type ReactNode } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import Link from './Link.tsx'
import Wordmark from './Wordmark.tsx'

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

  const column = wide ? 'wide' : 'narrow'
  return (
    <>
      <header className="appbar">
        <div className={`topbar ${column}`}>
          <Link to="/" className="brand">
            <Wordmark onDark />
          </Link>
          {/* The label stays "Sign out" while busy (disabled + aria-busy) so the button keeps its width
              and the larger wordmark still fits a 320px phone on one line. */}
          <button type="button" className="secondary" onClick={onSignOut} disabled={signingOut} aria-busy={signingOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className={`page ${column}`}>
        {signOutError && (
          <p role="alert" className="message error">
            {signOutError}
          </p>
        )}
        {children}
      </main>
    </>
  )
}
