// Display helpers for school setup (#13). Pure. The database decides what is imported and whether
// a roster may be signed off (import_roster, approve_roster); these only turn its answers and the
// rows it returned into words and checklists for the page (CLAUDE.md rule 6).

/** "K" for kindergarten, otherwise the number. */
export function gradeLabel(grade: number): string {
  return grade === 0 ? 'K' : String(grade)
}

/** Grades a class or student can have, as the database allows (0 to 5). */
export const GRADES = [0, 1, 2, 3, 4, 5] as const

export type ImportProblem = { row: number; message: string }

export type RosterImportResult =
  | { ok: false; dryRun: boolean; problems: ImportProblem[] }
  | {
      ok: true
      dryRun: boolean
      classesCreated: string[]
      studentsAdded: number
      studentsUnchanged: number
      gradeChanges: number
      reactivated: number
      notInFile: { studentId: string; firstName: string; lastName: string; className: string }[]
      invites: number
      inviteEmails: string[]
      teacherEmailsSkipped: { className: string; email: string }[]
    }

export type StaffImportResult =
  | { ok: false; dryRun: boolean; problems: ImportProblem[] }
  | { ok: true; dryRun: boolean; invites: number; emails: string[] }

type Json = unknown

function isObject(value: Json): value is Record<string, Json> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bad(): never {
  throw new Error('The server sent an answer this page does not understand. Reload the page and try again.')
}

function num(value: Json): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : bad()
}

function str(value: Json): string {
  return typeof value === 'string' ? value : bad()
}

function list<T>(value: Json, read: (item: Json) => T): T[] {
  return Array.isArray(value) ? value.map(read) : bad()
}

function problems(value: Json): ImportProblem[] {
  return list(value, (item) => (isObject(item) ? { row: num(item.row), message: str(item.message) } : bad()))
}

/** Reads import_roster's JSON answer. Throws (loudly, rule 10) if it is not the expected shape. */
export function readRosterImportResult(value: Json): RosterImportResult {
  if (!isObject(value) || typeof value.ok !== 'boolean') bad()
  const dryRun = value.dry_run === true
  if (!value.ok) return { ok: false, dryRun, problems: problems(value.problems) }
  return {
    ok: true,
    dryRun,
    classesCreated: list(value.classes_created, str),
    studentsAdded: num(value.students_added),
    studentsUnchanged: num(value.students_unchanged),
    gradeChanges: num(value.grade_changes),
    reactivated: num(value.reactivated),
    notInFile: list(value.not_in_file, (item) =>
      isObject(item)
        ? {
            studentId: str(item.student_id),
            firstName: str(item.first_name),
            lastName: str(item.last_name),
            className: str(item.class_name),
          }
        : bad(),
    ),
    invites: num(value.invites),
    inviteEmails: list(value.invite_emails, str),
    teacherEmailsSkipped: list(value.teacher_emails_skipped, (item) =>
      isObject(item) ? { className: str(item.class_name), email: str(item.email) } : bad(),
    ),
  }
}

/** Reads import_staff_invites's JSON answer. */
export function readStaffImportResult(value: Json): StaffImportResult {
  if (!isObject(value) || typeof value.ok !== 'boolean') bad()
  const dryRun = value.dry_run === true
  if (!value.ok) return { ok: false, dryRun, problems: problems(value.problems) }
  return { ok: true, dryRun, invites: num(value.invites), emails: list(value.emails, str) }
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
}

/** The preview or result of a roster import as short lines, such as "12 students added". */
export function describeRosterImport(result: Extract<RosterImportResult, { ok: true }>): string[] {
  const will = result.dryRun
  const lines: string[] = []
  const created = result.classesCreated.length
  if (created > 0) {
    lines.push(`${plural(created, 'new class', 'new classes')}${will ? ' will be created' : ' created'}: ${result.classesCreated.join(', ')}`)
  }
  lines.push(`${plural(result.studentsAdded, 'student', 'students')}${will ? ' will be added' : ' added'}`)
  if (result.gradeChanges > 0) {
    lines.push(`${plural(result.gradeChanges, 'student’s grade', 'students’ grades')}${will ? ' will change' : ' changed'}`)
  }
  if (result.reactivated > 0) {
    lines.push(`${plural(result.reactivated, 'student who had left is', 'students who had left are')}${will ? ' coming back' : ' back'}`)
  }
  if (result.studentsUnchanged > 0) {
    lines.push(`${plural(result.studentsUnchanged, 'student is', 'students are')} already in the roster unchanged`)
  }
  if (result.invites > 0) {
    lines.push(`${plural(result.invites, 'teacher', 'teachers')}${will ? ' will be invited' : ' invited'}: ${result.inviteEmails.join(', ')}`)
  }
  return lines
}

export type ClassSummary = { name: string; activeStudents: number; teachers: number; pendingInvites: number }

export type CheckItem = { key: string; ok: boolean; text: string }

/**
 * The sign-off checklist (spec "Screens" 2.5). Advice only: approve_roster itself refuses an
 * event with no active students; the other items are for the admin to judge.
 */
export function signOffChecklist(classes: ClassSummary[]): CheckItem[] {
  const noTeacher = classes.filter((c) => c.teachers === 0)
  const empty = classes.filter((c) => c.activeStudents === 0)
  const students = classes.reduce((sum, c) => sum + c.activeStudents, 0)
  const names = (items: ClassSummary[]) => items.map((c) => c.name).join(', ')
  return [
    {
      key: 'students',
      ok: students > 0,
      text: students > 0 ? `${plural(students, 'student', 'students')} in ${plural(classes.length, 'class', 'classes')}` : 'No students yet. Import the roster first.',
    },
    {
      key: 'teachers',
      ok: classes.length > 0 && noTeacher.length === 0,
      text:
        classes.length === 0
          ? 'No classes yet.'
          : noTeacher.length === 0
            ? 'Every class has a teacher'
            : `No teacher has signed in yet for: ${names(noTeacher)}${noTeacher.some((c) => c.pendingInvites > 0) ? ' (some are invited and have not signed in)' : ''}`,
    },
    {
      key: 'empty',
      ok: empty.length === 0,
      text: empty.length === 0 ? 'No empty classes' : `Classes with no students: ${names(empty)}`,
    },
  ]
}

// The events table's check constraints (#4 migration) by the names Postgres gives them, in plain
// words. The rules stay in the database; this only translates its refusal.
const EVENT_CHECKS: [string, string][] = [
  ['events_check', 'The last day must be on or after the first day.'],
  ['events_name_check', 'Give the event a name (up to 200 characters).'],
  ['events_default_goal_minutes_check', 'The reading goal must be between 1 and 100,000 minutes.'],
  ['events_daily_cap_minutes_check', 'The daily limit must be between 1 and 1,440 minutes (24 hours).'],
]

/** A database error from saving an event, in plain words when it is a known check. */
export function eventErrorMessage(message: string): string {
  const match = EVENT_CHECKS.find(([name]) => message.includes(`"${name}"`))
  return match ? match[1] : message
}
