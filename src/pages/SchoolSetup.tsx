import { useEffect, useState } from 'react'
import AppShell from '../components/AppShell.tsx'
import Link from '../components/Link.tsx'
import type { ClassSummary } from '../domain/setup.ts'
import ClassesSection from './school/ClassesSection.tsx'
import StaffSection from './school/StaffSection.tsx'
import { loadStaff, type StaffData } from './school/staffData.ts'
import { getSupabase } from '../lib/supabase.ts'
import EventForm, { type EventRow } from './school/EventForm.tsx'
import RosterImport from './school/RosterImport.tsx'
import SignOff from './school/SignOff.tsx'

// School setup (#13, spec "Screens" 2), in the order the work happens: event, roster, classes,
// staff, sign-off. RLS is the boundary: schools_select returns the school only to its members, and
// every write here is an RLS policy or a database function that checks private.is_school_admin. The admin check below only picks which message to show.

/** A class of the current event, with what the school page shows about it. */
export type ClassInfo = ClassSummary & { id: string; grade: number; code: string | null; teacherIds: string[] }

export type School = { id: string; name: string; slug: string; timezone: string }

export type SetupData = {
  school: School
  /** The school's latest event (by start date), if it has one. */
  event: EventRow | null
  classes: ClassInfo[]
  staff: StaffData
  /** Who approved the roster, in words ("you", a name, or "another admin"). */
  approvedBy: string | null
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'missing' }
  | { status: 'not-admin'; schoolName: string }
  | { status: 'ready'; data: SetupData }

export default function SchoolSetup({ slug, userId }: { slug: string; userId: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const reload = () => setReloads((n) => n + 1)

  useEffect(() => {
    let cancelled = false
    loadSetup(slug, userId)
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch((caught: unknown) => {
        console.error('Loading school setup failed', caught)
        if (!cancelled) setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
      })
    return () => {
      cancelled = true
    }
  }, [slug, userId, reloads])

  return (
    <AppShell wide>
      {state.status === 'loading' && <p role="status">Loading the school…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>The school could not be loaded: {state.message}</p>
          <button type="button" className="secondary" onClick={() => {
              setState({ status: 'loading' })
              reload()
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
      {state.status === 'not-admin' && (
        <>
          <h1>{state.schoolName}</h1>
          <p>
            School setup is for school admins. <Link to="/">Go to your home page</Link>
          </p>
        </>
      )}
      {state.status === 'ready' && (
        <>
          <h1>{state.data.school.name}</h1>
          <p className="hint">Set up the read-a-thon in this order: the event, the roster, classes, staff, then sign the roster off.</p>
          <EventForm key={state.data.event?.id ?? 'new'} school={state.data.school} event={state.data.event} onSaved={reload} />
          {state.data.event ? (
            <>
              <RosterImport event={state.data.event} onImported={reload} />
              <ClassesSection
                school={state.data.school}
                event={state.data.event}
                classes={state.data.classes}
                staff={state.data.staff}
                onChanged={reload}
              />
              <StaffSection
                school={state.data.school}
                event={state.data.event}
                classes={state.data.classes}
                staff={state.data.staff}
                onChanged={reload}
              />
              <SignOff
                event={state.data.event}
                timeZone={state.data.school.timezone}
                approvedBy={state.data.approvedBy}
                classes={state.data.classes}
                onChanged={reload}
              />
            </>
          ) : (
            <p className="hint">Create the event first. The other steps appear once it exists.</p>
          )}
        </>
      )}
    </AppShell>
  )
}

async function loadSetup(slug: string, userId: string): Promise<LoadState> {
  const supabase = getSupabase()
  const school = await supabase.from('schools').select('id, name, slug, timezone').eq('slug', slug).maybeSingle()
  if (school.error) throw new Error(school.error.message)
  if (!school.data) return { status: 'missing' }
  const schoolId = school.data.id

  const [districtAdmin, staff] = await Promise.all([
    supabase.from('district_admins').select('user_id').eq('user_id', userId).maybeSingle(),
    supabase.from('school_staff').select('id').eq('school_id', schoolId).eq('user_id', userId).eq('role', 'admin'),
  ])
  if (districtAdmin.error) throw new Error(districtAdmin.error.message)
  if (staff.error) throw new Error(staff.error.message)
  if (!districtAdmin.data && staff.data.length === 0) return { status: 'not-admin', schoolName: school.data.name }

  const events = await supabase
    .from('events')
    .select('id, school_id, name, starts_on, ends_on, default_goal_minutes, daily_cap_minutes, roster_approved_at, roster_approved_by')
    .eq('school_id', schoolId)
    .order('starts_on', { ascending: false })
    .limit(1)
  if (events.error) throw new Error(events.error.message)
  const event = events.data[0] ?? null
  if (!event) return { status: 'ready', data: { school: school.data, event: null, classes: [], staff: { members: [], invites: [] }, approvedBy: null } }

  // Counts come from the database (embedded aggregates), so the page never pages through
  // students; the filters apply to the counted rows only.
  const [classes, staffData] = await Promise.all([
    supabase
      .from('classes')
      .select('id, name, grade, students(count), teacher_rows:class_teachers(user_id), staff_invites(count), class_codes(code)')
      .eq('school_id', schoolId)
      .eq('event_id', event.id)
      .eq('students.active', true)
      .is('staff_invites.accepted_at', null)
      .gt('staff_invites.expires_at', new Date().toISOString())
      .order('name'),
    loadStaff(schoolId),
  ])
  if (classes.error) throw new Error(classes.error.message)
  const count = (rows: { count: number }[]) => rows[0]?.count ?? 0

  // A district admin approver is not on the school's staff, so their profile may be hidden (RLS
  // profiles_select); then the page says "another admin".
  let approvedBy: string | null = null
  if (event.roster_approved_by) {
    if (event.roster_approved_by === userId) approvedBy = 'you'
    else {
      const approver = await supabase.from('profiles').select('display_name').eq('id', event.roster_approved_by).maybeSingle()
      if (approver.error) throw new Error(approver.error.message)
      approvedBy = approver.data?.display_name || 'another admin'
    }
  }

  return {
    status: 'ready',
    data: {
      school: school.data,
      event,
      approvedBy,
      staff: staffData,
      classes: classes.data.map((row) => ({
        id: row.id,
        name: row.name,
        grade: row.grade,
        code: row.class_codes[0]?.code ?? null,
        teacherIds: row.teacher_rows.map((teacher) => teacher.user_id),
        activeStudents: count(row.students),
        teachers: row.teacher_rows.length,
        pendingInvites: count(row.staff_invites),
      })),
    },
  }
}
