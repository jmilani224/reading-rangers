import { useState, type FormEvent } from 'react'
import { timeZoneLabel } from '../../domain/schools.ts'
import { eventErrorMessage } from '../../domain/setup.ts'
import { getSupabase } from '../../lib/supabase.ts'
import type { School } from '../SchoolSetup.tsx'

// Step 1: the event (spec "Screens" 2.1). The events table checks every value (dates in order,
// goal and cap in range) and RLS allows only the school's admins to write it, so this form sends
// what was typed and shows the database's error.

export type EventRow = {
  id: string
  school_id: string
  name: string
  starts_on: string
  ends_on: string
  default_goal_minutes: number
  daily_cap_minutes: number
  roster_approved_at: string | null
  roster_approved_by: string | null
}

export default function EventForm({ school, event, onSaved }: { school: School; event: EventRow | null; onSaved: () => void }) {
  const [name, setName] = useState(event?.name ?? '')
  const [startsOn, setStartsOn] = useState(event?.starts_on ?? '')
  const [endsOn, setEndsOn] = useState(event?.ends_on ?? '')
  const [goal, setGoal] = useState(String(event?.default_goal_minutes ?? 600))
  const [cap, setCap] = useState(String(event?.daily_cap_minutes ?? 300))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    if (!startsOn || !endsOn) {
      setError('Choose a start date and an end date.')
      return
    }
    const fields = {
      name: name.trim(),
      starts_on: startsOn,
      ends_on: endsOn,
      default_goal_minutes: Number(goal),
      daily_cap_minutes: Number(cap),
    }
    if (!Number.isInteger(fields.default_goal_minutes) || !Number.isInteger(fields.daily_cap_minutes)) {
      setError('The goal and the daily limit must be whole numbers of minutes.')
      return
    }
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const supabase = getSupabase()
      const { data, error: saveError } = event
        ? await supabase.from('events').update(fields).eq('school_id', school.id).eq('id', event.id).select('id')
        : await supabase.from('events').insert({ ...fields, school_id: school.id }).select('id')
      if (saveError) {
        setError(eventErrorMessage(saveError.message))
        return
      }
      // RLS hides a row you may not change, so no row back means nothing was saved.
      if (data.length === 0) {
        setError('You no longer have access to this event. Reload the page.')
        return
      }
      setSaved(true)
      onSaved()
    } catch (caught) {
      console.error('Saving the event failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack card" onSubmit={onSubmit} noValidate aria-labelledby="event-heading">
      <h2 id="event-heading">1. The event</h2>
      <label htmlFor="event-name">Name</label>
      <input id="event-name" type="text" maxLength={200} placeholder="Read-a-thon 2027" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row">
        <span className="stack tight">
          <label htmlFor="event-start">First day</label>
          <input id="event-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </span>
        <span className="stack tight">
          <label htmlFor="event-end">Last day</label>
          <input id="event-end" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
        </span>
      </div>
      <p className="hint">Days follow the school’s time zone ({timeZoneLabel(school.timezone)}).</p>
      <label htmlFor="event-goal">Reading goal per student (minutes)</label>
      <input id="event-goal" type="number" inputMode="numeric" min={1} value={goal} onChange={(e) => setGoal(e.target.value)} />
      <label htmlFor="event-cap">Most minutes a student can log in one day</label>
      <input id="event-cap" type="number" inputMode="numeric" min={1} max={1440} value={cap} onChange={(e) => setCap(e.target.value)} />
      <button type="submit" className="primary" disabled={saving}>
        {saving ? 'Saving…' : event ? 'Save event' : 'Create event'}
      </button>
      {error && (
        <p role="alert" className="message error">
          Could not save the event: {error}
        </p>
      )}
      {saved && !error && (
        <p role="status" className="message notice">
          Saved.
        </p>
      )}
    </form>
  )
}
