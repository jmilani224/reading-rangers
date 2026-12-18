import { useEffect, useState } from 'react'
import FamilyLinks from '../components/FamilyLinks.tsx'
import { classMinutesText } from '../domain/reading.ts'
import { gradeLabel } from '../domain/setup.ts'
import { getSupabase } from '../lib/supabase.ts'

// The teacher home (#13, spec "Screens" 3): each class this teacher is assigned to, with its code
// and students (first and last name, grade), read only. RLS limits every read to the teacher's
// own classes (classes_select, class_codes_select and students_select use private.teaches_class,
// which also needs a current school_staff row). Each student shows the adults linked to them, with
// Remove (#6, FamilyLinks), and their minutes and percent of goal (#7, class_reading: totals only,
// never entries). Logging class sessions is #8.

type TeacherClass = {
  id: string
  name: string
  grade: number
  schoolName: string
  eventName: string
  rosterApproved: boolean
  code: string | null
  students: {
    id: string
    first_name: string
    last_name: string
    grade: number
    /** Minutes read and goal, from class_reading (#7). */
    reading: { minutes: number; goal: number } | null
  }[]
}

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; classes: TeacherClass[] }

export default function TeacherClasses({ userId }: { userId: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadTeacherClasses(userId)
      .then((classes) => {
        if (!cancelled) setState({ status: 'ready', classes })
      })
      .catch((caught: unknown) => {
        console.error('Loading your classes failed', caught)
        if (!cancelled)
          setState({
            status: 'error',
            message: caught instanceof Error ? caught.message : String(caught),
          })
      })
    return () => {
      cancelled = true
    }
  }, [userId, reloads])

  if (state.status === 'loading') return <p role="status">Loading your classes…</p>
  if (state.status === 'error') {
    return (
      <div role="alert" className="message error">
        <p>Your classes could not be loaded: {state.message}</p>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setState({ status: 'loading' })
            setReloads((n) => n + 1)
          }}
        >
          Try again
        </button>
      </div>
    )
  }
  if (state.classes.length === 0) {
    return (
      <section className="stack">
        <h2>Your class</h2>
        <p>You are not assigned to a class yet. Ask your school admin to assign you on the class page.</p>
      </section>
    )
  }
  return (
    <>
      {state.classes.map((c) => (
        <section key={c.id} className="card stack" aria-labelledby={`teacher-class-${c.id}`}>
          <h2 id={`teacher-class-${c.id}`}>{c.name}</h2>
          <p className="hint">
            {c.schoolName} · {c.eventName} · Grade {gradeLabel(c.grade)} ·{' '}
            {c.students.length === 1 ? '1 student' : `${c.students.length} students`}
          </p>
          <p>
            Class code: <span className="code">{c.code ?? 'none yet'}</span>
          </p>
          <p className="hint">
            Share this code only with your class’s families. They sign in at reading-rangers.app and enter it
            with their child’s name.{' '}
            {c.rosterApproved ? 'The roster is signed off.' : 'It works once the school admin signs off the roster.'}
          </p>
          {c.students.length === 0 ? (
            <p>No students in this class yet.</p>
          ) : (
            <FamilyLinks
              classId={c.id}
              students={c.students.map((student) => ({
                ...student,
                detail: student.reading
                  ? `Grade ${gradeLabel(student.grade)} · ${classMinutesText(student.reading.minutes, student.reading.goal)}`
                  : `Grade ${gradeLabel(student.grade)}`,
              }))}
            />
          )}
        </section>
      ))}
    </>
  )
}

async function loadTeacherClasses(userId: string): Promise<TeacherClass[]> {
  const supabase = getSupabase()
  const assigned = await supabase.from('class_teachers').select('class_id, school_id').eq('user_id', userId)
  if (assigned.error) throw new Error(assigned.error.message)
  if (assigned.data.length === 0) return []
  const schoolIds = [...new Set(assigned.data.map((row) => row.school_id))]
  const classes = await supabase
    .from('classes')
    .select(
      'id, name, grade, events(name, roster_approved_at, schools(name)), class_codes(code), students(id, first_name, last_name, grade, active)',
    )
    .in('school_id', schoolIds)
    .in(
      'id',
      assigned.data.map((row) => row.class_id),
    )
    .eq('students.active', true)
    .order('name')
  if (classes.error) throw new Error(classes.error.message)
  const byName = (a: { last_name: string; first_name: string }, b: { last_name: string; first_name: string }) =>
    a.last_name.localeCompare(b.last_name, 'en', { sensitivity: 'base' }) ||
    a.first_name.localeCompare(b.first_name, 'en', { sensitivity: 'base' })
  const readings = await Promise.all(
    classes.data.map(async (row) => {
      const result = await supabase.rpc('class_reading', { p_class: row.id })
      if (result.error) throw new Error(result.error.message)
      return new Map(result.data.map((r) => [r.student_id, { minutes: r.minutes_read, goal: r.goal_minutes }]))
    }),
  )
  return classes.data.map((row, index) => {
    if (!row.events?.schools) throw new Error('a class on your account could not be read')
    return {
      id: row.id,
      name: row.name,
      grade: row.grade,
      schoolName: row.events.schools.name,
      eventName: row.events.name,
      rosterApproved: row.events.roster_approved_at !== null,
      code: row.class_codes[0]?.code ?? null,
      students: row.students
        .map(({ active: _active, ...student }) => ({ ...student, reading: readings[index].get(student.id) ?? null }))
        .sort(byName),
    }
  })
}
