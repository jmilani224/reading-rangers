import { useEffect, useState, type CSSProperties } from 'react'
import { dayChoices, familyTotal, formatDay, joinNames, minutesText, pacingLine, type ChildReading } from '../domain/reading.ts'
import { clearLogged, loadMyReading, peekLogged, type JustLogged } from '../lib/reading.ts'
import Hilltop from './Hilltop.tsx'
import Link from './Link.tsx'
import ProgressTrail from './ProgressTrail.tsx'

// The parent home's reading (#7, spec "Screens" 1): the hilltop with the family total, a card per
// linked child with their progress trail, and the gold Log reading button. Right after a log it
// shows "+20" and walks each child's trail from the old total. Shown only when a child is linked;
// the class code form (YourChildren, #6) handles the empty state.

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; children: ChildReading[] }

export default function FamilyReading({
  greeting,
  refreshKey,
  onShown,
}: {
  greeting: string
  /** Changes when a child is linked or unlinked, to load again. */
  refreshKey: number | null
  /** Whether this section shows (a child is linked), so the page can drop its own heading. */
  onShown: (shown: boolean) => void
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)
  const [celebrate] = useState<JustLogged | null>(peekLogged)

  useEffect(() => {
    clearLogged()
  }, [])

  useEffect(() => {
    let cancelled = false
    loadMyReading()
      .then((children) => {
        if (cancelled) return
        setState({ status: 'ready', children })
        onShown(children.length > 0)
      })
      .catch((caught: unknown) => {
        console.error('Loading your family’s reading failed', caught)
        if (!cancelled) setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey, reloads, onShown])

  if (state.status === 'loading') return <p role="status">Loading your family’s reading…</p>
  if (state.status === 'error') {
    return (
      <div role="alert" className="message error">
        <p>We could not load your children’s reading: {state.message}</p>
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
  const { children } = state
  if (children.length === 0) return null

  const total = familyTotal(children)
  const canLog = children.some((child) => dayChoices(child) !== null)
  const allBefore = children.every((child) => child.today < child.starts_on)
  const ended = children.filter((child) => child.today > child.ends_on)
  const firstStart = children.reduce((min, child) => (child.starts_on < min ? child.starts_on : min), children[0].starts_on)

  return (
    <section aria-labelledby="family-heading">
      <Hilltop>
        <h1 id="family-heading">{greeting}</h1>
        {celebrate ? (
          <>
            <p>Nice reading, {joinNames(celebrate.names)}!</p>
            <p className="family-total">
              <span className="big-number logged-amount">+{celebrate.minutes}</span>{' '}
              <span className="unit">{celebrate.minutes === 1 ? 'minute' : 'minutes'}</span>
            </p>
            <p>Your family has read {minutesText(total)} in all.</p>
          </>
        ) : allBefore ? (
          <>
            <p>Reading starts</p>
            <p className="family-total">
              <span className="big-number">{formatDay(firstStart, false)}</span>
            </p>
            <p>Logging opens on the first day.</p>
          </>
        ) : (
          <>
            <p>Your family has read</p>
            <p className="family-total">
              <span className="big-number">{total}</span> <span className="unit">{total === 1 ? 'minute' : 'minutes'}</span>
            </p>
            <p>Every minute counts.</p>
          </>
        )}
      </Hilltop>

      {ended.length > 0 && (
        <p className="message notice">
          {ended.every((child) => !child.can_edit)
            ? 'The read-a-thon is over and closed for changes. Thank you for reading!'
            : `The read-a-thon ended on ${formatDay(ended[0].ends_on)}. You can still add or fix minutes for its days until ${formatDay(ended[0].edit_until)}.`}
        </p>
      )}

      {children.map((child, index) => (
        <article
          key={child.student_id}
          className="card child-card arrive"
          style={{ '--arrive-index': index } as CSSProperties}
          aria-labelledby={`child-${child.student_id}`}
        >
          <div className="child-head">
            <h2 id={`child-${child.student_id}`}>{child.first_name}</h2>
            <Link to={`/child/${child.student_id}`}>Entries and goal</Link>
          </div>
          <ProgressTrail
            name={child.first_name}
            minutes={child.minutes_read}
            goal={child.goal_minutes}
            from={celebrate?.before[child.student_id]}
          />
          {child.minutes_read >= child.goal_minutes ? (
            <p className="milestone">Goal reached! Every extra minute still counts.</p>
          ) : (
            <p className="hint">{child.today < child.starts_on ? `${child.first_name}’s goal is ${minutesText(child.goal_minutes)}.` : pacingLine(child)}</p>
          )}
        </article>
      ))}

      {canLog && (
        <div className="action-bar">
          <Link to="/log" className="gold">
            Log reading
          </Link>
        </div>
      )}
    </section>
  )
}
