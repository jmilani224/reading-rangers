import { useEffect, useState } from 'react'
import { supabaseConfig } from './lib/supabase.ts'
import { useSession } from './lib/session.ts'
import Home from './pages/Home.tsx'
import SignIn from './pages/SignIn.tsx'

// The config gate stays at the root: when settings are bad, nothing else mounts, so pages can call
// getSupabase() without checks. Below it, the session decides between sign-in and the app.
type Props = {
  /** Error from a failed sign-in link, already in plain words. */
  authRedirectError: string | null
  /** A sign-in link being checked (main.tsx); resolves to an error message or null. */
  linkSignIn: Promise<string | null> | null
}

export default function App({ authRedirectError, linkSignIn }: Props) {
  if (!supabaseConfig.ok) {
    return (
      <main className="page narrow">
        <h1>Reading Rangers</h1>
        <p role="alert" className="message error">
          Setup problem: {supabaseConfig.error}
        </p>
      </main>
    )
  }
  return <SessionGate authRedirectError={authRedirectError} linkSignIn={linkSignIn} />
}

function SessionGate({ authRedirectError, linkSignIn }: Props) {
  const session = useSession()
  const [link, setLink] = useState({ pending: linkSignIn !== null, error: null as string | null })
  // A sign-in link's error belongs to this visit's first sign-in attempt. Once anyone is signed
  // in it is stale, so a later sign-out shows a clean sign-in page.
  const [hadSession, setHadSession] = useState(false)
  if (session.status === 'signed-in' && !hadSession) setHadSession(true)

  useEffect(() => {
    if (!linkSignIn) return
    let cancelled = false
    void linkSignIn.then((error) => {
      if (!cancelled) setLink({ pending: false, error })
    })
    return () => {
      cancelled = true
    }
  }, [linkSignIn])

  if (session.status === 'loading' || (link.pending && session.status === 'signed-out')) {
    return (
      <main className="page narrow">
        <p role="status">{link.pending ? 'Signing you in…' : 'Loading…'}</p>
      </main>
    )
  }
  if (session.status === 'signed-out') {
    return <SignIn initialError={hadSession ? null : (authRedirectError ?? link.error)} />
  }
  const { user } = session.session
  return <Home key={user.id} userId={user.id} email={user.email ?? ''} />
}
