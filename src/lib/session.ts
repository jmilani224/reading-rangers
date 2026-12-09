import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { getSupabase } from './supabase.ts'

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; session: Session }

// Follows the Supabase Auth session: the first event is INITIAL_SESSION (from storage, or from a
// sign-in link's URL), then SIGNED_IN, TOKEN_REFRESHED, SIGNED_OUT and so on, including changes made
// in another tab. Only the user id and email are read from the session; what the user may see
// is decided by RLS on every query, never by this state.
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: 'loading' })

  useEffect(() => {
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
      setState(session ? { status: 'signed-in', session } : { status: 'signed-out' })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return state
}
