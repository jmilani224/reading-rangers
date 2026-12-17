import { useState, type ChangeEvent, type FormEvent } from 'react'
import CopyButton from '../../components/CopyButton.tsx'
import { parseStaff, type ParseResult, type StaffRow } from '../../domain/roster.ts'
import { inviteInstructions, schoolDate } from '../../domain/schools.ts'
import { readStaffImportResult, type StaffImportResult } from '../../domain/setup.ts'
import { getSupabase } from '../../lib/supabase.ts'
import type { ClassInfo, School } from '../SchoolSetup.tsx'
import type { EventRow } from './EventForm.tsx'
import { staffLabel, type StaffData } from './staffData.ts'

// Step 4: staff (spec "Screens" 2.4, A19-A20). Teachers join by invite: an invite becomes a role
// when that person signs in with the invited email. No email is sent in v1, so each invite has
// "Copy sign-in instructions". invite_staff, cancel_invite and import_staff_invites check the
// caller in the database; removing a teacher is the school_staff_delete policy (admins can remove
// teachers, only the district admin removes admins).

const SHOWN_PROBLEMS = 50

export default function StaffSection({
  school,
  event,
  classes,
  staff,
  onChanged,
}: {
  school: School
  event: EventRow
  classes: ClassInfo[]
  staff: StaffData
  onChanged: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const classNameOf = new Map(classes.map((c) => [c.id, c.name]))
  const teachers = staff.members.filter((member) => member.role === 'teacher')
  const admins = staff.members.filter((member) => member.role === 'admin')
  const teacherInvites = staff.invites.filter((invite) => invite.role === 'teacher')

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
      console.error('A staff action failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(null)
    }
  }

  async function removeTeacher(staffId: string): Promise<string | null> {
    // RLS hides a row you may not delete, so "nothing deleted" is a failure.
    const { data, error: deleteError } = await getSupabase()
      .from('school_staff')
      .delete()
      .eq('school_id', school.id)
      .eq('id', staffId)
      .select('id')
    if (deleteError) return deleteError.message
    return data.length === 0 ? 'That teacher could not be removed. Reload the page and try again.' : null
  }

  return (
    <section className="card stack" aria-labelledby="staff-heading">
      <h2 id="staff-heading">4. Staff</h2>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}

      <h3>Teachers</h3>
      {teachers.length === 0 ? (
        <p>No teacher has signed in yet.</p>
      ) : (
        <ul className="plain">
          {teachers.map((member) => {
            const taught = classes.filter((c) => c.teacherIds.includes(member.userId)).map((c) => c.name)
            return (
              <li key={member.staffId} className="item">
                <span className="stack tight">
                  <span>{staffLabel(member)}</span>
                  <span className="hint">{taught.length > 0 ? taught.join(', ') : 'No class yet (assign one on a class page)'}</span>
                </span>
                {confirmRemove === member.staffId ? (
                  <span className="row">
                    <button type="button" className="danger" disabled={busy !== null} onClick={() => void run(member.staffId, () => removeTeacher(member.staffId))}>
                      {busy === member.staffId ? 'Removing…' : 'Yes, remove'}
                    </button>
                    <button type="button" className="secondary" onClick={() => setConfirmRemove(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="secondary" aria-label={`Remove ${staffLabel(member)}`} onClick={() => setConfirmRemove(member.staffId)}>
                    Remove
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {teacherInvites.length > 0 && (
        <>
          <h3>Invited, not signed in yet</h3>
          <ul className="plain">
            {teacherInvites.map((invite) => (
              <li key={invite.id} className="item">
                <span className="stack tight">
                  <span>
                    {invite.displayName ? `${invite.displayName} · ` : ''}
                    {invite.email}
                  </span>
                  <span className="hint">
                    {invite.classId ? (classNameOf.get(invite.classId) ?? 'another event’s class') : 'No class'} · invite ends{' '}
                    {schoolDate(invite.expiresAt, school.timezone)}
                  </span>
                </span>
                <span className="row">
                  <CopyButton
                    text={inviteInstructions({ schoolName: school.name, email: invite.email, role: 'teacher', expiresAt: invite.expiresAt, timeZone: school.timezone })}
                    label="Copy sign-in instructions"
                  />
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy !== null}
                    aria-label={`Cancel the invite for ${invite.email}`}
                    onClick={() =>
                      void run(invite.id, async () => (await getSupabase().rpc('cancel_invite', { p_invite: invite.id })).error?.message ?? null)
                    }
                  >
                    {busy === invite.id ? 'Cancelling…' : 'Cancel invite'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <InviteTeacherForm school={school} classes={classes} onInvited={onChanged} />
      <StaffImport event={event} onImported={onChanged} />

      <h3>School admins</h3>
      {admins.length === 0 && <p>No school admin yet.</p>}
      <ul className="plain">
        {admins.map((member) => (
          <li key={member.staffId} className="item">
            {staffLabel(member)}
          </li>
        ))}
      </ul>
      <p className="hint">The district admin adds and removes school admins.</p>
    </section>
  )
}

function InviteTeacherForm({ school, classes, onInvited }: { school: School; classes: ClassInfo[]; onInvited: () => void }) {
  const [email, setEmail] = useState('')
  const [classId, setClassId] = useState('')
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { error: inviteError } = await getSupabase().rpc('invite_staff', {
        p_school: school.id,
        p_email: email,
        p_role: 'teacher',
        p_class: classId || undefined,
        p_display_name: name || undefined,
      })
      if (inviteError) {
        setError(inviteError.message)
        return
      }
      setEmail('')
      setName('')
      setClassId('')
      onInvited()
    } catch (caught) {
      console.error('Inviting a teacher failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <h3>Invite a teacher</h3>
      <label htmlFor="teacher-email">Email</label>
      <input id="teacher-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="teacher-class">Class</label>
      <select id="teacher-class" value={classId} onChange={(e) => setClassId(e.target.value)}>
        <option value="">No class yet</option>
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <label htmlFor="teacher-name">Name (optional)</label>
      <input id="teacher-name" type="text" autoComplete="off" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="secondary" disabled={saving || email.trim() === ''}>
        {saving ? 'Inviting…' : 'Invite teacher'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}

type Parsed = Extract<ParseResult<StaffRow>, { ok: true }>
type Step =
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'checking' }
  | { status: 'preview'; parsed: Parsed; result: StaffImportResult }
  | { status: 'importing'; parsed: Parsed; result: StaffImportResult }
  | { status: 'done'; invites: number }

// A staff CSV (A20): email, optional class and name. Same path as the roster: read here, preview
// from the database's dry run, then the real run.
function StaffImport({ event, onImported }: { event: EventRow; onImported: () => void }) {
  const [step, setStep] = useState<Step>({ status: 'empty' })

  async function send(rows: StaffRow[], dryRun: boolean): Promise<StaffImportResult> {
    const { data, error } = await getSupabase().rpc('import_staff_invites', { p_event: event.id, p_rows: rows, p_dry_run: dryRun })
    if (error) throw new Error(error.message)
    return readStaffImportResult(data)
  }

  async function onFile(changeEvent: ChangeEvent<HTMLInputElement>) {
    const input = changeEvent.target
    const file = input.files?.[0]
    if (!file) return
    input.value = '' // so choosing the same (fixed) file again fires another change
    try {
      const parsed = parseStaff(await file.text())
      if (!parsed.ok) {
        setStep({ status: 'error', message: parsed.error })
        return
      }
      setStep({ status: 'checking' })
      setStep({ status: 'preview', parsed, result: await send(parsed.rows, true) })
    } catch (caught) {
      console.error('Checking the staff list failed', caught)
      setStep({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
    }
  }

  async function onImport() {
    if (step.status !== 'preview') return
    const { parsed } = step
    setStep({ status: 'importing', parsed, result: step.result })
    try {
      const result = await send(parsed.rows, false)
      if (result.ok) {
        setStep({ status: 'done', invites: result.invites })
        onImported()
      } else {
        setStep({ status: 'preview', parsed, result })
      }
    } catch (caught) {
      console.error('Importing the staff list failed', caught)
      setStep({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
    }
  }

  const busy = step.status === 'checking' || step.status === 'importing'
  return (
    <div className="stack">
      <h3>Invite many teachers from a CSV file</h3>
      <p className="hint">Columns: email (required), class and name (optional). Classes must already exist.</p>
      <label htmlFor="staff-file">Choose a staff CSV file</label>
      <input id="staff-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" disabled={busy} onChange={onFile} />
      {step.status === 'error' && (
        <p role="alert" className="message error">
          {step.message}
        </p>
      )}
      {step.status === 'checking' && <p role="status">Checking the staff list…</p>}
      {(step.status === 'preview' || step.status === 'importing') &&
        (step.result.ok ? (
          <>
            {step.parsed.ignored.length > 0 && <p className="hint">Ignored (not sent): {step.parsed.ignored.join(', ')}</p>}
            <p>
              {step.result.invites === 0
                ? 'Everyone in this file is already a teacher here or already invited.'
                : `${step.result.invites === 1 ? '1 invite' : `${step.result.invites} invites`} will be made or renewed: ${step.result.emails.join(', ')}`}
            </p>
            <button type="button" className="secondary" disabled={step.status === 'importing' || step.result.invites === 0} onClick={() => void onImport()}>
              {step.status === 'importing' ? 'Inviting…' : 'Make invites'}
            </button>
          </>
        ) : (
          <div role="alert" className="message error">
            <p>Nobody was invited. Fix these rows in the file, then choose it again:</p>
            <ul>
              {step.result.problems.slice(0, SHOWN_PROBLEMS).map((problem) => (
                <li key={`${problem.row}:${problem.message}`}>{problem.message}</li>
              ))}
            </ul>
            {step.result.problems.length > SHOWN_PROBLEMS && <p>…and {step.result.problems.length - SHOWN_PROBLEMS} more.</p>}
          </div>
        ))}
      {step.status === 'done' && (
        <p role="status" className="message notice">
          {step.invites === 1 ? '1 invite made.' : `${step.invites} invites made.`} Copy each one’s sign-in instructions above and send them.
        </p>
      )}
    </div>
  )
}
