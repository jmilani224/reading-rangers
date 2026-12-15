import { useEffect, useState, type FormEvent } from 'react'
import AppShell from '../components/AppShell.tsx'
import CopyButton from '../components/CopyButton.tsx'
import Link from '../components/Link.tsx'
import { inviteInstructions, SCHOOL_TIME_ZONES, defaultTimeZone, schoolDate, timeZoneLabel } from '../domain/schools.ts'
import { isSlug, routePath, slugify } from '../domain/routes.ts'
import { getSupabase } from '../lib/supabase.ts'

// The district page (#13, spec "Screens" 1): schools, their admins, and admin invites. Only the
// district admin can use it. RLS is the boundary: schools_insert, school_staff_delete and
// invite_staff/cancel_invite all check private.is_district_admin() in the database, so this page
// only shows what the database returned and its errors.

// Postgres error code for a duplicate value in a unique column (schools.slug here).
const UNIQUE_VIOLATION = '23505'

type School = { id: string; name: string; slug: string; timezone: string }
type Admin = { staffId: string; userId: string; name: string; email: string | null }
type Invite = { id: string; email: string; displayName: string | null; expiresAt: string }
type SchoolView = School & { admins: Admin[]; invites: Invite[] }

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'not-allowed' }
  | { status: 'ready'; schools: SchoolView[] }

export default function District({ userId }: { userId: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const reload = () => setReloads((n) => n + 1)

  useEffect(() => {
    let cancelled = false
    loadDistrict(userId)
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch((caught: unknown) => {
        console.error('Loading the district page failed', caught)
        if (!cancelled) setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
      })
    return () => {
      cancelled = true
    }
  }, [userId, reloads])

  return (
    <AppShell wide>
      <h1>District</h1>
      {state.status === 'loading' && <p role="status">Loading schools…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>The district page could not be loaded: {state.message}</p>
          <button type="button" className="secondary" onClick={() => {
              setState({ status: 'loading' })
              reload()
            }}>
            Try again
          </button>
        </div>
      )}
      {state.status === 'not-allowed' && (
        <p>
          Only the district admin can use this page. <Link to="/">Go to your home page</Link>
        </p>
      )}
      {state.status === 'ready' && (
        <>
          <p className="hint">
            Add each school, then invite its school admin (usually the PTA read-a-thon lead). No email is sent: tell
            them to sign in at reading-rangers.app with the address you invited.
          </p>
          {state.schools.length === 0 ? (
            <p>No schools yet. Add the first one below.</p>
          ) : (
            state.schools.map((school) => <SchoolCard key={school.id} school={school} onChanged={reload} />)
          )}
          <AddSchoolForm onAdded={reload} />
        </>
      )}
    </AppShell>
  )
}

async function loadDistrict(userId: string): Promise<LoadState> {
  const supabase = getSupabase()
  const isAdmin = await supabase.from('district_admins').select('user_id').eq('user_id', userId).maybeSingle()
  if (isAdmin.error) throw new Error(isAdmin.error.message)
  if (!isAdmin.data) return { status: 'not-allowed' }

  const [schools, staff, invites] = await Promise.all([
    supabase.from('schools').select('id, name, slug, timezone').order('name'),
    supabase.from('school_staff').select('id, school_id, user_id').eq('role', 'admin'),
    supabase
      .from('staff_invites')
      .select('id, school_id, email, display_name, expires_at, accepted_at, accepted_by')
      .eq('role', 'admin'),
  ])
  for (const result of [schools, staff, invites]) {
    if (result.error) throw new Error(result.error.message)
  }

  const adminIds = [...new Set((staff.data ?? []).map((row) => row.user_id))]
  const profiles = adminIds.length
    ? await supabase.from('profiles').select('id, display_name').in('id', adminIds)
    : { data: [], error: null }
  if (profiles.error) throw new Error(profiles.error.message)
  const nameOf = new Map((profiles.data ?? []).map((row) => [row.id, row.display_name]))
  // Staff emails live in Supabase Auth, which the browser cannot read. An accepted invite keeps the
  // address it was sent to, so admins who joined by invite show it.
  const emailOf = new Map<string, string>()
  for (const invite of invites.data ?? []) {
    if (invite.accepted_by) emailOf.set(`${invite.school_id}:${invite.accepted_by}`, invite.email)
  }

  const now = Date.now()
  return {
    status: 'ready',
    schools: (schools.data ?? []).map((school) => ({
      ...school,
      admins: (staff.data ?? [])
        .filter((row) => row.school_id === school.id)
        .map((row) => ({
          staffId: row.id,
          userId: row.user_id,
          name: nameOf.get(row.user_id) ?? '',
          email: emailOf.get(`${school.id}:${row.user_id}`) ?? null,
        })),
      invites: (invites.data ?? [])
        .filter((row) => row.school_id === school.id && !row.accepted_at && Date.parse(row.expires_at) > now)
        .map((row) => ({ id: row.id, email: row.email, displayName: row.display_name, expiresAt: row.expires_at })),
    })),
  }
}

function SchoolCard({ school, onChanged }: { school: SchoolView; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)

  // `action` resolves to an error message, or null when it worked.
  async function run(key: string, action: () => Promise<string | null>) {
    setBusy(key)
    setError(null)
    try {
      const actionError = await action()
      if (actionError) {
        setError(actionError)
        return
      }
      setConfirmRemove(null)
      onChanged()
    } catch (caught) {
      console.error('A district action failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="card" aria-labelledby={`school-${school.id}`}>
      <h2 id={`school-${school.id}`}>{school.name}</h2>
      <p className="hint">
        <Link to={routePath({ page: 'school', slug: school.slug })}>Open school setup</Link> ·{' '}
        {timeZoneLabel(school.timezone)}
      </p>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}

      <h3>School admins</h3>
      {school.admins.length === 0 ? (
        <p>No school admin yet.</p>
      ) : (
        <ul className="plain">
          {school.admins.map((admin) => (
            <li key={admin.staffId} className="item">
              <span>
                {admin.name || 'No name yet'}
                {admin.email && <span className="hint"> · {admin.email}</span>}
              </span>
              {confirmRemove === admin.staffId ? (
                <span className="row">
                  <button type="button" className="danger" disabled={busy !== null} onClick={() =>
                      run(admin.staffId, () => removeAdmin(admin.staffId))
                    }>
                    {busy === admin.staffId ? 'Removing…' : 'Yes, remove'}
                  </button>
                  <button type="button" className="secondary" onClick={() => setConfirmRemove(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="secondary" onClick={() => setConfirmRemove(admin.staffId)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {school.invites.length > 0 && (
        <>
          <h3>Waiting to sign in</h3>
          <ul className="plain">
            {school.invites.map((invite) => (
              <li key={invite.id} className="item">
                <span>
                  {invite.displayName ? `${invite.displayName} · ` : ''}
                  {invite.email}
                  <span className="hint"> · invite ends {schoolDate(invite.expiresAt, school.timezone)}</span>
                </span>
                <span className="row">
                  <CopyButton
                    text={inviteInstructions({ schoolName: school.name, email: invite.email, role: 'admin', expiresAt: invite.expiresAt, timeZone: school.timezone })}
                    label="Copy sign-in instructions"
                  />
                  <button type="button" className="secondary" disabled={busy !== null} onClick={() =>
                      run(invite.id, async () => (await getSupabase().rpc('cancel_invite', { p_invite: invite.id })).error?.message ?? null)
                    }>
                    {busy === invite.id ? 'Cancelling…' : 'Cancel invite'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <InviteAdminForm schoolId={school.id} onInvited={onChanged} />
    </section>
  )
}

// RLS hides a row it will not let you delete, so "nothing deleted" is a failure, not a success.
async function removeAdmin(staffId: string): Promise<string | null> {
  const { data, error } = await getSupabase().from('school_staff').delete().eq('id', staffId).select('id')
  if (error) return error.message
  return data.length === 0 ? 'That admin could not be removed. Reload the page and try again.' : null
}

function InviteAdminForm({ schoolId, onInvited }: { schoolId: string; onInvited: () => void }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      // The database tidies and checks the address, refuses inviting yourself, and renews an
      // existing invite instead of making a second one.
      const { error: inviteError } = await getSupabase().rpc('invite_staff', {
        p_school: schoolId,
        p_email: email,
        p_role: 'admin',
        p_display_name: name || undefined,
      })
      if (inviteError) {
        setError(inviteError.message)
        return
      }
      setEmail('')
      setName('')
      onInvited()
    } catch (caught) {
      console.error('Inviting a school admin failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <h3>Invite a school admin</h3>
      <label htmlFor={`invite-email-${schoolId}`}>Email</label>
      <input
        id={`invite-email-${schoolId}`}
        type="email"
        autoComplete="off"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label htmlFor={`invite-name-${schoolId}`}>Name (optional)</label>
      <input
        id={`invite-name-${schoolId}`}
        type="text"
        autoComplete="off"
        maxLength={200}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" className="primary" disabled={saving}>
        {saving ? 'Inviting…' : 'Invite'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}

function AddSchoolForm({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [timezone, setTimezone] = useState(defaultTimeZone)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const shownSlug = slugEdited ? slug : slugify(name)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isSlug(shownSlug)) {
      setError('The web address can use only lowercase letters, numbers and single dashes.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const { error: insertError } = await getSupabase()
        .from('schools')
        .insert({ name: name.trim(), slug: shownSlug, timezone })
      if (insertError) {
        setError(
          insertError.code === UNIQUE_VIOLATION
            ? 'Another school already uses that web address. Change it and try again.'
            : insertError.message,
        )
        return
      }
      setName('')
      setSlug('')
      setSlugEdited(false)
      onAdded()
    } catch (caught) {
      console.error('Adding a school failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack card" onSubmit={onSubmit} noValidate>
      <h2>Add a school</h2>
      <label htmlFor="school-name">School name</label>
      <input id="school-name" type="text" maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
      <label htmlFor="school-slug">Web address</label>
      <p className="hint" id="school-slug-hint">
        reading-rangers.app/school/{shownSlug || '…'}
      </p>
      <input
        id="school-slug"
        type="text"
        maxLength={60}
        aria-describedby="school-slug-hint"
        value={shownSlug}
        onChange={(event) => {
          setSlug(event.target.value.toLowerCase())
          setSlugEdited(true)
        }}
      />
      <label htmlFor="school-timezone">Time zone</label>
      <select id="school-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
        {SCHOOL_TIME_ZONES.map((zone) => (
          <option key={zone.id} value={zone.id}>
            {zone.label}
          </option>
        ))}
      </select>
      <button type="submit" className="primary" disabled={saving || name.trim() === ''}>
        {saving ? 'Adding…' : 'Add school'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}
