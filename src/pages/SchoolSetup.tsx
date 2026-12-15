import { useEffect, useState } from 'react'
import AppShell from '../components/AppShell.tsx'
import Link from '../components/Link.tsx'
import { getSupabase } from '../lib/supabase.ts'

// School setup (#13, spec "Screens" 2). This first version finds the school by its web address;
// the event, roster, classes, staff and sign-off sections come in the next change. RLS returns the
// school only to its members and the district admin (schools_select), so someone else sees "not
// available", the same as for a school that does not exist.

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'missing' }
  | { status: 'ready'; school: { id: string; name: string } }

export default function SchoolSetup({ slug }: { slug: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let cancelled = false
    void getSupabase()
      .from('schools')
      .select('id, name')
      .eq('slug', slug)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Loading the school failed', error)
          setState({ status: 'error', message: error.message })
        } else {
          setState(data ? { status: 'ready', school: data } : { status: 'missing' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [slug, reloads])

  return (
    <AppShell wide>
      {state.status === 'loading' && <p role="status">Loading the school…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>The school could not be loaded: {state.message}</p>
          <button type="button" className="secondary" onClick={() => {
              setState({ status: 'loading' })
              setReloads((n) => n + 1)
            }}>
            Try again
          </button>
        </div>
      )}
      {state.status === 'missing' && (
        <>
          <h1>School not available</h1>
          <p>
            This school does not exist, or your account is not on its staff. If you were just invited, open your{' '}
            <Link to="/">home page</Link> first so the invite is accepted.
          </p>
        </>
      )}
      {state.status === 'ready' && (
        <>
          <h1>{state.school.name}</h1>
          <p>School setup (event, roster, classes, staff and sign-off) is being built next.</p>
        </>
      )}
    </AppShell>
  )
}
