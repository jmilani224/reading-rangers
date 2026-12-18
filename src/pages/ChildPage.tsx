import { useEffect, useState, type FormEvent } from 'react'
import AppShell from '../components/AppShell.tsx'
import Link from '../components/Link.tsx'
import ProgressTrail from '../components/ProgressTrail.tsx'
import {
  dayChoices,
  entriesByDay,
  entryAuthor,
  formatDay,
  minutesText,
  pacingLine,
  parseMinutes,
  type ChildReading,
  type Entry,
} from '../domain/reading.ts'
import { loadEntries, loadMyReading } from '../lib/reading.ts'
import { getSupabase } from '../lib/supabase.ts'

// A child's page (#7, spec "Screens" 3): their trail and total, the goal with Change goal, and
// every entry, newest day first, each marked You, Another adult or Class reading (A40: never a
// name). Edits and deletes go straight to reading_logs; the #4 policies and trigger decide (a
// parent cannot remove a class session entry, nothing changes after the edit window) and the page
// shows the database's sentence.

type Loaded = { child: ChildReading; entries: Entry[] }
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'missing' }
  | { status: 'ready'; data: Loaded }

export default function ChildPage({ studentId, userId }: { studentId: string; userId: string }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadMyReading()
      .then(async (children) => {
        const child = children.find((row) => row.student_id === studentId)
        if (!child) {
          if (!cancelled) setState({ status: 'missing' })
          return
        }
        const entries = await loadEntries([studentId])
        if (!cancelled) setState({ status: 'ready', data: { child, entries } })
      })
      .catch((caught: unknown) => {
        console.error('Loading the child page failed', caught)
        if (!cancelled) setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
      })
    return () => {
      cancelled = true
    }
  }, [studentId, reloads])

  const reload = () => setReloads((n) => n + 1)

  return (
    <AppShell>
      <p>
        <Link to="/">← Home</Link>
      </p>
      {state.status === 'loading' && <p role="status">Loading…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>This page could not be loaded: {state.message}</p>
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
      {state.status === 'missing' && (
        <>
          <h1>Child not found</h1>
          <p>This child is not linked to your account. Go back home to see your children.</p>
        </>
      )}
      {state.status === 'ready' && <ChildDetail child={state.data.child} entries={state.data.entries} userId={userId} onChanged={reload} />}
    </AppShell>
  )
}

function ChildDetail({
  child,
  entries,
  userId,
  onChanged,
}: {
  child: ChildReading
  entries: Entry[]
  userId: string
  onChanged: () => void
}) {
  const canLog = dayChoices(child) !== null
  return (
    <>
      <h1>{child.first_name}</h1>
      <p className="hint">{child.event_name}</p>
      <section className="card child-card" aria-label="Progress">
        <ProgressTrail name={child.first_name} minutes={child.minutes_read} goal={child.goal_minutes} />
        <p className="hint">
          {child.today < child.starts_on
            ? `Reading starts ${formatDay(child.starts_on)}.`
            : pacingLine(child)}
        </p>
      </section>

      <GoalForm child={child} onSaved={onChanged} />

      <section className="stack" aria-labelledby="entries-heading">
        <h2 id="entries-heading">Entries</h2>
        {entries.length === 0 ? (
          <p>No minutes logged yet.</p>
        ) : (
          entriesByDay(entries).map((group) => (
            <div key={group.day} className="card">
              <h3>{formatDay(group.day)}</h3>
              <ul className="plain">
                {group.entries.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} child={child} userId={userId} onChanged={onChanged} />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {canLog && (
        <div className="action-bar">
          <Link to={`/log?child=${child.student_id}`} className="gold">
            Log reading for {child.first_name}
          </Link>
        </div>
      )}
    </>
  )
}

function GoalForm({ child, onSaved }: { child: ChildReading; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(String(child.goal_minutes))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const goal = parseMinutes(typed)

  async function save(goalMinutes: number | null) {
    setSaving(true)
    setError(null)
    try {
      const { error: rpcError } = await getSupabase().rpc('set_student_preferences', {
        p_student: child.student_id,
        // The generated types cannot say these may be null; the function reads null as "use the
        // school's goal" and "leave leaderboard visibility as it is" (#4 migration).
        p_goal_minutes: goalMinutes as number,
        p_hide_from_leaderboards: null as unknown as boolean,
      })
      if (rpcError) {
        setError(rpcError.message)
        return
      }
      setOpen(false)
      onSaved()
    } catch (caught) {
      console.error('Saving the goal failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (goal !== null) void save(goal)
  }

  return (
    <section className="card stack" aria-labelledby="goal-heading">
      <h2 id="goal-heading">Goal</h2>
      <p>
        {minutesText(child.goal_minutes)}
        {child.goal_is_default ? ' (the school’s goal)' : ''}
      </p>
      {child.can_edit &&
        (open ? (
          <form className="stack" onSubmit={onSubmit} noValidate>
            <label htmlFor="goal">Goal in minutes</label>
            <input
              id="goal"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            {typed.trim() !== '' && goal === null && <p className="hint">Enter a whole number of minutes.</p>}
            <span className="row">
              <button type="submit" className="primary" disabled={saving || goal === null}>
                {saving ? 'Saving…' : 'Save goal'}
              </button>
              <button type="button" className="secondary" disabled={saving} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </span>
            {!child.goal_is_default && (
              <button type="button" className="link" disabled={saving} onClick={() => void save(null)}>
                Use the school’s goal
              </button>
            )}
          </form>
        ) : (
          <span className="row">
            <button type="button" className="secondary" onClick={() => setOpen(true)}>
              Change goal
            </button>
          </span>
        ))}
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </section>
  )
}

function EntryRow({
  entry,
  child,
  userId,
  onChanged,
}: {
  entry: Entry
  child: ChildReading
  userId: string
  onChanged: () => void
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view')
  const [typed, setTyped] = useState(String(entry.minutes))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const minutes = parseMinutes(typed)
  // Class session entries belong to the teacher (#8); a parent only sees them.
  const editable = child.can_edit && entry.class_session_id === null

  async function run(write: () => PromiseLike<{ error: { message: string } | null; data: unknown[] | null }>) {
    setBusy(true)
    setError(null)
    try {
      const { error: writeError, data } = await write()
      if (writeError) setError(writeError.message)
      else if (!data || data.length === 0) setError('Nothing was changed. Reload the page and try again.')
      else {
        setMode('view')
        onChanged()
      }
    } catch (caught) {
      console.error('Changing an entry failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const table = () => getSupabase().from('reading_logs')
  return (
    <li className="entry">
      {mode === 'edit' ? (
        <form
          className="row"
          onSubmit={(event) => {
            event.preventDefault()
            if (minutes !== null) void run(() => table().update({ minutes }).eq('id', entry.id).select('id'))
          }}
          noValidate
        >
          <label htmlFor={`entry-${entry.id}`} className="visually-hidden">
            Minutes
          </label>
          <input
            id={`entry-${entry.id}`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className="primary" disabled={busy || minutes === null}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={() => setMode('view')}>
            Cancel
          </button>
        </form>
      ) : mode === 'delete' ? (
        <span className="row">
          <span>
            Delete {minutesText(entry.minutes)} on {formatDay(entry.read_on, false)}?
          </span>
          <button
            type="button"
            className="danger"
            disabled={busy}
            onClick={() => void run(() => table().delete().eq('id', entry.id).select('id'))}
          >
            {busy ? 'Deleting…' : 'Yes, delete'}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={() => setMode('view')}>
            Cancel
          </button>
        </span>
      ) : (
        <>
          <span>
            <span className="entry-minutes">{entry.minutes}</span> min · {entryAuthor(entry, userId)}
          </span>
          {editable && (
            <span className="row">
              <button type="button" className="secondary" onClick={() => setMode('edit')} aria-label={`Edit ${minutesText(entry.minutes)}`}>
                Edit
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setMode('delete')}
                aria-label={`Delete ${minutesText(entry.minutes)}`}
              >
                Delete
              </button>
            </span>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </li>
  )
}
