import { useEffect, useRef, useState, type FormEvent } from 'react'
import { getSupabase } from '../lib/supabase.ts'
import { describeAccess, type AccessLine, type StaffRole } from '../domain/access.ts'

type Loaded = { displayName: string; access: AccessLine[]; invitesAccepted: number }

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: Loaded }

// The signed-in home page (#5): who you are and what this account can do. Every query filters by
// the user's own id and RLS limits it to their own rows anyway (profiles, district_admins,
// school_staff and parent_links policies in the #4 migration). Later items replace the "what's
// next" section with real screens: class codes (#6), reading logs (#7), roster setup (#13).
export default function Home({
  userId,
  email,
  notice = null,
}: {
  userId: string
  email: string
  /** A one-off message from the app shell, such as an unused sign-in link. */
  notice?: string | null
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  // Invites accepted by any load, including one whose result arrived after a re-run (React's
  // development double run, or a reload while loading): the claim only happens once, so its
  // count is kept here rather than lost with the cancelled result.
  const invitesAccepted = useRef(0)

  useEffect(() => {
    let cancelled = false
    loadHome(userId)
      .then((data) => {
        invitesAccepted.current += data.invitesAccepted
        if (!cancelled) setState({ status: 'ready', data: { ...data, invitesAccepted: invitesAccepted.current } })
      })
      .catch((caught: unknown) => {
        console.error('Loading the home page failed', caught)
        if (!cancelled) {
          setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
        }
      })
    return () => {
      cancelled = true
    }
  }, [userId, reloads])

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
    <main className="page narrow">
      <header className="topbar">
        <span className="brand">Reading Rangers</span>
        <button type="button" className="secondary" onClick={onSignOut} disabled={signingOut}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </header>
      {notice && (
        <p role="status" className="message notice">
          {notice}
        </p>
      )}
      {signOutError && (
        <p role="alert" className="message error">
          {signOutError}
        </p>
      )}

      {state.status === 'loading' && <p role="status">Loading your account…</p>}

      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>Your account could not be loaded: {state.message}</p>
          <button type="button" className="secondary" onClick={() => {
              setState({ status: 'loading' })
              setReloads((n) => n + 1)
            }}>
            Try again
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <h1>{state.data.displayName ? `Hi, ${state.data.displayName}` : 'Welcome'}</h1>
          <p className="hint">Signed in as {email}</p>
          {state.data.invitesAccepted > 0 && (
            <p role="status" className="message notice">
              {state.data.invitesAccepted === 1
                ? 'Your school invite was accepted. Your new role is listed below.'
                : `${state.data.invitesAccepted} school invites were accepted. Your new roles are listed below.`}
            </p>
          )}

          <NameForm
            userId={userId}
            initialName={state.data.displayName}
            onSaved={(displayName) =>
              setState({ status: 'ready', data: { ...state.data, displayName } })
            }
          />

          <section className="stack">
            <h2>Your account</h2>
            {state.data.access.length > 0 ? (
              <ul>
                {state.data.access.map((line) => (
                  <li key={line.key}>{line.text}</li>
                ))}
              </ul>
            ) : (
              <p>
                Nothing is linked to your account yet. Soon you will enter your child’s class code here
                to connect to them. Teachers: ask your school admin to invite this email address, then
                sign in again.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  )
}

async function loadHome(userId: string): Promise<Loaded> {
  const supabase = getSupabase()
  // First turn any staff invites for this email into roles (#13), so the lines below include them.
  // The database decides everything: it only accepts invites for a confirmed email in a session
  // signed in by emailed code or link, and returns how many it used (0 for most people).
  const claimed = await supabase.rpc('claim_my_invites')
  if (claimed.error) throw new Error(claimed.error.message)

  const [profile, districtAdmin, staff, links] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle(),
    supabase.from('district_admins').select('user_id').eq('user_id', userId).maybeSingle(),
    supabase.from('school_staff').select('role, schools(id, name)').eq('user_id', userId),
    supabase.from('parent_links').select('status').eq('user_id', userId),
  ])
  for (const result of [profile, districtAdmin, staff, links]) {
    if (result.error) throw new Error(result.error.message)
  }
  // The sign-up trigger creates the profile, so a missing one means the account is broken.
  if (!profile.data) throw new Error('your profile is missing. Ask the district admin for help.')

  const staffRows = (staff.data ?? []).map((row): { schoolId: string; schoolName: string; role: StaffRole } => {
    if (!row.schools) throw new Error('a school on your account could not be read')
    if (row.role !== 'admin' && row.role !== 'teacher') throw new Error(`unknown staff role "${row.role}"`)
    return { schoolId: row.schools.id, schoolName: row.schools.name, role: row.role }
  })
  const linkRows = links.data ?? []
  return {
    invitesAccepted: claimed.data,
    displayName: profile.data.display_name,
    access: describeAccess({
      isDistrictAdmin: districtAdmin.data !== null,
      staff: staffRows,
      linkedChildren: {
        active: linkRows.filter((link) => link.status === 'active').length,
        pending: linkRows.filter((link) => link.status === 'pending').length,
      },
    }),
  }
}

// Teachers and admins see parents' names (profiles policy in #4), so the name is the parent's own
// choice, edited only here. RLS allows updating only your own row and only this column.
function NameForm({
  userId,
  initialName,
  onSaved,
}: {
  userId: string
  initialName: string
  onSaved: (displayName: string) => void
}) {
  const [name, setName] = useState(initialName)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Trimming is input cleanup; the database refuses a name with surrounding or only whitespace.
    const displayName = name.trim()
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const { data, error: updateError } = await getSupabase()
        .from('profiles')
        .update({ display_name: displayName })
        .eq('id', userId)
        .select('display_name')
        .single()
      if (updateError) {
        setError(`Could not save your name: ${updateError.message}`)
        return
      }
      setName(data.display_name)
      setSaved(true)
      onSaved(data.display_name)
    } catch (caught) {
      console.error('Saving the display name failed', caught)
      setError('Could not reach the server to save your name. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <label htmlFor="display-name">Your name</label>
      <p className="hint" id="display-name-hint">
        Your child’s teacher sees this, so use the name the school knows you by.
      </p>
      <input
        id="display-name"
        type="text"
        autoComplete="name"
        maxLength={200}
        aria-describedby="display-name-hint"
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setSaved(false)
        }}
      />
      <button type="submit" className="secondary" disabled={saving}>
        {saving ? 'Saving…' : 'Save name'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="message notice">
          Saved.
        </p>
      )}
    </form>
  )
}
