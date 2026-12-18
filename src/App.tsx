import { useState } from 'react'
import type { SignInLinkType } from './domain/signIn.ts'
import { verifySignInLink } from './lib/signInLink.ts'
import { supabaseConfig } from './lib/supabase.ts'
import { useSession } from './lib/session.ts'
import { parseRoute } from './domain/routes.ts'
import { usePathname } from './lib/router.ts'
import ChildPage from './pages/ChildPage.tsx'
import ClassPage from './pages/ClassPage.tsx'
import District from './pages/District.tsx'
import FinishSignIn from './pages/FinishSignIn.tsx'
import Home from './pages/Home.tsx'
import LogReading from './pages/LogReading.tsx'
import NotFound from './pages/NotFound.tsx'
import SchoolSetup from './pages/SchoolSetup.tsx'
import SignIn from './pages/SignIn.tsx'

type SignInLink = { tokenHash: string; type: SignInLinkType }

// The config gate stays at the root: when settings are bad, nothing else mounts, so pages can call
// getSupabase() without checks. Below it, the session decides between sign-in and the app.
type Props = {
  /** Error from a failed sign-in link, already in plain words. */
  authRedirectError: string | null
  /** A `?token_hash=` sign-in link this page was opened with (main.tsx), not yet used. */
  signInLink: SignInLink | null
}

export default function App({ authRedirectError, signInLink }: Props) {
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
  return <SessionGate authRedirectError={authRedirectError} signInLink={signInLink} />
}

type LinkState =
  | { status: 'waiting' } // shown the "Finish signing in" button
  | { status: 'checking' }
  | { status: 'done'; error: string | null } // used, dismissed, or failed with this error

function SessionGate({ authRedirectError, signInLink }: Props) {
  const session = useSession()
  const [link, setLink] = useState<LinkState>(
    signInLink ? { status: 'waiting' } : { status: 'done', error: null },
  )
  // A sign-in link's error belongs to this visit's first sign-in attempt. Once anyone is signed
  // in it is stale, so a later sign-out shows a clean sign-in page.
  const [hadSession, setHadSession] = useState(false)
  if (session.status === 'signed-in' && !hadSession) setHadSession(true)
  // A link opened while someone is already signed in (say, a second parent on a shared phone) is
  // never used: it is dropped, with a notice, so a later sign-out does not offer it again.
  const [linkIgnored, setLinkIgnored] = useState(false)
  if (session.status === 'signed-in' && link.status === 'waiting') {
    setLink({ status: 'done', error: null })
    setLinkIgnored(true)
  }
  // The notice is about the account that was signed in; once nobody is, it no longer applies.
  if (session.status === 'signed-out' && linkIgnored) setLinkIgnored(false)

  // Runs only from a tap. The `checking` state disables the button, so the token is sent once.
  function finishSignIn() {
    if (!signInLink || link.status !== 'waiting') return
    setLink({ status: 'checking' })
    void verifySignInLink(signInLink).then((error) => setLink({ status: 'done', error }))
  }

  if (session.status === 'loading') {
    return (
      <main className="page narrow">
        <p role="status">Loading…</p>
      </main>
    )
  }
  if (session.status === 'signed-out') {
    if (link.status !== 'done') {
      return (
        <FinishSignIn
          checking={link.status === 'checking'}
          onFinish={finishSignIn}
          onUseCode={() => setLink({ status: 'done', error: null })}
        />
      )
    }
    return <SignIn initialError={hadSession ? null : (authRedirectError ?? link.error)} />
  }
  const { user } = session.session
  return (
    <SignedIn
      key={user.id}
      userId={user.id}
      email={user.email ?? ''}
      notice={
        linkIgnored
          ? 'You were already signed in, so the sign-in link was not used. To sign in as someone else, sign out, then open the link again.'
          : null
      }
    />
  )
}

// The page for the address bar's path. Each page loads its own data, and RLS decides what it may
// read, so a page opened without the role shows its own "not available" state.
function SignedIn({ userId, email, notice }: { userId: string; email: string; notice: string | null }) {
  const route = parseRoute(usePathname())
  switch (route.page) {
    case 'home':
      return <Home userId={userId} email={email} notice={notice} />
    case 'district':
      return <District userId={userId} />
    case 'school':
      return <SchoolSetup key={route.slug} slug={route.slug} userId={userId} />
    case 'class':
      return <ClassPage key={route.classId} slug={route.slug} classId={route.classId} userId={userId} />
    case 'log':
      return <LogReading />
    case 'child':
      return <ChildPage key={route.studentId} studentId={route.studentId} userId={userId} />
    case 'not-found':
      return <NotFound />
  }
}
