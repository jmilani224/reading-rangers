import { useEffect, useState, type FormEvent } from 'react'
import { formatCodeInput, isCompleteCode, otherAdultsText } from '../domain/classCode.ts'
import { gradeLabel } from '../domain/setup.ts'
import { getSupabase } from '../lib/supabase.ts'

// A parent's children on the home page (#6, spec "Screens" 2): the children linked to this
// account, and the form that links another with a class code and the child's name. The database
// decides everything: claim_child checks the code, the name, the roster sign-off, the try limit
// and the caps, and my_children returns only this account's children with a count of other adults
// (never who). The page shows the database's message as it is.

type Child = {
  student_id: string
  first_name: string
  last_name: string
  grade: number
  class_name: string
  school_name: string
  other_adults: number
}

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; children: Child[] }

export default function YourChildren({
  userId,
  hasName,
  onCount,
}: {
  userId: string
  hasName: boolean
  /** How many children are linked, after each load. */
  onCount: (count: number) => void
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const [linkedMessage, setLinkedMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void getSupabase()
      .rpc('my_children')
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Loading your children failed', error)
          setState({ status: 'error', message: error.message })
        } else {
          setState({ status: 'ready', children: data })
          onCount(data.length)
        }
      })
    return () => {
      cancelled = true
    }
  }, [userId, reloads, onCount])

  return (
    <section className="stack" aria-labelledby="children-heading">
      <h2 id="children-heading">Your children</h2>
      {state.status === 'loading' && <p role="status">Loading your children…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>Your children could not be loaded: {state.message}</p>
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
      )}
      {linkedMessage && (
        <p role="status" className="message notice">
          {linkedMessage}
        </p>
      )}
      {state.status === 'ready' &&
        (state.children.length === 0 ? (
          <p>No children linked yet. Enter the class code from your child’s teacher below.</p>
        ) : (
          <ul className="plain">
            {state.children.map((child) => (
              <ChildCard
                key={child.student_id}
                userId={userId}
                child={child}
                onUnlinked={() => {
                  setLinkedMessage(null)
                  setReloads((n) => n + 1)
                }}
              />
            ))}
          </ul>
        ))}
      <AddChildForm
        hasName={hasName}
        onLinked={(message) => {
          setLinkedMessage(message)
          setReloads((n) => n + 1)
        }}
      />
    </section>
  )
}

function ChildCard({ userId, child, onUnlinked }: { userId: string; child: Child; onUnlinked: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = `${child.first_name} ${child.last_name}`
  const others = otherAdultsText(child.other_adults)

  // The parent_links DELETE policy allows only this account's own link (and not one staff removed).
  async function unlink() {
    setBusy(true)
    setError(null)
    try {
      const { data, error: deleteError } = await getSupabase()
        .from('parent_links')
        .delete()
        .eq('user_id', userId)
        .eq('student_id', child.student_id)
        .select('student_id')
      if (deleteError) setError(`Could not unlink ${child.first_name}: ${deleteError.message}`)
      else if (data.length === 0) setError('Nothing was changed. Reload the page and try again.')
      else onUnlinked()
    } catch (caught) {
      console.error('Unlinking a child failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="card stack">
      <h3>{name}</h3>
      <p className="hint">
        Grade {gradeLabel(child.grade)} · {child.class_name} · {child.school_name}
      </p>
      {others && <p className="hint">{others}</p>}
      {confirming ? (
        <div className="stack">
          <p>
            Unlink {child.first_name}? You can link again later with the class code.
          </p>
          <span className="row">
            <button type="button" className="secondary" disabled={busy} onClick={() => void unlink()}>
              {busy ? 'Unlinking…' : `Yes, unlink ${child.first_name}`}
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        </div>
      ) : (
        <span className="row">
          <button type="button" className="secondary" onClick={() => setConfirming(true)} aria-label={`Unlink ${name}`}>
            Unlink
          </button>
        </span>
      )}
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </li>
  )
}

type ClaimResult =
  | { ok: true; first_name: string; class_name: string; school_name: string }
  | { ok: false; message: string }

function AddChildForm({ hasName, onLinked }: { hasName: boolean; onLinked: (message: string) => void }) {
  const [code, setCode] = useState('')
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const { data, error: rpcError } = await getSupabase().rpc('claim_child', {
        p_code: code,
        p_first_name: first,
        p_last_name: last,
      })
      if (rpcError) {
        setError(rpcError.message)
        return
      }
      const result = data as ClaimResult
      if (!result.ok) {
        setError(result.message)
        return
      }
      setCode('')
      setFirst('')
      setLast('')
      onLinked(`Linked to ${result.first_name} in ${result.class_name} at ${result.school_name}.`)
    } catch (caught) {
      console.error('Linking a child failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card stack" onSubmit={onSubmit} noValidate aria-labelledby="add-child-heading">
      <h3 id="add-child-heading">Add a child</h3>
      {!hasName && (
        <p className="message notice">Add your name above first. Your child’s teacher sees it next to your child.</p>
      )}
      <label htmlFor="class-code">Class code</label>
      <p className="hint" id="class-code-hint">
        Six letters and numbers from your child’s teacher.
      </p>
      <input
        id="class-code"
        className="code"
        type="text"
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-describedby="class-code-hint"
        value={code}
        onChange={(event) => setCode(formatCodeInput(event.target.value))}
      />
      <label htmlFor="child-first">Child’s first name</label>
      <input id="child-first" type="text" autoComplete="off" maxLength={100} value={first} onChange={(event) => setFirst(event.target.value)} />
      <label htmlFor="child-last">Child’s last name</label>
      <p className="hint" id="child-last-hint">
        Spell both names as the school has them.
      </p>
      <input
        id="child-last"
        type="text"
        autoComplete="off"
        maxLength={100}
        aria-describedby="child-last-hint"
        value={last}
        onChange={(event) => setLast(event.target.value)}
      />
      <button
        type="submit"
        className="primary"
        disabled={saving || !hasName || !isCompleteCode(code) || first.trim() === '' || last.trim() === ''}
      >
        {saving ? 'Linking…' : 'Link'}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </form>
  )
}
