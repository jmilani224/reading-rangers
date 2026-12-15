import { describe, expect, it } from 'vitest'
import {
  MAX_ROSTER_ROWS,
  normalizeGrade,
  parseDelimited,
  parseRoster,
  parseStaff,
  splitFullName,
  tidy,
} from './roster.ts'

describe('parseDelimited', () => {
  it('reads quoted fields with commas, doubled quotes and line breaks', () => {
    const recs = parseDelimited('a,b,c\n"Smith, Jr.","say ""hi""","two\nlines"\nx,y,z\n')
    expect(recs.map((r) => r.cells)).toEqual([
      ['a', 'b', 'c'],
      ['Smith, Jr.', 'say "hi"', 'two\nlines'],
      ['x', 'y', 'z'],
    ])
    // The record after a two-line field starts on line 4.
    expect(recs.map((r) => r.line)).toEqual([1, 2, 4])
  })

  it('handles Windows and old Mac line ends and a byte-order mark', () => {
    expect(parseDelimited('﻿a,b\r\n1,2\r3,4').map((r) => r.cells)).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ])
  })

  it('reads tab-separated text pasted from a spreadsheet', () => {
    expect(parseDelimited('First\tLast\nAda\tLovelace, the first').map((r) => r.cells)).toEqual([
      ['First', 'Last'],
      ['Ada', 'Lovelace, the first'],
    ])
  })

  it('reads semicolon-separated files', () => {
    expect(parseDelimited('a;b\n1;2').map((r) => r.cells)).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('refuses a quote that is never closed, naming its line', () => {
    expect(() => parseDelimited('a,b\n1,"open\n2,3')).toThrow(/Line 2 .*never closed/)
  })

  it('allows spaces before an opening quote', () => {
    expect(parseDelimited('a, "b,c"').map((r) => r.cells)).toEqual([['a', 'b,c']])
  })

  it('guesses the delimiter from the first line with text on it', () => {
    expect(parseDelimited('\nFirst\tLast\nAda\tL').map((r) => r.cells)).toEqual([
      [''],
      ['First', 'Last'],
      ['Ada', 'L'],
    ])
  })

  it('keeps empty fields', () => {
    expect(parseDelimited('a,,c\n,,').map((r) => r.cells)).toEqual([
      ['a', '', 'c'],
      ['', '', ''],
    ])
  })
})

describe('normalizeGrade', () => {
  it.each([
    ['K', 0], ['k', 0], ['KG', 0], ['Kindergarten', 0], ['Kinder', 0], ['0', 0], ['00', 0],
    ['1', 1], ['01', 1], ['1st', 1], ['First', 1], ['2nd', 2], ['3rd', 3], ['Grade 3', 3],
    ['Gr. 4', 4], ['Grd 3', 3], ['G5', 5], ['5th Grade', 5], [' 2 ', 2], ['Fifth', 5],
  ])('reads %s as %i', (raw, grade) => {
    expect(normalizeGrade(raw)).toBe(grade)
  })

  it.each(['6', 'PK', 'TK', 'Pre-K', '', '12', '-1', '1.5', 'sixth', 'constructor', 'toString'])('rejects %j', (raw) => {
    expect(normalizeGrade(raw)).toBeNull()
  })
})

describe('splitFullName', () => {
  it('splits "Last, First" at the comma', () => {
    expect(splitFullName('Lovelace, Ada')).toEqual({ first: 'Ada', last: 'Lovelace' })
  })
  it('splits "First Last" at the last space', () => {
    expect(splitFullName('Mary Ann Smith')).toEqual({ first: 'Mary Ann', last: 'Smith' })
  })
  it('gives up on one word', () => {
    expect(splitFullName('Cher')).toBeNull()
    expect(splitFullName(', Ada')).toBeNull()
  })
})

describe('tidy', () => {
  it('trims and collapses the same spaces the database does', () => {
    expect(tidy('  Ada    Lovelace﻿ ')).toBe('Ada Lovelace')
    expect(tidy(undefined)).toBe('')
  })
})

describe('parseRoster', () => {
  it('reads a typical school export and drops every other column', () => {
    const csv = [
      'Student ID,Student First,Student Last,Birthdate,Grade Level,Homeroom Teacher,Parent Email',
      '1001,Ada,Lovelace,2018-12-10,K,Ms. Rivera,parent@home.test',
      '1002,"José","O\'Neil-Smith",2017-01-02,1st,Ms. Rivera,other@home.test',
    ].join('\n')
    const result = parseRoster(csv)
    expect(result).toEqual({
      ok: true,
      rows: [
        { row: 2, first_name: 'Ada', last_name: 'Lovelace', grade: 0, class_name: 'Ms. Rivera' },
        { row: 3, first_name: 'José', last_name: "O'Neil-Smith", grade: 1, class_name: 'Ms. Rivera' },
      ],
      columns: {
        'First name': 'Student First',
        'Last name': 'Student Last',
        Grade: 'Grade Level',
        Class: 'Homeroom Teacher',
      },
      ignored: ['Student ID', 'Birthdate', 'Parent Email'],
      notices: [],
    })
  })

  it('never puts a dropped column into a row', () => {
    const result = parseRoster('First Name,Last Name,Grade,Teacher,Birthdate,Address\nAda,L,1,T,2018-01-01,1 Main St')
    if (!result.ok) throw new Error(result.error)
    const sent = JSON.stringify(result.rows)
    expect(sent).not.toContain('2018-01-01')
    expect(sent).not.toContain('Main St')
  })

  it('keeps a teacher email column, and only a teacher one', () => {
    const result = parseRoster('First,Last,Grade,Teacher,Teacher Email,Email\nAda,L,2,Ms. R,r@school.test,parent@home.test')
    if (!result.ok) throw new Error(result.error)
    expect(result.rows[0].teacher_email).toBe('r@school.test')
    expect(result.ignored).toEqual(['Email'])
  })

  it('splits a single name column and says so', () => {
    const result = parseRoster('Student Name,Grade,Class\n"Lovelace, Ada",K,Room 4\nGrace Hopper,2,Room 4')
    if (!result.ok) throw new Error(result.error)
    expect(result.rows.map((r) => [r.first_name, r.last_name])).toEqual([
      ['Ada', 'Lovelace'],
      ['Grace', 'Hopper'],
    ])
    expect(result.notices).toHaveLength(1)
  })

  it('sends a grade it cannot read as written, so the database reports that row', () => {
    const result = parseRoster('First,Last,Grade,Teacher\nAda,L,PK,T')
    if (!result.ok) throw new Error(result.error)
    expect(result.rows[0].grade).toBe('PK')
  })

  it('skips blank lines and keeps file line numbers', () => {
    const result = parseRoster('First,Last,Grade,Teacher\n\nAda,L,1,T\n , , , \nGrace,H,2,T\n')
    if (!result.ok) throw new Error(result.error)
    expect(result.rows.map((r) => r.row)).toEqual([3, 5])
  })

  it('tidies spaces in every field', () => {
    const result = parseRoster('First,Last,Grade,Teacher\n  Ada  , Love lace ,1,  Ms.   Rivera ')
    if (!result.ok) throw new Error(result.error)
    expect(result.rows[0]).toMatchObject({ first_name: 'Ada', last_name: 'Love lace', class_name: 'Ms. Rivera' })
  })

  it('does not send the rest of the file when a quote is never closed', () => {
    const result = parseRoster('First,Last,Grade,Teacher,Birthdate\nAda,Lovelace,1,"Ms. R,2018-01-01\nGrace,Hopper,2,Mr. T,2017-05-05')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('Line 2')
  })

  it('refuses rows with more columns than the header, naming their lines', () => {
    const result = parseRoster('First,Last,Grade,Teacher,Birthdate\nAda,Lovelace, Jr.,1,T,2018-01-01\nGrace,H,2,T,2017-01-01,,')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('line 2)')
  })

  it('never reads a student number as a name', () => {
    const result = parseRoster('Student #,Pupil Name,Grade,Teacher\n4411,Ada Lovelace,1,T')
    expect(result.ok).toBe(false)
  })

  it('names the one name column that is missing', () => {
    const result = parseRoster('First Name,Grade,Teacher\nAda,1,T')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('for last name')
  })

  it('names the columns it could not find', () => {
    const result = parseRoster('Name,Age\nAda,6')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('grade, class or teacher')
  })

  it('refuses an empty file and a header-only file', () => {
    expect(parseRoster('')).toEqual({ ok: false, error: 'The file is empty.' })
    expect(parseRoster('First,Last,Grade,Teacher\n').ok).toBe(false)
  })

  it('refuses more rows than the database accepts', () => {
    const body = Array.from({ length: MAX_ROSTER_ROWS + 1 }, (_, i) => `K${i},L,1,T`).join('\n')
    const result = parseRoster(`First,Last,Grade,Teacher\n${body}`)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('2,001')
  })
})

describe('parseStaff', () => {
  it('reads email, class and name, and drops the rest', () => {
    const result = parseStaff('Name,Email Address,Room,Phone\nMs. Rivera,Rivera@School.test,Ms. Rivera,555-0100\nMr. Lee,lee@school.test,,')
    expect(result).toEqual({
      ok: true,
      rows: [
        { row: 2, email: 'Rivera@School.test', class_name: 'Ms. Rivera', display_name: 'Ms. Rivera' },
        { row: 3, email: 'lee@school.test', display_name: 'Mr. Lee' },
      ],
      columns: { Email: 'Email Address', Class: 'Room', Name: 'Name' },
      ignored: ['Phone'],
      notices: [],
    })
  })

  it('needs an email column', () => {
    const result = parseStaff('Name,Room\nMs. R,4')
    expect(result.ok).toBe(false)
  })
})
