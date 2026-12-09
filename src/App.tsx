import { supabaseConfig } from './lib/supabase.ts'
import { useSession } from './lib/session.ts'
import Home from './pages/Home.tsx'
import SignIn from './pages/SignIn.tsx'

// The config gate stays at the root: when settings are bad, nothing else mounts, so pages can call
// getSupabase() without checks. Below it, the session decides between sign-in and the app.
export default function App({ authRedirectError }: { authRedirectError: string | null }) {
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
  return <SessionGate authRedirectError={authRedirectError} />
}

function SessionGate({ authRedirectError }: { authRedirectError: string | null }) {
  const session = useSession()

  if (session.status === 'loading') {
    return (
      <main className="page narrow">
        <p role="status">Loading…</p>
      </main>
    )
  }
  if (session.status === 'signed-out') {
    return <SignIn initialError={authRedirectError} />
  }
  const { user } = session.session
  return <Home key={user.id} userId={user.id} email={user.email ?? ''} />
}
