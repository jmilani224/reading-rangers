import { useState, type FormEvent } from 'react'
import Link from '../../components/Link.tsx'
import { routePath } from '../../domain/routes.ts'
import { GRADES, gradeLabel } from '../../domain/setup.ts'
import type { Database } from '../../lib/database.types.ts'
import { schoolFilledByDatabase } from '../../lib/rows.ts'
import { getSupabase } from '../../lib/supabase.ts'
import type { ClassInfo, School } from '../SchoolSetup.tsx'
import type { EventRow } from './EventForm.tsx'
import { staffLabel, type StaffData } from './staffData.ts'

// Step 3: classes (spec "Screens" 2.3). The roster import creates most classes; this lists them
// with their teachers and join codes and adds one by hand. RLS (classes_insert) allows only the
// school's admins, and a trigger fills school_id from the event.

type ClassInsert = Database['public']['Tables']['classes']['Insert']

export default function ClassesSection({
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
  const nameOf = new Map(staff.members.map((member) => [member.userId, staffLabel(member)]))
  return (
    <section className="card stack" aria-labelledby="classes-heading">
      <h2 id="classes-heading">3. Classes</h2>
      {classes.length === 0 ? (
        <p>No classes yet. Importing the roster creates them, or add one below.</p>
      ) : (
        <ul className="plain">
          {classes.map((c) => (
            <li key={c.id} className="item">
              <span className="stack tight">
                <Link to={routePath({ page: 'class', slug: school.slug, classId: c.id })}>{c.name}</Link>
                <span className="hint">
                  Grade {gradeLabel(c.grade)} · {c.activeStudents === 1 ? '1 student' : `${c.activeStudents} students`} ·{' '}
                  {c.teacherIds.length > 0
                    ? c.teacherIds.map((id) => nameOf.get(id) ?? 'a teacher').join(', ')
                    : c.pendingInvites > 0
                      ? 'teacher invited, not signed in yet'
                      : 'no teacher'}
                </span>
              </span>
              <span className="code">
                <span className="visually-hidden">Class code </span>
                {c.code ?? '—'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Class codes are for families: share each one with that class only. A code works once the roster is signed off.
      </p>
      <AddClassForm eventId={event.id} onAdded={onChanged} />
    </section>
  )
}

function AddClassForm({ eventId, onAdded }: { eventId: string; onAdded: () => void }) {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState('0')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { error: insertError } = await getSupabase()
        .from('classes')
        .insert(schoolFilledByDatabase<ClassInsert>({ event_id: eventId, name: name.trim(), grade: Number(grade) }))
        .select('id')
      if (insertError) {
        setError(insertError.message)
        return
      }
      setName('')
      onAdded()
    } catch (caught) {
      console.error('Adding a class failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <h3>Add a class</h3>
      <label htmlFor="class-name">Class name (usually the teacher’s name)</label>
      <input id="class-name" type="text" maxLength={200} placeholder="Ms. Rivera" value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="class-grade">Grade</label>
      <GradeSelect id="class-grade" value={grade} onChange={setGrade} />
      <button type="submit" className="secondary" disabled={saving || name.trim() === ''}>
        {saving ? 'Adding…' : 'Add class'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}

export function GradeSelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {GRADES.map((grade) => (
        <option key={grade} value={grade}>
          {grade === 0 ? 'Kindergarten' : `Grade ${grade}`}
        </option>
      ))}
    </select>
  )
}
