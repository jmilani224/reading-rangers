// Reading a roster or staff list that a school admin pastes or uploads (#13). Pure, so it can be
// unit-tested. This only turns a spreadsheet into rows; the database checks every row again and
// decides what to import (import_roster / import_staff_invites, CLAUDE.md rule 6).
//
// Privacy (rule 1): only the fields below ever leave the browser. Any other column (birthdate,
// student id, address, parent email) is dropped here and reported by name only, so the page can
// say "we ignored these columns".

/** One student row, as sent to `import_roster`. */
export type RosterRow = {
  /** The line in the file this row started on (line 1 is the header), so errors point at it. */
  row: number
  first_name: string
  last_name: string
  /** 0 (K) to 5 when recognised; otherwise the text as written, which the database rejects by row. */
  grade: number | string
  class_name: string
  teacher_email?: string
}

/** One person, as sent to `import_staff_invites`. */
export type StaffRow = {
  row: number
  email: string
  class_name?: string
  display_name?: string
}

export type ParseResult<Row> =
  | {
      ok: true
      rows: Row[]
      /** Which header each field was read from, for the preview ("First name ← Student First"). */
      columns: Record<string, string>
      /** Headers that were dropped and never sent. */
      ignored: string[]
      /** Plain-words notes the page should show, such as a name column that had to be split. */
      notices: string[]
    }
  | { ok: false; error: string }

// Upload-size guards only, so a huge file fails before it is sent. They match the limits that
// import_roster and import_staff_invites enforce (migration 20261215200000), which stay the rule.
/** The most rows the database accepts in one import (import_roster). */
export const MAX_ROSTER_ROWS = 2000
/** The most rows the database accepts in one staff list (import_staff_invites). */
export const MAX_STAFF_ROWS = 500

// ---------------------------------------------------------------------------------------------
// CSV / TSV
// ---------------------------------------------------------------------------------------------

type Record_ = { line: number; cells: string[] }

/** Thrown by parseDelimited for a file it cannot read safely; the message is for the admin. */
export class FileFormatError extends Error {}

/**
 * Splits delimited text into records, following RFC 4180: fields in double quotes may hold the
 * delimiter, line breaks and doubled quotes (""). Handles \r\n, \n and \r line ends and a leading
 * byte-order mark (Excel adds one). The delimiter is a comma, or a tab when the first line has
 * tabs and no commas (text pasted from a spreadsheet), or a semicolon (some European Excel).
 * Each record keeps the line it started on. A quote that is never closed throws
 * FileFormatError: guessing would pour the rest of the file, dropped columns included, into one
 * field.
 */
export function parseDelimited(text: string): Record_[] {
  const src = text.replace(/^﻿/, '')
  const delimiter = detectDelimiter(src)
  const records: Record_[] = []
  let cells: string[] = []
  let field = ''
  let inQuotes = false
  let line = 1
  let recordLine = 1
  let i = 0
  let quoteLine = 0

  const endField = () => {
    cells.push(field)
    field = ''
  }
  const endRecord = () => {
    endField()
    records.push({ line: recordLine, cells })
    cells = []
  }

  while (i < src.length) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      if (ch === '\r' || ch === '\n') {
        // A line break inside quotes is part of the field; count it as one line.
        field += '\n'
        line += 1
        i += ch === '\r' && src[i + 1] === '\n' ? 2 : 1
        continue
      }
      field += ch
      i += 1
      continue
    }
    // An opening quote may follow spaces (hand-edited files); the spaces are dropped.
    if (ch === '"' && field.trim() === '') {
      field = ''
      inQuotes = true
      quoteLine = line
      i += 1
      continue
    }
    if (ch === delimiter) {
      endField()
      i += 1
      continue
    }
    if (ch === '\r' || ch === '\n') {
      endRecord()
      i += ch === '\r' && src[i + 1] === '\n' ? 2 : 1
      line += 1
      recordLine = line
      continue
    }
    field += ch
    i += 1
  }
  if (inQuotes) {
    throw new FileFormatError(`Line ${quoteLine} has a quote mark (") that is never closed. Fix that line in the spreadsheet and save the file again.`)
  }
  if (field !== '' || cells.length > 0) endRecord()
  return records
}

function detectDelimiter(src: string): string {
  const firstLine = src.split(/\r\n|\n|\r/).find((l) => l.trim() !== '') ?? ''
  const count = (c: string) => firstLine.split(c).length - 1
  const commas = count(',')
  const tabs = count('\t')
  const semis = count(';')
  if (tabs > 0 && tabs >= commas) return '\t'
  if (semis > commas) return ';'
  return ','
}

// ---------------------------------------------------------------------------------------------
// Headers
// ---------------------------------------------------------------------------------------------

/** "Student First Name" → "studentfirstname". */
function headerKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '')
}

// In priority order: the first alias found among the headers wins.
const ROSTER_ALIASES = {
  first_name: ['firstname', 'studentfirstname', 'studentfirst', 'first', 'givenname', 'childfirstname',
    'fname', 'preferredfirstname'],
  last_name: ['lastname', 'studentlastname', 'studentlast', 'last', 'surname', 'familyname',
    'childlastname', 'lname'],
  full_name: ['studentname', 'name', 'fullname', 'childname', 'studentfullname'],
  grade: ['grade', 'gradelevel', 'gr', 'grd', 'studentgrade', 'currentgrade', 'gradelvl'],
  class_name: ['homeroom', 'homeroomteacher', 'class', 'classname', 'teacher', 'teachername',
    'classroom', 'classroomteacher', 'room', 'section', 'homeroomname'],
  teacher_email: ['teacheremail', 'teachersemail', 'homeroomteacheremail', 'teacheremailaddress',
    'classroomteacheremail'],
} as const

const STAFF_ALIASES = {
  email: ['email', 'emailaddress', 'teacheremail', 'staffemail', 'workemail', 'schoolemail', 'mail'],
  class_name: ['class', 'classname', 'homeroom', 'room', 'classroom', 'section'],
  display_name: ['name', 'displayname', 'teachername', 'teacher', 'fullname', 'staffname'],
} as const

function pickColumns<K extends string>(
  headers: string[],
  aliases: Record<K, readonly string[]>,
): Partial<Record<K, number>> {
  const keys = headers.map(headerKey)
  const used = new Set<number>()
  const picked: Partial<Record<K, number>> = {}
  for (const field of Object.keys(aliases) as K[]) {
    for (const alias of aliases[field]) {
      const at = keys.findIndex((k, i) => k === alias && !used.has(i))
      if (at >= 0) {
        picked[field] = at
        used.add(at)
        break
      }
    }
  }
  return picked
}

// ---------------------------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------------------------

// The same spaces the database tidies (private.tidy): Unicode white space, no-break, figure and
// narrow no-break spaces, and the byte-order mark.
const SPACES = /[\s   ﻿]+/g

/** Trims and turns runs of spaces into one space. */
export function tidy(value: string | undefined): string {
  return (value ?? '').replace(SPACES, ' ').trim()
}

const GRADE_WORDS: Record<string, number> = {
  k: 0, kg: 0, kn: 0, kdg: 0, kinder: 0, kindergarten: 0, kindergartener: 0,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
  '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5,
}

/**
 * K to 5 as 0 to 5: "K", "KG", "Kindergarten", "0", "00", "1", "01", "1st", "First", "Grade 3",
 * "Gr. 3", "G3". Anything else (6, PK, TK, blank) returns null; the row is still sent with the
 * text as written so the database reports it by row.
 */
export function normalizeGrade(raw: string): number | null {
  let s = tidy(raw).toLowerCase().replace(/\./g, '')
  s = s.replace(/^(grade|grd|gr|g)\s*/, '').replace(/\s*grade$/, '').trim()
  if (Object.hasOwn(GRADE_WORDS, s)) return GRADE_WORDS[s]
  if (/^0*[0-5]$/.test(s)) return Number(s)
  return null
}

/**
 * One "name" column: "Lovelace, Ada" splits at the comma; "Ada Lovelace" splits at the last space
 * (so "Mary Ann Smith" becomes "Mary Ann" + "Smith"). Returns null when there is only one word.
 */
export function splitFullName(raw: string): { first: string; last: string } | null {
  const s = tidy(raw)
  const comma = s.indexOf(',')
  if (comma >= 0) {
    const last = tidy(s.slice(0, comma))
    const first = tidy(s.slice(comma + 1))
    return first && last ? { first, last } : null
  }
  const space = s.lastIndexOf(' ')
  if (space <= 0) return null
  return { first: s.slice(0, space), last: s.slice(space + 1) }
}

// ---------------------------------------------------------------------------------------------
// Roster and staff files
// ---------------------------------------------------------------------------------------------

function isBlank(cells: string[]): boolean {
  return cells.every((c) => tidy(c) === '')
}

/** Cells after dropping trailing empty ones (spreadsheets often pad rows with commas). */
function usedLength(cells: string[]): number {
  let n = cells.length
  while (n > 0 && tidy(cells[n - 1]) === '') n -= 1
  return n
}

/**
 * Reads the file into a header and body, skipping blank lines. A row with more cells than the
 * header (an unquoted comma, such as "Lovelace, Jr.") is refused with its line number, because
 * every column after it would shift and a dropped value could land in a kept one.
 */
function readTable(text: string): { header: Record_; body: Record_[] } | { error: string } {
  let records: Record_[]
  try {
    records = parseDelimited(text).filter((r) => !isBlank(r.cells))
  } catch (caught) {
    if (caught instanceof FileFormatError) return { error: caught.message }
    throw caught
  }
  if (records.length === 0) return { error: 'The file is empty.' }
  const [header, ...body] = records
  const width = usedLength(header.cells)
  const long = body.filter((r) => usedLength(r.cells) > width).map((r) => r.line)
  if (long.length > 0) {
    const shown = long.slice(0, 5).join(', ') + (long.length > 5 ? ` and ${long.length - 5} more` : '')
    return {
      error: `Some rows have more columns than the first row (line${long.length > 1 ? 's' : ''} ${shown}). This usually means a name or class has a comma in it. Put quotes around that value, or save the file again from the spreadsheet.`,
    }
  }
  return { header, body }
}

function ignoredHeaders(headers: string[], used: (number | undefined)[]): string[] {
  const keep = new Set(used.filter((i): i is number => i !== undefined))
  return headers.map((h, i) => (keep.has(i) ? null : tidy(h) || `Column ${i + 1}`))
    .filter((h): h is string => h !== null)
}

/** Reads a student roster. See RosterRow for what each row carries. */
export function parseRoster(text: string): ParseResult<RosterRow> {
  const table = readTable(text)
  if ('error' in table) return { ok: false, error: table.error }
  const { header, body } = table
  const headers = header.cells
  const col = pickColumns(headers, ROSTER_ALIASES)
  const useFullName = col.first_name === undefined || col.last_name === undefined

  const missing: string[] = []
  if (useFullName && col.full_name === undefined) {
    if (col.first_name === undefined && col.last_name === undefined) missing.push('first and last name')
    else missing.push(col.first_name === undefined ? 'first name' : 'last name')
  }
  if (col.grade === undefined) missing.push('grade')
  if (col.class_name === undefined) missing.push('class or teacher')
  if (missing.length > 0) {
    return {
      ok: false,
      error: `We could not find a column for ${missing.join(', ')}. The first row of the file should name its columns, for example: First Name, Last Name, Grade, Teacher.`,
    }
  }
  if (body.length === 0) return { ok: false, error: 'The file has column names but no students.' }
  if (body.length > MAX_ROSTER_ROWS) {
    return { ok: false, error: `A roster can have at most ${MAX_ROSTER_ROWS.toLocaleString('en-US')} students. This file has ${body.length.toLocaleString('en-US')}.` }
  }

  const notices: string[] = []
  const rows: RosterRow[] = body.map((r) => {
    const cell = (i: number | undefined) => (i === undefined ? '' : tidy(r.cells[i]))
    let first = cell(col.first_name)
    let last = cell(col.last_name)
    if (useFullName) {
      const split = splitFullName(cell(col.full_name))
      first = split?.first ?? cell(col.full_name)
      last = split?.last ?? ''
    }
    const gradeText = cell(col.grade)
    const grade = normalizeGrade(gradeText)
    const row: RosterRow = {
      row: r.line,
      first_name: first,
      last_name: last,
      grade: grade ?? gradeText,
      class_name: cell(col.class_name),
    }
    const email = cell(col.teacher_email)
    if (email) row.teacher_email = email
    return row
  })

  if (useFullName) {
    notices.push(`Names were read from the "${tidy(headers[col.full_name!])}" column and split into first and last name. Check a few in the preview.`)
  }

  const columns: Record<string, string> = {}
  const label = (i: number | undefined) => (i === undefined ? undefined : tidy(headers[i]))
  if (useFullName) columns['Name'] = label(col.full_name)!
  else {
    columns['First name'] = label(col.first_name)!
    columns['Last name'] = label(col.last_name)!
  }
  columns['Grade'] = label(col.grade)!
  columns['Class'] = label(col.class_name)!
  if (col.teacher_email !== undefined) columns['Teacher email'] = label(col.teacher_email)!

  const used = useFullName
    ? [col.full_name, col.grade, col.class_name, col.teacher_email]
    : [col.first_name, col.last_name, col.grade, col.class_name, col.teacher_email]
  return { ok: true, rows, columns, ignored: ignoredHeaders(headers, used), notices }
}

/** Reads a staff list: email (required), class and name (optional). */
export function parseStaff(text: string): ParseResult<StaffRow> {
  const table = readTable(text)
  if ('error' in table) return { ok: false, error: table.error }
  const { header, body } = table
  const headers = header.cells
  const col = pickColumns(headers, STAFF_ALIASES)
  if (col.email === undefined) {
    return { ok: false, error: 'We could not find an email column. The first row of the file should name its columns, for example: Email, Class, Name.' }
  }
  if (body.length === 0) return { ok: false, error: 'The file has column names but no one in it.' }
  if (body.length > MAX_STAFF_ROWS) {
    return { ok: false, error: `A staff list can have at most ${MAX_STAFF_ROWS} people. This file has ${body.length}.` }
  }
  const rows: StaffRow[] = body.map((r) => {
    const cell = (i: number | undefined) => (i === undefined ? '' : tidy(r.cells[i]))
    const row: StaffRow = { row: r.line, email: cell(col.email) }
    if (cell(col.class_name)) row.class_name = cell(col.class_name)
    if (cell(col.display_name)) row.display_name = cell(col.display_name)
    return row
  })
  const columns: Record<string, string> = { Email: tidy(headers[col.email]) }
  if (col.class_name !== undefined) columns['Class'] = tidy(headers[col.class_name])
  if (col.display_name !== undefined) columns['Name'] = tidy(headers[col.display_name])
  return {
    ok: true,
    rows,
    columns,
    ignored: ignoredHeaders(headers, [col.email, col.class_name, col.display_name]),
    notices: [],
  }
}
