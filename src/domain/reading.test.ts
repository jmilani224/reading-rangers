import { describe, expect, it } from 'vitest'
import {
  addDays,
  classMinutesText,
  percentOfGoal,
  alreadyLogged,
  dayChoices,
  entriesByDay,
  entryAuthor,
  familyTotal,
  formatDay,
  joinNames,
  logButtonLabel,
  milestonesCrossed,
  pacingLine,
  parseMinutes,
  sharedDayChoices,
  stepMinutes,
  trailFraction,
  type Entry,
} from './reading.ts'

describe('familyTotal', () => {
  it('adds every child, and is 0 with none', () => {
    expect(familyTotal([{ minutes_read: 340 }, { minutes_read: 180 }])).toBe(520)
    expect(familyTotal([])).toBe(0)
  })
})

describe('addDays', () => {
  it('crosses months and leap days', () => {
    expect(addDays('2027-04-01', -1)).toBe('2027-03-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01')
  })
  it('refuses anything that is not a date', () => {
    expect(() => addDays('April 1', 1)).toThrow()
  })
})

describe('dayChoices', () => {
  const range = { log_from: '2027-04-05', log_until: '2027-04-10' }
  it('offers today and yesterday inside the range the database gives', () => {
    expect(dayChoices({ ...range, today: '2027-04-10' })).toEqual({
      today: '2027-04-10',
      yesterday: '2027-04-09',
      earliest: '2027-04-05',
      latest: '2027-04-10',
    })
  })
  it('has no yesterday on the first day', () => {
    expect(dayChoices({ log_from: '2027-04-05', log_until: '2027-04-05', today: '2027-04-05' })).toMatchObject({
      today: '2027-04-05',
      yesterday: null,
    })
  })
  it('offers nothing when the database says no day can be logged', () => {
    expect(dayChoices({ log_from: null, log_until: null, today: '2027-04-04' })).toBeNull()
  })
  it('after the event, offers its days but not today', () => {
    expect(dayChoices({ log_from: '2027-04-05', log_until: '2027-04-30', today: '2027-05-01' })).toEqual({
      today: null,
      yesterday: '2027-04-30',
      earliest: '2027-04-05',
      latest: '2027-04-30',
    })
    expect(dayChoices({ log_from: '2027-04-05', log_until: '2027-04-30', today: '2027-05-03' })).toMatchObject({
      today: null,
      yesterday: null,
    })
  })
})

describe('sharedDayChoices', () => {
  it('is the overlap of the children’s ranges', () => {
    const a = { log_from: '2027-04-05', log_until: '2027-04-10', today: '2027-04-10' }
    const b = { log_from: '2027-04-08', log_until: '2027-04-10', today: '2027-04-10' }
    expect(sharedDayChoices([a, b])).toEqual({ today: '2027-04-10', yesterday: '2027-04-09', earliest: '2027-04-08', latest: '2027-04-10' })
  })
  it('is null when any child cannot be logged, or with no children', () => {
    expect(
      sharedDayChoices([
        { log_from: '2027-04-05', log_until: '2027-04-10', today: '2027-04-10' },
        { log_from: null, log_until: null, today: '2027-04-10' },
      ]),
    ).toBeNull()
    expect(sharedDayChoices([])).toBeNull()
  })
})

describe('minutes input', () => {
  it('parses whole numbers only', () => {
    expect(parseMinutes(' 20 ')).toBe(20)
    expect(parseMinutes('')).toBeNull()
    expect(parseMinutes('2.5')).toBeNull()
    expect(parseMinutes('-5')).toBeNull()
    expect(parseMinutes('20 min')).toBeNull()
    expect(parseMinutes('100000')).toBe(100000)
    expect(parseMinutes('1000000')).toBeNull()
  })
  it('steps to the next multiple of 5 within 1 and the cap', () => {
    expect(stepMinutes(20, 1, 300)).toBe(25)
    expect(stepMinutes(22, 1, 300)).toBe(25)
    expect(stepMinutes(22, -1, 300)).toBe(20)
    expect(stepMinutes(5, -1, 300)).toBe(1)
    expect(stepMinutes(1, -1, 300)).toBe(1)
    expect(stepMinutes(1, 1, 300)).toBe(5)
    expect(stepMinutes(300, 1, 300)).toBe(300)
    expect(stepMinutes(298, 1, 300)).toBe(300)
  })
})

const entry = (over: Partial<Entry>): Entry => ({
  id: 'e',
  student_id: 's1',
  read_on: '2027-04-10',
  minutes: 20,
  logged_by: 'me',
  class_session_id: null,
  ...over,
})

describe('alreadyLogged', () => {
  it('adds that child’s entries on that day only', () => {
    const entries = [entry({ minutes: 20 }), entry({ minutes: 15, class_session_id: 'c' }), entry({ read_on: '2027-04-09' }), entry({ student_id: 's2' })]
    expect(alreadyLogged(entries, 's1', '2027-04-10')).toBe(35)
    expect(alreadyLogged(entries, 's3', '2027-04-10')).toBe(0)
  })
})

describe('labels', () => {
  it('joins names', () => {
    expect(joinNames(['Maya'])).toBe('Maya')
    expect(joinNames(['Maya', 'Leo'])).toBe('Maya and Leo')
    expect(joinNames(['Maya', 'Leo', 'Sam'])).toBe('Maya, Leo and Sam')
  })
  it('says what the gold button will do', () => {
    expect(logButtonLabel(20, ['Maya'])).toBe('Log 20 minutes for Maya')
    expect(logButtonLabel(1, ['Maya', 'Leo'])).toBe('Log 1 minute for Maya and Leo')
    expect(logButtonLabel(20, [])).toBe('Choose who read')
    expect(logButtonLabel(null, ['Maya'])).toBe('Enter the minutes')
  })
  it('names who logged an entry without naming another adult', () => {
    expect(entryAuthor({ logged_by: 'me', class_session_id: null }, 'me')).toBe('You')
    expect(entryAuthor({ logged_by: 'them', class_session_id: null }, 'me')).toBe('Another adult')
    expect(entryAuthor({ logged_by: null, class_session_id: null }, 'me')).toBe('Another adult')
    expect(entryAuthor({ logged_by: 'me', class_session_id: 'c' }, 'me')).toBe('Class reading')
  })
  it('formats a day without shifting it across time zones', () => {
    expect(formatDay('2027-04-08')).toBe('Thursday, April 8')
    expect(formatDay('2027-04-08', false)).toBe('April 8')
  })
})

describe('progress', () => {
  it('finds the milestones a log passed', () => {
    expect(milestonesCrossed(140, 160, 600)).toEqual([25])
    expect(milestonesCrossed(150, 160, 600)).toEqual([])
    expect(milestonesCrossed(149, 600, 600)).toEqual([25, 50, 75, 100])
    expect(milestonesCrossed(600, 700, 600)).toEqual([])
    // 1/3 goal: 25% of 7 is 1.75, so 2 minutes passes it and 1 does not.
    expect(milestonesCrossed(1, 2, 7)).toEqual([25])
  })
  it('keeps the marker on the trail', () => {
    expect(trailFraction(300, 600)).toBe(0.5)
    expect(trailFraction(900, 600)).toBe(1)
    expect(trailFraction(0, 600)).toBe(0)
  })
  it('paces gently', () => {
    const child = { first_name: 'Maya', goal_minutes: 600, starts_on: '2027-04-01', ends_on: '2027-04-30' }
    expect(pacingLine({ ...child, minutes_read: 400, today: '2027-04-21' })).toBe('About 20 minutes a day reaches the goal.')
    expect(pacingLine({ ...child, minutes_read: 600, today: '2027-04-21' })).toBe('Goal reached! Every extra minute still counts.')
    expect(pacingLine({ ...child, minutes_read: 120, today: '2027-05-02' })).toBe('Maya read 120 minutes. Thank you for reading!')
  })
})

describe('entriesByDay', () => {
  it('groups newest day first', () => {
    const grouped = entriesByDay([entry({ id: 'a', read_on: '2027-04-09' }), entry({ id: 'b' }), entry({ id: 'c', read_on: '2027-04-09' })])
    expect(grouped.map((g) => [g.day, g.entries.map((e) => e.id)])).toEqual([
      ['2027-04-10', ['b']],
      ['2027-04-09', ['a', 'c']],
    ])
  })
})

describe('teacher minutes', () => {
  it('rounds the percent down and caps it at 100', () => {
    expect(percentOfGoal(599, 600)).toBe(99)
    expect(percentOfGoal(174, 600)).toBe(29)
    expect(percentOfGoal(900, 600)).toBe(100)
    expect(classMinutesText(120, 600)).toBe('120 of 600 minutes (20%)')
    expect(classMinutesText(0, 600)).toBe('0 of 600 minutes (0%)')
  })
})
