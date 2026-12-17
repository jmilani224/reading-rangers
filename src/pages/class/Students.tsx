import { useState, type FormEvent } from 'react'
import { gradeLabel } from '../../domain/setup.ts'
import type { Database } from '../../lib/database.types.ts'
import { schoolFilledByDatabase } from '../../lib/rows.ts'
import { getSupabase } from '../../lib/supabase.ts'
import { GradeSelect } from '../school/ClassesSection.tsx'
import { write, type ClassRow, type Student } from './classData.ts'

// One student on the class page (edit, move to another class, mark as left) and the add-student
// form. Every write is the students RLS policy for the school's admins; a trigger keeps school_id
// in step with the class.

type StudentInsert = Database['public']['Tables']['students']['Insert']

export function StudentRow({
  student,
  klass,
  otherClasses,
  onChanged,
}: {
  student: Student
  klass: ClassRow
  otherClasses: { id: string; name: string }[]
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [first, setFirst] = useState(student.first_name)
  const [last, setLast] = useState(student.last_name)
  const [grade, setGrade] = useState(String(student.grade))
  const [classId, setClassId] = useState(klass.id)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(fields: { first_name?: string; last_name?: string; grade?: number; class_id?: string; active?: boolean }) {
    setSaving(true)
    setError(null)
    const message = await write(() =>
      getSupabase().from('students').update(fields).eq('school_id', klass.school_id).eq('id', student.id).select('id'),
    )
    setSaving(false)
    if (message) setError(message)
    else {
      setEditing(false)
      onChanged()
    }
  }

  const label = `${student.first_name} ${student.last_name}`
  if (!editing) {
    return (
      <li className="item">
        <span>
          {label}
          <span className="hint"> · Grade {gradeLabel(student.grade)}</span>
        </span>
        <span className="row">
          <button type="button" className="secondary" onClick={() => setEditing(true)} aria-label={`Edit ${label}`}>
            Edit
          </button>
        </span>
        {error && (
          <p role="alert" className="message error">
            {error}
          </p>
        )}
      </li>
    )
  }
  const id = `student-${student.id}`
  return (
    <li className="stack card">
      <label htmlFor={`${id}-first`}>First name</label>
      <input id={`${id}-first`} type="text" maxLength={100} value={first} onChange={(e) => setFirst(e.target.value)} />
      <label htmlFor={`${id}-last`}>Last name</label>
      <input id={`${id}-last`} type="text" maxLength={100} value={last} onChange={(e) => setLast(e.target.value)} />
      <label htmlFor={`${id}-grade`}>Grade</label>
      <GradeSelect id={`${id}-grade`} value={grade} onChange={setGrade} />
      <label htmlFor={`${id}-class`}>Class</label>
      <select id={`${id}-class`} value={classId} onChange={(e) => setClassId(e.target.value)}>
        <option value={klass.id}>{klass.name}</option>
        {otherClasses.map((c) => (
          <option key={c.id} value={c.id}>
            Move to {c.name}
          </option>
        ))}
      </select>
      <p className="hint">Moving keeps the student’s minutes and family links.</p>
      <span className="row">
        <button
          type="button"
          className="primary"
          disabled={saving || first.trim() === '' || last.trim() === ''}
          onClick={() => void save({ first_name: first.trim(), last_name: last.trim(), grade: Number(grade), class_id: classId })}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="secondary" disabled={saving} onClick={() => setEditing(false)}>
          Cancel
        </button>
        <button type="button" className="secondary" disabled={saving} onClick={() => void save({ active: false })}>
          Mark as left
        </button>
      </span>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </li>
  )
}

export function AddStudentForm({ klass, onAdded }: { klass: ClassRow; onAdded: () => void }) {
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [grade, setGrade] = useState(String(klass.grade))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    setSaving(true)
    setError(null)
    const message = await write(() =>
      getSupabase()
        .from('students')
        .insert(schoolFilledByDatabase<StudentInsert>({ class_id: klass.id, first_name: first.trim(), last_name: last.trim(), grade: Number(grade) }))
        .select('id'),
    )
    setSaving(false)
    if (message) {
      setError(message)
      return
    }
    setFirst('')
    setLast('')
    onAdded()
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <h3>Add a student</h3>
      <label htmlFor="add-first">First name</label>
      <input id="add-first" type="text" maxLength={100} value={first} onChange={(e) => setFirst(e.target.value)} />
      <label htmlFor="add-last">Last name</label>
      <input id="add-last" type="text" maxLength={100} value={last} onChange={(e) => setLast(e.target.value)} />
      <label htmlFor="add-grade">Grade</label>
      <GradeSelect id="add-grade" value={grade} onChange={setGrade} />
      <button type="submit" className="secondary" disabled={saving || first.trim() === '' || last.trim() === ''}>
        {saving ? 'Adding…' : 'Add student'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}
