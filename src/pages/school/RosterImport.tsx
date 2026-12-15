import { useState, type ChangeEvent } from 'react'
import { parseRoster, type ParseResult, type RosterRow } from '../../domain/roster.ts'
import { describeRosterImport, readRosterImportResult, type RosterImportResult } from '../../domain/setup.ts'
import { getSupabase } from '../../lib/supabase.ts'
import type { EventRow } from './EventForm.tsx'

// Step 2: the roster (spec "Screens" 2.2). The file never leaves the browser: it is read here
// (src/domain/roster.ts), and only the five allowed fields per row are sent to import_roster.
// The preview is the database's own dry run, so what the admin approves is exactly what the
// import will do; the real import checks everything again.

const SHOWN_PROBLEMS = 50

type Step =
  | { status: 'empty' }
  | { status: 'parse-error'; message: string }
  | { status: 'checking'; parsed: Extract<ParseResult<RosterRow>, { ok: true }> }
  | { status: 'preview'; parsed: Extract<ParseResult<RosterRow>, { ok: true }>; result: RosterImportResult }
  | { status: 'importing'; parsed: Extract<ParseResult<RosterRow>, { ok: true }>; result: RosterImportResult }
  | { status: 'done'; result: Extract<RosterImportResult, { ok: true }> }
  | { status: 'server-error'; message: string }

export default function RosterImport({ event, onImported }: { event: EventRow; onImported: () => void }) {
  const [step, setStep] = useState<Step>({ status: 'empty' })
  const [pasted, setPasted] = useState('')
  const [fileKey, setFileKey] = useState(0)

  async function check(text: string) {
    const parsed = parseRoster(text)
    if (!parsed.ok) {
      setStep({ status: 'parse-error', message: parsed.error })
      return
    }
    setStep({ status: 'checking', parsed })
    try {
      const result = await runImport(event.id, parsed.rows, true)
      setStep({ status: 'preview', parsed, result })
    } catch (caught) {
      console.error('Roster preview failed', caught)
      setStep({ status: 'server-error', message: caught instanceof Error ? caught.message : String(caught) })
    }
  }

  async function onFile(changeEvent: ChangeEvent<HTMLInputElement>) {
    const input = changeEvent.target
    const file = input.files?.[0]
    if (!file) return
    // Clear the choice so picking the same (now fixed) file again fires another change.
    input.value = ''
    try {
      await check(await file.text())
    } catch (caught) {
      console.error('Reading the roster file failed', caught)
      setStep({ status: 'parse-error', message: 'The file could not be read. Save it as CSV and choose it again.' })
    }
  }

  async function onImport() {
    if (step.status !== 'preview') return
    const { parsed } = step
    setStep({ status: 'importing', parsed, result: step.result })
    try {
      const result = await runImport(event.id, parsed.rows, false)
      if (result.ok) {
        setStep({ status: 'done', result })
        setPasted('')
        setFileKey((n) => n + 1)
        onImported()
      } else {
        // The roster changed between the preview and now (another admin, say): show the new problems.
        setStep({ status: 'preview', parsed, result })
      }
    } catch (caught) {
      console.error('Roster import failed', caught)
      setStep({ status: 'server-error', message: caught instanceof Error ? caught.message : String(caught) })
    }
  }

  const busy = step.status === 'checking' || step.status === 'importing'
  return (
    <section className="card stack" aria-labelledby="roster-heading">
      <h2 id="roster-heading">2. The roster</h2>
      <p className="hint">
        Use a spreadsheet saved as CSV with first name, last name, grade and teacher (or class). A teacher email column
        is optional. Other columns are ignored and never leave this computer. Importing again adds and updates students;
        it never deletes anyone.
      </p>
      <label htmlFor="roster-file">Choose a CSV file</label>
      <input key={fileKey} id="roster-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" disabled={busy} onChange={onFile} />
      <label htmlFor="roster-paste">Or paste it here</label>
      <textarea id="roster-paste" rows={5} value={pasted} disabled={busy} onChange={(e) => setPasted(e.target.value)} />
      <button type="button" className="secondary" disabled={busy || pasted.trim() === ''} onClick={() => void check(pasted)}>
        Check pasted roster
      </button>

      {step.status === 'parse-error' && (
        <p role="alert" className="message error">
          {step.message}
        </p>
      )}
      {step.status === 'server-error' && (
        <p role="alert" className="message error">
          The roster could not be checked: {step.message}
        </p>
      )}
      {step.status === 'checking' && <p role="status">Checking {step.parsed.rows.length.toLocaleString('en-US')} rows…</p>}
      {(step.status === 'preview' || step.status === 'importing') && (
        <Preview parsed={step.parsed} result={step.result} importing={step.status === 'importing'} onImport={onImport} />
      )}
      {step.status === 'done' && (
        <div role="status" className="message notice">
          <p>Roster imported.</p>
          <ul>
            {describeRosterImport(step.result).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {step.status === 'done' && <NotInFile schoolId={event.school_id} result={step.result} onChanged={onImported} />}
    </section>
  )
}

async function runImport(eventId: string, rows: RosterRow[], dryRun: boolean): Promise<RosterImportResult> {
  const { data, error } = await getSupabase().rpc('import_roster', { p_event: eventId, p_rows: rows, p_dry_run: dryRun })
  if (error) throw new Error(error.message)
  return readRosterImportResult(data)
}

function Preview({
  parsed,
  result,
  importing,
  onImport,
}: {
  parsed: Extract<ParseResult<RosterRow>, { ok: true }>
  result: RosterImportResult
  importing: boolean
  onImport: () => void
}) {
  return (
    <div className="stack">
      <h3>What we found</h3>
      <ul>
        {Object.entries(parsed.columns).map(([field, header]) => (
          <li key={field}>
            {field}: from the “{header}” column
          </li>
        ))}
        {parsed.ignored.length > 0 && <li>Ignored (not sent): {parsed.ignored.join(', ')}</li>}
      </ul>
      {parsed.notices.map((notice) => (
        <p key={notice} className="message notice">
          {notice}
        </p>
      ))}
      {result.ok ? (
        <>
          <h3>If you import</h3>
          <ul>
            {describeRosterImport(result).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {result.teacherEmailsSkipped.length > 0 && (
            <p className="hint">
              Teacher emails for classes that already exist are not invited again. Invite them in the staff step:{' '}
              {result.teacherEmailsSkipped.map((item) => `${item.email} (${item.className})`).join(', ')}
            </p>
          )}
          {result.notInFile.length > 0 && (
            <p className="hint">
              {result.notInFile.length.toLocaleString('en-US')} students already in the roster are not in this file. They
              stay; after importing you can mark any who left.
            </p>
          )}
          <button type="button" className="primary" disabled={importing} onClick={onImport}>
            {importing ? 'Importing…' : 'Import roster'}
          </button>
        </>
      ) : (
        <div role="alert" className="message error">
          <p>
            Nothing was imported. Fix {result.problems.length === 1 ? 'this row' : `these ${result.problems.length.toLocaleString('en-US')} rows`} in
            the file, then choose it again:
          </p>
          <ul>
            {result.problems.slice(0, SHOWN_PROBLEMS).map((problem) => (
              <li key={`${problem.row}:${problem.message}`}>{problem.message}</li>
            ))}
          </ul>
          {result.problems.length > SHOWN_PROBLEMS && (
            <p>…and {(result.problems.length - SHOWN_PROBLEMS).toLocaleString('en-US')} more.</p>
          )}
        </div>
      )}
    </div>
  )
}

// Students the roster had but the file did not. Re-importing never deletes (A21); the admin
// chooses who has left. RLS lets only the school's admins update students.
function NotInFile({
  schoolId,
  result,
  onChanged,
}: {
  schoolId: string
  result: Extract<RosterImportResult, { ok: true }>
  onChanged: () => void
}) {
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [marked, setMarked] = useState<Set<string>>(new Set())
  const left = result.notInFile.filter((student) => !marked.has(student.studentId))
  if (left.length === 0) return null

  async function onMarkLeft() {
    const ids = [...chosen]
    setSaving(true)
    setError(null)
    try {
      const { data, error: updateError } = await getSupabase()
        .from('students')
        .update({ active: false })
        .eq('school_id', schoolId)
        .in('id', ids)
        .select('id')
      if (updateError) {
        setError(updateError.message)
        return
      }
      const done = new Set(data.map((row) => row.id))
      setMarked((before) => new Set([...before, ...done]))
      setChosen(new Set())
      onChanged()
      if (done.size !== ids.length) setError('Some students could not be marked as left. Reload the page and try again.')
    } catch (caught) {
      console.error('Marking students as left failed', caught)
      setError('Could not reach the server. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <fieldset className="stack">
      <legend>Not in this file: did any of them leave?</legend>
      <p className="hint">Students marked as left keep their minutes but drop off class lists. Importing a file that lists them again brings them back.</p>
      {left.map((student) => (
        <label key={student.studentId} className="check">
          <input
            type="checkbox"
            checked={chosen.has(student.studentId)}
            onChange={(e) =>
              setChosen((before) => {
                const next = new Set(before)
                if (e.target.checked) next.add(student.studentId)
                else next.delete(student.studentId)
                return next
              })
            }
          />
          {student.firstName} {student.lastName} · {student.className}
        </label>
      ))}
      <button type="button" className="secondary" disabled={saving || chosen.size === 0} onClick={onMarkLeft}>
        {saving ? 'Saving…' : `Mark ${chosen.size === 1 ? '1 student' : `${chosen.size} students`} as left`}
      </button>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
    </fieldset>
  )
}
