import { describe, expect, it } from 'vitest'
import {
  describeRosterImport,
  gradeLabel,
  readStaffImportResult,
  eventErrorMessage,
  readRosterImportResult,
  signOffChecklist,
} from './setup.ts'

const okAnswer = {
  ok: true,
  dry_run: true,
  problems: [],
  classes_created: ['Mr. Lee', 'Ms. Rivera'],
  students_added: 12,
  students_unchanged: 0,
  grade_changes: 1,
  reactivated: 0,
  not_in_file: [{ student_id: 's1', first_name: 'Ada', last_name: 'L', class_name: 'Ms. Rivera' }],
  invites: 1,
  invite_emails: ['lee@example.org'],
  teacher_emails_skipped: [],
}

describe('readRosterImportResult', () => {
  it('reads a preview', () => {
    const result = readRosterImportResult(okAnswer)
    expect(result.ok && result.notInFile[0]).toEqual({ studentId: 's1', firstName: 'Ada', lastName: 'L', className: 'Ms. Rivera' })
    expect(result.dryRun).toBe(true)
  })

  it('reads problems', () => {
    expect(readRosterImportResult({ ok: false, dry_run: true, problems: [{ row: 3, message: 'Row 3 has no first name.' }] })).toEqual({
      ok: false,
      dryRun: true,
      problems: [{ row: 3, message: 'Row 3 has no first name.' }],
    })
  })

  it('throws on an answer it does not understand', () => {
    expect(() => readRosterImportResult(null)).toThrow(/does not understand/)
    expect(() => readRosterImportResult({ ...okAnswer, students_added: '12' })).toThrow()
    expect(() => readRosterImportResult({ ...okAnswer, not_in_file: [{ student_id: 1 }] })).toThrow()
  })
})

describe('describeRosterImport', () => {
  it('says what a preview will do, with plurals', () => {
    const result = readRosterImportResult(okAnswer)
    if (!result.ok) throw new Error('expected ok')
    expect(describeRosterImport(result)).toEqual([
      '2 new classes will be created: Mr. Lee, Ms. Rivera',
      '12 students will be added',
      '1 student’s grade will change',
      '1 teacher will be invited: lee@example.org',
    ])
  })

  it('says what an import did', () => {
    const result = readRosterImportResult({ ...okAnswer, dry_run: false, classes_created: [], students_added: 1, grade_changes: 0, invites: 0, students_unchanged: 3, reactivated: 2 })
    if (!result.ok) throw new Error('expected ok')
    expect(describeRosterImport(result)).toEqual([
      '1 student added',
      '2 students who had left are back',
      '3 students are already in the roster unchanged',
    ])
  })
})

describe('signOffChecklist', () => {
  it('passes a complete roster', () => {
    const items = signOffChecklist([
      { name: 'A', activeStudents: 20, teachers: 1, pendingInvites: 0 },
      { name: 'B', activeStudents: 1, teachers: 2, pendingInvites: 0 },
    ])
    expect(items.every((item) => item.ok)).toBe(true)
    expect(items[0].text).toBe('21 students in 2 classes')
  })

  it('names classes without a teacher or students', () => {
    const items = signOffChecklist([
      { name: 'A', activeStudents: 0, teachers: 0, pendingInvites: 1 },
      { name: 'B', activeStudents: 3, teachers: 1, pendingInvites: 0 },
    ])
    expect(items.map((item) => item.ok)).toEqual([true, false, false])
    expect(items[1].text).toBe('No teacher has signed in yet for: A (some are invited and have not signed in)')
    expect(items[2].text).toBe('Classes with no students: A')
  })

  it('fails everything for no classes', () => {
    const items = signOffChecklist([])
    expect(items.map((item) => item.ok)).toEqual([false, false, true])
  })
})

describe('eventErrorMessage', () => {
  it('translates the events checks and passes anything else through', () => {
    expect(eventErrorMessage('new row for relation "events" violates check constraint "events_check"')).toBe(
      'The last day must be on or after the first day.',
    )
    expect(eventErrorMessage('new row for relation "events" violates check constraint "events_daily_cap_minutes_check"')).toMatch(/1,440/)
    expect(eventErrorMessage('permission denied')).toBe('permission denied')
  })
})

describe('gradeLabel', () => {
  it('shows kindergarten as K', () => {
    expect(gradeLabel(0)).toBe('K')
    expect(gradeLabel(3)).toBe('3')
  })
})

describe('readStaffImportResult', () => {
  it('reads a preview and throws on a bad shape', () => {
    expect(readStaffImportResult({ ok: true, dry_run: false, invites: 2, emails: ['a@x.org', 'b@x.org'] })).toEqual({
      ok: true,
      dryRun: false,
      invites: 2,
      emails: ['a@x.org', 'b@x.org'],
    })
    expect(readStaffImportResult({ ok: false, dry_run: true, problems: [{ row: 2, message: 'Row 2 has no email.' }] })).toEqual({
      ok: false,
      dryRun: true,
      problems: [{ row: 2, message: 'Row 2 has no email.' }],
    })
    expect(() => readStaffImportResult({ ok: true, invites: 2 })).toThrow()
  })
})
