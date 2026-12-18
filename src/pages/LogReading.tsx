import { useEffect, useState, type FormEvent } from 'react'
import AppShell from '../components/AppShell.tsx'
import Link from '../components/Link.tsx'
import {
  QUICK_AMOUNTS,
  alreadyLogged,
  dayChoices,
  formatDay,
  logButtonLabel,
  minutesText,
  parseMinutes,
  sharedDayChoices,
  stepMinutes,
  type ChildReading,
  type Entry,
  type IsoDate,
} from '../domain/reading.ts'
import { loadEntries, loadMyReading, rememberLogged } from '../lib/reading.ts'
import { navigate } from '../lib/router.ts'
import { schoolFilledByDatabase } from '../lib/rows.ts'
import { getSupabase } from '../lib/supabase.ts'
import type { Database } from '../lib/database.types.ts'

// Log reading (#7, spec "Screens" 2): who read (one or more linked children), when (Today,
// Yesterday or another day of the event) and how many minutes. One insert of a row per child, so
// it is all or nothing (A37). The database checks everything (the #4 trigger: who may log, the
// event window, the daily cap) and the page shows its sentence as it is.

type Loaded = { children: ChildReading[]; entries: Entry[] }
type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Loaded }

type When = 'today' | 'yesterday' | 'other'
type LogInsert = Database['public']['Tables']['reading_logs']['Insert']

export default function LogReading() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [reloads, setReloads] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadMyReading()
      .then(async (all) => {
        // Only children with a day that can still be logged are offered.
        const children = all.filter((child) => dayChoices(child) !== null)
        const entries = await loadEntries(children.map((child) => child.student_id))
        if (!cancelled) setState({ status: 'ready', data: { children, entries } })
      })
      .catch((caught: unknown) => {
        console.error('Loading Log reading failed', caught)
        if (!cancelled) setState({ status: 'error', message: caught instanceof Error ? caught.message : String(caught) })
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  return (
    <AppShell>
      <p>
        <Link to="/">← Home</Link>
      </p>
      <h1>Log reading</h1>
      {state.status === 'loading' && <p role="status">Loading…</p>}
      {state.status === 'error' && (
        <div role="alert" className="message error">
          <p>This page could not be loaded: {state.message}</p>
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
      {state.status === 'ready' &&
        (state.data.children.length === 0 ? (
          <p>
            There is nothing to log right now. Minutes can be logged once the read-a-thon starts, for a child
            linked to your account. <Link to="/">Back to home</Link>
          </p>
        ) : (
          <LogForm kids={state.data.children} entries={state.data.entries} />
        ))}
    </AppShell>
  )
}

function preselected(children: ChildReading[]): string[] {
  const wanted = new URLSearchParams(window.location.search).get('child')
  if (wanted && children.some((child) => child.student_id === wanted)) return [wanted]
  return children.length === 1 ? [children[0].student_id] : []
}

function LogForm({ kids: children, entries }: { kids: ChildReading[]; entries: Entry[] }) {
  const [chosen, setChosen] = useState<string[]>(() => preselected(children))
  const [when, setWhen] = useState<When>('today')
  const [otherDay, setOtherDay] = useState<IsoDate>('')
  const [typed, setMinutesText] = useState('20')
  const [tick, setTick] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const chosenChildren = children.filter((child) => chosen.includes(child.student_id))
  const days = sharedDayChoices(chosenChildren.length > 0 ? chosenChildren : children)
  const cap = Math.min(...(chosenChildren.length > 0 ? chosenChildren : children).map((child) => child.daily_cap_minutes))
  const minutes = parseMinutes(typed)
  // A choice that is not offered for the chosen children (say Today, after the event) falls back
  // to one that is; "Other day" starts on the latest day that can be logged.
  const shownWhen: When =
    days === null
      ? when
      : when === 'today' && days.today === null
        ? days.yesterday ? 'yesterday' : 'other'
        : when === 'yesterday' && days.yesterday === null
          ? days.today ? 'today' : 'other'
          : when
  const shownOtherDay = otherDay || (days?.latest ?? '')
  const day: IsoDate | null =
    days === null ? null : shownWhen === 'today' ? days.today : shownWhen === 'yesterday' ? days.yesterday : shownOtherDay || null

  function setMinutes(value: number) {
    setMinutesText(String(value))
    setTick((n) => n + 1)
  }

  function toggle(studentId: string) {
    setError(null)
    setChosen((before) => (before.includes(studentId) ? before.filter((id) => id !== studentId) : [...before, studentId]))
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (minutes === null || day === null || chosenChildren.length === 0) return
    setSaving(true)
    setError(null)
    try {
      const { error: insertError } = await getSupabase()
        .from('reading_logs')
        .insert(chosenChildren.map((child) => schoolFilledByDatabase<LogInsert>({ student_id: child.student_id, read_on: day, minutes })))
      if (insertError) {
        setError(insertError.message)
        return
      }
      rememberLogged({
        minutes,
        names: chosenChildren.map((child) => child.first_name),
        before: Object.fromEntries(chosenChildren.map((child) => [child.student_id, child.minutes_read])),
      })
      navigate('/')
    } catch (caught) {
      console.error('Logging reading failed', caught)
      setError('Could not reach the server. Your minutes were not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const names = chosenChildren.map((child) => child.first_name)
  const ready = minutes !== null && minutes >= 1 && day !== null && chosenChildren.length > 0

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      {children.length > 1 && (
        <div className="stack">
          <span id="who" className="label">
            <strong>Who read?</strong>
          </span>
          <div className="chips" role="group" aria-labelledby="who">
            {children.map((child) => (
              <button
                key={child.student_id}
                type="button"
                className="chip"
                aria-pressed={chosen.includes(child.student_id)}
                onClick={() => toggle(child.student_id)}
              >
                {child.first_name}
              </button>
            ))}
          </div>
        </div>
      )}

      {days === null ? (
        <p className="message notice">These children are in read-a-thons with no day in common. Log them one at a time.</p>
      ) : (
        <div className="stack">
          <span id="when">
            <strong>When?</strong>
          </span>
          <div className="segmented" role="group" aria-labelledby="when">
            <button type="button" aria-pressed={shownWhen === 'today'} disabled={days.today === null} onClick={() => setWhen('today')}>
              Today
            </button>
            <button
              type="button"
              aria-pressed={shownWhen === 'yesterday'}
              disabled={days.yesterday === null}
              onClick={() => setWhen('yesterday')}
            >
              Yesterday
            </button>
            <button
              type="button"
              aria-pressed={shownWhen === 'other'}
              onClick={() => setWhen('other')}
            >
              Other day
            </button>
          </div>
          {shownWhen === 'other' && (
            <>
              <label htmlFor="other-day">Day</label>
              <input
                id="other-day"
                type="date"
                min={days.earliest}
                max={days.latest}
                value={shownOtherDay}
                onChange={(event) => setOtherDay(event.target.value)}
              />
            </>
          )}
          {day && <p className="hint">{formatDay(day)}</p>}
        </div>
      )}

      <div className="stack">
        <label htmlFor="minutes">How many minutes?</label>
        <div className="minutes">
          <button
            type="button"
            className="round"
            aria-label="5 fewer minutes"
            onClick={() => setMinutes(stepMinutes(minutes ?? 0, -1, cap))}
          >
            −
          </button>
          <div>
            <input
              key={tick}
              id="minutes"
              className="big-number tick"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={3}
              aria-describedby="minutes-unit"
              value={typed}
              onChange={(event) => setMinutesText(event.target.value)}
            />
            <span className="unit" id="minutes-unit">
              minutes
            </span>
          </div>
          <button
            type="button"
            className="round"
            aria-label="5 more minutes"
            onClick={() => setMinutes(stepMinutes(minutes ?? 0, 1, cap))}
          >
            +
          </button>
        </div>
        <div className="chips amounts" role="group" aria-label="Quick amounts">
          {QUICK_AMOUNTS.map((amount) => (
            <button key={amount} type="button" className="chip" aria-pressed={minutes === amount} onClick={() => setMinutes(amount)}>
              {amount}
            </button>
          ))}
        </div>
        {typed.trim() !== '' && minutes === null && <p className="hint">Enter a whole number of minutes.</p>}
      </div>

      {day &&
        chosenChildren.map((child) => {
          const logged = alreadyLogged(entries, child.student_id, day)
          return logged > 0 ? (
            <p key={child.student_id} className="hint">
              Already logged for {child.first_name} that day: {minutesText(logged)}.
            </p>
          ) : null
        })}

      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}

      <div className="action-bar">
        <button type="submit" className="gold" disabled={!ready || saving} aria-busy={saving}>
          {saving ? 'Saving…' : logButtonLabel(minutes, names)}
        </button>
      </div>
    </form>
  )
}
