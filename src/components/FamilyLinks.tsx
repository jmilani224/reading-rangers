import { useEffect, useState } from 'react'
import { familiesLinkedText } from '../domain/classCode.ts'
import { getSupabase } from '../lib/supabase.ts'

// Which adults are linked to each child in a class (#6, spec "Screens" 3 and 4), for the class's
// teacher and the school's admins. class_parent_links refuses anyone else and returns display
// names only, never emails. Remove calls remove_parent_link, which keeps the link as "removed" so
// that adult cannot claim the child again with the code (A33).

type Link = { student_id: string; user_id: string; display_name: string }
type Student = { id: string; first_name: string; last_name: string; detail?: string }
type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; links: Link[] }

export default function FamilyLinks({
  classId,
  students,
  headingLevel = 'h3',
}: {
  classId: string
  /** The class's active students, in the order the page shows them, with optional detail (grade). */
  students: Student[]
  headingLevel?: 'h2' | 'h3'
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const reload = () => setReloads((n) => n + 1)

  useEffect(() => {
    let cancelled = false
    void getSupabase()
      .rpc('class_parent_links', { p_class: classId })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Loading family links failed', error)
          setState({ status: 'error', message: error.message })
        } else setState({ status: 'ready', links: data })
      })
    return () => {
      cancelled = true
    }
  }, [classId, reloads])

  const Heading = headingLevel
  const headingId = `families-${classId}`
  return (
    <section className="stack" aria-labelledby={headingId}>
      <Heading id={headingId}>Families</Heading>
      {state.status === 'loading' && <p role="status">Loading families…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>Families could not be loaded: {state.message}</p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setState({ status: 'loading' })
              reload()
            }}
          >
            Try again
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <p className="hint">
            {familiesLinkedText(
              students.filter((s) => state.links.some((l) => l.student_id === s.id)).length,
              students.length,
            )}
            {state.links.length > 0 &&
              ' Remove anyone you don’t recognise; they won’t be able to link again with the class code.'}
          </p>
          {students.length > 0 && (
            <ul className="plain">
              {students.map((student) => (
                <StudentFamilies
                  key={student.id}
                  student={student}
                  links={state.links.filter((l) => l.student_id === student.id)}
                  onRemoved={reload}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function StudentFamilies({
  student,
  links,
  onRemoved,
}: {
  student: Student
  links: Link[]
  onRemoved: () => void
}) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const childName = `${student.first_name} ${student.last_name}`

  async function remove(userId: string) {
    setBusy(true)
    setError(null)
    try {
      const { error: rpcError } = await getSupabase().rpc('remove_parent_link', { p_student: student.id, p_user: userId })
      if (rpcError) setError(rpcError.message)
      else {
        setConfirming(null)
        onRemoved()
      }
    } catch (caught) {
      console.error('Removing a family link failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="item stack">
      <span>
        {childName}
        {student.detail && <span className="hint"> · {student.detail}</span>}
      </span>
      {links.length === 0 ? (
        <span className="hint">No family linked yet</span>
      ) : (
        <ul className="plain">
          {links.map((link) => {
            const adult = link.display_name || 'An adult with no name set'
            return (
              <li key={link.user_id} className="row">
                <span>{adult}</span>
                {confirming === link.user_id ? (
                  <>
                    <button type="button" className="secondary" disabled={busy} onClick={() => void remove(link.user_id)}>
                      {busy ? 'Removing…' : `Yes, remove ${adult}`}
                    </button>
                    <button type="button" className="secondary" disabled={busy} onClick={() => setConfirming(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setConfirming(link.user_id)}
                    aria-label={`Remove ${adult} from ${childName}`}
                  >
                    Remove
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </li>
  )
}
