import { useEffect, useRef, useState, type FormEvent } from 'react'
import AppShell from '../components/AppShell.tsx'
import FamilyReading from '../components/FamilyReading.tsx'
import Link from '../components/Link.tsx'
import { getSupabase } from '../lib/supabase.ts'
import TeacherClasses from './TeacherClasses.tsx'
import YourChildren from './YourChildren.tsx'
import { describeAccess, type AccessInput, type StaffRole } from '../domain/access.ts'

type Loaded = { displayName: string; accessInput: AccessInput; invitesAccepted: number; isTeacher: boolean }

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: Loaded }

// The signed-in home page (#5): who you are and what this account can do. Every query filters by
// the user's own id and RLS limits it to their own rows anyway (profiles, district_admins,
// school_staff and parent_links policies in the #4 migration). Parents link and see their children
// in YourChildren (#6), and their reading in FamilyReading (#7); teachers see their classes in
// TeacherClasses (#13).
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
  // Invites accepted by any load, including one whose result arrived after a re-run (React's
  // development double run, or a reload while loading): the claim only happens once, so its
  // count is kept here rather than lost with the cancelled result.
  const invitesAccepted = useRef(0)
  // Linked children as YourChildren last loaded them, so "Your account" stays in step after a
  // link or unlink without reloading the whole page.
  const [childCount, setChildCount] = useState<number | null>(null)
  // Whether the family reading section (#7) shows, with its own greeting in the hilltop.
  const [familyShown, setFamilyShown] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadHome(userId)
      .then((data) => {
        invitesAccepted.current += data.invitesAccepted
        if (!cancelled) setState({ status: 'ready', data: { ...data, invitesAccepted: invitesAccepted.current } })
        // A superseded load that accepted invites may finish after the newer one already showed
        // its result (which found nothing left to accept); fold its count into what is shown, and
        // reload so the new role is listed too.
        else if (data.invitesAccepted > 0) {
          setState((before) =>
            before.status === 'ready' ? { status: 'ready', data: { ...before.data, invitesAccepted: invitesAccepted.current } } : before,
          )
          setReloads((n) => n + 1)
        }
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

  const access =
    state.status !== 'ready'
      ? []
      : describeAccess(
          childCount === null
            ? state.data.accessInput
            : {
                ...state.data.accessInput,
                linkedChildren: { ...state.data.accessInput.linkedChildren, active: childCount },
              },
        )

  return (
    <AppShell>
      {notice && (
        <p role="status" className="message notice">
          {notice}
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
          <FamilyReading
            greeting={state.data.displayName ? `Hi, ${state.data.displayName}` : 'Welcome'}
            refreshKey={childCount}
            onShown={setFamilyShown}
          />
          {!familyShown && <h1>{state.data.displayName ? `Hi, ${state.data.displayName}` : 'Welcome'}</h1>}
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
            {access.length > 0 ? (
              <ul>
                {access.map((line) => (
                  <li key={line.key}>{line.link ? <Link to={line.link}>{line.text}</Link> : line.text}</li>
                ))}
              </ul>
            ) : (
              <p>
                Nothing is linked to your account yet. Families: link your child below with the class
                code from their teacher. Teachers: ask your school admin to invite this email address,
                then sign in again.
              </p>
            )}
          </section>

          <YourChildren userId={userId} hasName={state.data.displayName !== ''} onCount={setChildCount} />

          {state.data.isTeacher && <TeacherClasses userId={userId} />}
        </>
      )}
    </AppShell>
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
    supabase.from('school_staff').select('role, schools(id, name, slug)').eq('user_id', userId),
    supabase.from('parent_links').select('status').eq('user_id', userId),
  ])
  for (const result of [profile, districtAdmin, staff, links]) {
    if (result.error) throw new Error(result.error.message)
  }
  // The sign-up trigger creates the profile, so a missing one means the account is broken.
  if (!profile.data) throw new Error('your profile is missing. Ask the district admin for help.')

  const staffRows = (staff.data ?? []).map((row): { schoolId: string; schoolName: string; schoolSlug: string; role: StaffRole } => {
    if (!row.schools) throw new Error('a school on your account could not be read')
    if (row.role !== 'admin' && row.role !== 'teacher') throw new Error(`unknown staff role "${row.role}"`)
    return { schoolId: row.schools.id, schoolName: row.schools.name, schoolSlug: row.schools.slug, role: row.role }
  })
  const linkRows = links.data ?? []
  return {
    invitesAccepted: claimed.data,
    isTeacher: staffRows.some((row) => row.role === 'teacher'),
    displayName: profile.data.display_name,
    accessInput: {
      isDistrictAdmin: districtAdmin.data !== null,
      staff: staffRows,
      linkedChildren: {
        active: linkRows.filter((link) => link.status === 'active').length,
        pending: linkRows.filter((link) => link.status === 'pending').length,
      },
    },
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
