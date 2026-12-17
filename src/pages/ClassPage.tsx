import { useEffect, useState, type FormEvent } from 'react'
import AppShell from '../components/AppShell.tsx'
import Link from '../components/Link.tsx'
import { routePath } from '../domain/routes.ts'
import { gradeLabel } from '../domain/setup.ts'
import type { Database } from '../lib/database.types.ts'
import { schoolFilledByDatabase } from '../lib/rows.ts'
import { getSupabase } from '../lib/supabase.ts'
import { write, type ClassRow, type Student } from './class/classData.ts'
import FamilyLinks from '../components/FamilyLinks.tsx'
import { AddStudentForm, StudentRow } from './class/Students.tsx'
import { GradeSelect } from './school/ClassesSection.tsx'
import { loadStaff, staffLabel, type StaffMember } from './school/staffData.ts'

// A class page for school admins (#13, spec "Screens" 2.3): rename, grade, join code, teachers,
// and its students (edit, move to another class, mark as left or back, add one). Every write is
// an RLS policy for the school's admins (classes, class_teachers, students) or
// regenerate_class_code; a trigger keeps school_id in step with the class. Teachers see their
// class on their own home page, not here.

type ClassTeacherInsert = Database['public']['Tables']['class_teachers']['Insert']
type Loaded = {
  schoolName: string
  klass: ClassRow
  students: Student[]
  teacherIds: string[]
  teachers: StaffMember[]
  otherClasses: { id: string; name: string }[]
}
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'missing' }
  | { status: 'ready'; data: Loaded }

export default function ClassPage({ slug, classId, userId }: { slug: string; classId: string; userId: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const reload = () => setReloads((n) => n + 1)

  useEffect(() => {
    let cancelled = false
    loadClass(slug, classId, userId)
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch((caught: unknown) => {
        console.error('Loading the class failed', caught)
        if (!cancelled) setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
      })
    return () => {
      cancelled = true
    }
  }, [slug, classId, userId, reloads])

  const back = <Link to={routePath({ page: 'school', slug })}>Back to school setup</Link>
  return (
    <AppShell wide>
      <p>{back}</p>
      {state.status === 'loading' && <p role="status">Loading the class…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>The class could not be loaded: {state.message}</p>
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
          <h1>Class not available</h1>
          <p>This class does not exist, or only the school’s admins can open this page.</p>
        </>
      )}
      {state.status === 'ready' && <ClassView data={state.data} onChanged={reload} />}
    </AppShell>
  )
}

async function loadClass(slug: string, classId: string, userId: string): Promise<LoadState> {
  const supabase = getSupabase()
  const school = await supabase.from('schools').select('id, name').eq('slug', slug).maybeSingle()
  if (school.error) throw new Error(school.error.message)
  if (!school.data) return { status: 'missing' }
  const schoolId = school.data.id
  const [districtAdmin, staffRow] = await Promise.all([
    supabase.from('district_admins').select('user_id').eq('user_id', userId).maybeSingle(),
    supabase.from('school_staff').select('id').eq('school_id', schoolId).eq('user_id', userId).eq('role', 'admin'),
  ])
  if (districtAdmin.error) throw new Error(districtAdmin.error.message)
  if (staffRow.error) throw new Error(staffRow.error.message)
  if (!districtAdmin.data && staffRow.data.length === 0) return { status: 'missing' }

  const klass = await supabase
    .from('classes')
    .select('id, name, grade, event_id, school_id, class_codes(code), class_teachers(user_id)')
    .eq('school_id', schoolId)
    .eq('id', classId)
    .maybeSingle()
  if (klass.error) throw new Error(klass.error.message)
  if (!klass.data) return { status: 'missing' }

  const [students, others, staff] = await Promise.all([
    supabase
      .from('students')
      .select('id, first_name, last_name, grade, active')
      .eq('school_id', schoolId)
      .eq('class_id', classId)
      .order('last_name')
      .order('first_name'),
    supabase.from('classes').select('id, name').eq('school_id', schoolId).eq('event_id', klass.data.event_id).neq('id', classId).order('name'),
    loadStaff(schoolId),
  ])
  if (students.error) throw new Error(students.error.message)
  if (others.error) throw new Error(others.error.message)
  const { class_codes: codes, class_teachers: teacherRows, ...row } = klass.data
  return {
    status: 'ready',
    data: {
      schoolName: school.data.name,
      klass: { ...row, code: codes[0]?.code ?? null },
      students: students.data,
      teacherIds: teacherRows.map((teacher) => teacher.user_id),
      teachers: staff.members.filter((member) => member.role === 'teacher'),
      otherClasses: others.data,
    },
  }
}


function ClassView({ data, onChanged }: { data: Loaded; onChanged: () => void }) {
  const { klass } = data
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmNewCode, setConfirmNewCode] = useState(false)
  const active = data.students.filter((student) => student.active)
  const left = data.students.filter((student) => !student.active)
  const assigned = data.teachers.filter((member) => data.teacherIds.includes(member.userId))
  const unassigned = data.teachers.filter((member) => !data.teacherIds.includes(member.userId))

  async function run(action: () => Promise<string | null>) {
    setBusy(true)
    setError(null)
    try {
      const message = await action()
      if (message) setError(message)
      else {
        setConfirmNewCode(false)
        onChanged()
      }
    } catch (caught) {
      console.error('A class page change failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const supabase = getSupabase()
  return (
    <>
      <h1>{klass.name}</h1>
      <p className="hint">
        {data.schoolName} · Grade {gradeLabel(klass.grade)} · {active.length === 1 ? '1 student' : `${active.length} students`}
      </p>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}

      <section className="card stack" aria-labelledby="code-heading">
        <h2 id="code-heading">Class code</h2>
        <p className="code">{klass.code ?? 'No code'}</p>
        <p className="hint">Families type this to link to their child. Make a new one if the old one was shared outside the class.</p>
        {confirmNewCode ? (
          <>
            <p role="alert">The old code stops working for families who have not joined yet. Make a new one?</p>
            <span className="row">
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { error: rpcError } = await supabase.rpc('regenerate_class_code', { p_class: klass.id })
                    return rpcError?.message ?? null
                  })
                }
              >
                Yes, make a new code
              </button>
              <button type="button" className="secondary" onClick={() => setConfirmNewCode(false)}>
                Keep this code
              </button>
            </span>
          </>
        ) : (
          <button type="button" className="secondary" disabled={busy} onClick={() => setConfirmNewCode(true)}>
            Make a new code
          </button>
        )}
      </section>

      <ClassDetailsForm klass={klass} onSaved={onChanged} />

      <section className="card stack" aria-labelledby="teachers-heading">
        <h2 id="teachers-heading">Teachers</h2>
        {assigned.length === 0 ? (
          <p>No teacher assigned.</p>
        ) : (
          <ul className="plain">
            {assigned.map((member) => (
              <li key={member.userId} className="item">
                {staffLabel(member)}
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  aria-label={`Unassign ${staffLabel(member)}`}
                  onClick={() =>
                    void run(() =>
                      write(() =>
                        supabase
                          .from('class_teachers')
                          .delete()
                          .eq('school_id', klass.school_id)
                          .eq('class_id', klass.id)
                          .eq('user_id', member.userId)
                          .select('user_id'),
                      ),
                    )
                  }
                >
                  Unassign
                </button>
              </li>
            ))}
          </ul>
        )}
        {unassigned.length > 0 ? (
          <AssignTeacher
            teachers={unassigned}
            busy={busy}
            onAssign={(userId) =>
              void run(() => write(() => supabase.from('class_teachers').insert(schoolFilledByDatabase<ClassTeacherInsert>({ class_id: klass.id, user_id: userId })).select('user_id')))
            }
          />
        ) : (
          <p className="hint">To add a teacher who is not listed, invite them in the staff step on the school page.</p>
        )}
      </section>

      <section className="card stack" aria-labelledby="students-heading">
        <h2 id="students-heading">Students</h2>
        {active.length === 0 ? (
          <p>No students in this class.</p>
        ) : (
          <ul className="plain">
            {active.map((student) => (
              <StudentRow key={student.id} student={student} klass={klass} otherClasses={data.otherClasses} onChanged={onChanged} />
            ))}
          </ul>
        )}
        <AddStudentForm klass={klass} onAdded={onChanged} />
        {left.length > 0 && (
          <>
            <h3>Left the school</h3>
            <ul className="plain">
              {left.map((student) => (
                <li key={student.id} className="item">
                  <span>
                    {student.first_name} {student.last_name}
                  </span>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        write(() => supabase.from('students').update({ active: true }).eq('school_id', klass.school_id).eq('id', student.id).select('id')),
                      )
                    }
                  >
                    Back in class
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {active.length > 0 && (
        <div className="card">
          <FamilyLinks classId={klass.id} students={active} headingLevel="h2" />
        </div>
      )}
    </>
  )
}

function AssignTeacher({ teachers, busy, onAssign }: { teachers: StaffMember[]; busy: boolean; onAssign: (userId: string) => void }) {
  const [choice, setChoice] = useState(teachers[0]?.userId ?? '')
  const current = teachers.some((member) => member.userId === choice) ? choice : (teachers[0]?.userId ?? '')
  return (
    <div className="stack">
      <label htmlFor="assign-teacher">Assign a teacher</label>
      <select id="assign-teacher" value={current} onChange={(e) => setChoice(e.target.value)}>
        {teachers.map((member) => (
          <option key={member.userId} value={member.userId}>
            {staffLabel(member)}
          </option>
        ))}
      </select>
      <button type="button" className="secondary" disabled={busy || !current} onClick={() => onAssign(current)}>
        Assign
      </button>
    </div>
  )
}

function ClassDetailsForm({ klass, onSaved }: { klass: ClassRow; onSaved: () => void }) {
  const [name, setName] = useState(klass.name)
  const [grade, setGrade] = useState(String(klass.grade))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    setSaving(true)
    setError(null)
    const message = await write(() =>
      getSupabase().from('classes').update({ name: name.trim(), grade: Number(grade) }).eq('school_id', klass.school_id).eq('id', klass.id).select('id'),
    )
    setSaving(false)
    if (message) setError(message)
    else onSaved()
  }

  return (
    <form className="card stack" onSubmit={onSubmit} noValidate aria-labelledby="details-heading">
      <h2 id="details-heading">Name and grade</h2>
      <label htmlFor="class-edit-name">Class name</label>
      <input id="class-edit-name" type="text" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="class-edit-grade">Grade</label>
      <GradeSelect id="class-edit-grade" value={grade} onChange={setGrade} />
      <p className="hint">Students keep their own grade.</p>
      <button type="submit" className="secondary" disabled={saving || name.trim() === ''}>
        {saving ? 'Saving…' : 'Save'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}
