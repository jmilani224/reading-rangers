import { useState } from 'react'
import { signOffChecklist, type ClassSummary } from '../../domain/setup.ts'
import { getSupabase } from '../../lib/supabase.ts'
import type { EventRow } from './EventForm.tsx'

// Step 3: sign-off (spec "Screens" 2.5, A22). Until the roster is approved, class codes do not
// work (#6). approve_roster checks the caller and refuses an event with no active students; the
// checklist is advice for the admin.

export default function SignOff({
  event,
  timeZone,
  approvedBy,
  classes,
  onChanged,
}: {
  event: EventRow
  timeZone: string
  approvedBy: string | null
  classes: ClassSummary[]
  onChanged: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const items = signOffChecklist(classes)
  const approved = event.roster_approved_at !== null

  async function setApproved(value: boolean) {
    setSaving(true)
    setError(null)
    try {
      const { error: rpcError } = await getSupabase().rpc('approve_roster', { p_event: event.id, p_approved: value })
      if (rpcError) {
        setError(rpcError.message)
        return
      }
      onChanged()
    } catch (caught) {
      console.error('Changing the roster sign-off failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card stack" aria-labelledby="signoff-heading">
      <h2 id="signoff-heading">3. Sign off the roster</h2>
      <ul className="plain">
        {items.map((item) => (
          <li key={item.key} className={item.ok ? 'check-ok' : 'check-no'}>
            <span className="visually-hidden">{item.ok ? 'Done: ' : 'To do: '}</span>
            {item.text}
          </li>
        ))}
      </ul>
      {approved ? (
        <>
          <p role="status" className="message notice">
            Roster approved by {approvedBy ?? 'an admin'} on{' '}
            {new Date(event.roster_approved_at!).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone })}.
            Families can use class codes. You can still add, fix or mark students as left.
          </p>
          <button type="button" className="secondary" disabled={saving} onClick={() => void setApproved(false)}>
            {saving ? 'Saving…' : 'Reopen the roster'}
          </button>
          <p className="hint">Reopening stops new families from joining with class codes until you approve again.</p>
        </>
      ) : (
        <>
          <p className="hint">Approving lets families join with class codes. Check the list above first.</p>
          <button type="button" className="primary" disabled={saving} onClick={() => void setApproved(true)}>
            {saving ? 'Saving…' : 'Approve roster'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </section>
  )
}
