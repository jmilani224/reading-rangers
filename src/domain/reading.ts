// Display math for logging minutes (#7, spec docs/pm/specs/reading-logs.md). The database decides
// what can be written (the #4 trigger: who, the event window, the daily cap) and returns the
// can-log and can-edit flags (my_reading); this only turns its answers into what a page shows.

import { goalProgress, type IsoDate } from './goals.ts'

export type { IsoDate }

/** A child's reading as `my_reading()` returns it. */
export type ChildReading = {
  student_id: string
  first_name: string
  last_name: string
  goal_minutes: number
  goal_is_default: boolean
  minutes_read: number
  minutes_today: number
  event_name: string
  starts_on: IsoDate
  ends_on: IsoDate
  daily_cap_minutes: number
  today: IsoDate
  can_log: boolean
  can_edit: boolean
  edit_until: IsoDate
  /** First and last day an entry can be added for, from the database; null when none (A42). */
  log_from: IsoDate | null
  log_until: IsoDate | null
}

/** One reading entry as the page reads it from `reading_logs`. */
export type Entry = {
  id: string
  student_id: string
  read_on: IsoDate
  minutes: number
  logged_by: string | null
  class_session_id: string | null
}

/** The hilltop's big number: every linked child's minutes added together (spec A43). */
export function familyTotal(children: readonly Pick<ChildReading, 'minutes_read'>[]): number {
  return children.reduce((sum, child) => sum + child.minutes_read, 0)
}

/** `days` days after (or before, when negative) a `YYYY-MM-DD` date. */
export function addDays(day: IsoDate, days: number): IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`expected a YYYY-MM-DD date, got "${day}"`)
  const [y, m, d] = day.split('-').map(Number)
  const time = Date.UTC(y, m - 1, d + days)
  return new Date(time).toISOString().slice(0, 10)
}

export type DayChoices = {
  /** Today, when an entry can be added for it. */
  today: IsoDate | null
  /** Yesterday, when an entry can be added for it. */
  yesterday: IsoDate | null
  /** The range "Other day" offers. */
  earliest: IsoDate
  latest: IsoDate
}

/**
 * The days a family can pick on Log reading (spec A38, A42). The range comes from the database
 * (`log_from`, `log_until` in my_reading: the event's days up to today in the school's time zone,
 * while the edit window is open); this only labels Today and Yesterday inside it. Null when no day
 * can be logged.
 */
export function dayChoices(child: Pick<ChildReading, 'today' | 'log_from' | 'log_until'>): DayChoices | null {
  const { log_from: earliest, log_until: latest } = child
  if (earliest === null || latest === null) return null
  const inRange = (day: IsoDate) => day >= earliest && day <= latest
  const yesterday = addDays(child.today, -1)
  return {
    today: inRange(child.today) ? child.today : null,
    yesterday: inRange(yesterday) ? yesterday : null,
    earliest,
    latest,
  }
}

/**
 * Days that every chosen child can be logged for: the overlap of their events' ranges. Children at
 * one school share an event, so this is almost always one child's range.
 */
export function sharedDayChoices(children: readonly Pick<ChildReading, 'today' | 'log_from' | 'log_until'>[]): DayChoices | null {
  const each = children.map(dayChoices)
  if (each.length === 0 || each.some((choice) => choice === null)) return null
  const all = each as DayChoices[]
  const earliest = all.reduce((max, c) => (c.earliest > max ? c.earliest : max), all[0].earliest)
  const latest = all.reduce((min, c) => (c.latest < min ? c.latest : min), all[0].latest)
  if (latest < earliest) return null
  const same = (pick: (c: DayChoices) => IsoDate | null) => {
    const first = pick(all[0])
    return all.every((c) => pick(c) === first) ? first : null
  }
  return { today: same((c) => c.today), yesterday: same((c) => c.yesterday), earliest, latest }
}

export const QUICK_AMOUNTS = [10, 15, 20, 30, 45, 60] as const

/** A typed minute count: a whole number, or null for anything else (the field shows a hint). */
export function parseMinutes(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,6}$/.test(trimmed)) return null
  return Number(trimmed)
}

/**
 * The minus and plus buttons: to the next multiple of 5 down or up (22 goes to 20 or 25), never
 * below 1 or above the daily cap. The database checks the cap again across the whole day.
 */
export function stepMinutes(current: number, direction: -1 | 1, cap: number): number {
  const next = direction === 1 ? Math.floor(current / 5) * 5 + 5 : Math.ceil(current / 5) * 5 - 5
  return Math.min(Math.max(next, 1), cap)
}

/** Minutes already logged for these children on that day, for the "Already logged" line (A39). */
export function alreadyLogged(entries: readonly Entry[], studentId: string, day: IsoDate): number {
  return entries
    .filter((entry) => entry.student_id === studentId && entry.read_on === day)
    .reduce((sum, entry) => sum + entry.minutes, 0)
}

/** "Maya", "Maya and Leo", "Maya, Leo and Sam". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function minutesText(minutes: number): string {
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
}

/** The gold button: "Log 20 minutes for Maya and Leo". */
export function logButtonLabel(minutes: number | null, names: readonly string[]): string {
  if (names.length === 0) return 'Choose who read'
  if (minutes === null || minutes < 1) return 'Enter the minutes'
  return `Log ${minutesText(minutes)} for ${joinNames(names)}`
}

/** Who an entry is from (A40): never another adult's name. */
export function entryAuthor(entry: Pick<Entry, 'logged_by' | 'class_session_id'>, userId: string): string {
  if (entry.class_session_id !== null) return 'Class reading'
  return entry.logged_by === userId ? 'You' : 'Another adult'
}

export const MILESTONES = [25, 50, 75, 100] as const

/** The milestones (percent of goal) that going from `before` to `after` minutes passed, for the sparkle. */
export function milestonesCrossed(before: number, after: number, goal: number): number[] {
  return MILESTONES.filter((percent) => before * 100 < percent * goal && after * 100 >= percent * goal)
}

/** How far along the trail the marker sits, 0 to 1. */
export function trailFraction(minutes: number, goal: number): number {
  if (goal <= 0) return 1
  return Math.min(Math.max(minutes / goal, 0), 1)
}

/** The gentle pacing line under a child's trail (A44). Never "behind", never a countdown. */
export function pacingLine(child: Pick<ChildReading, 'first_name' | 'goal_minutes' | 'minutes_read' | 'today' | 'starts_on' | 'ends_on'>): string {
  const progress = goalProgress({
    goalMinutes: child.goal_minutes,
    minutesRead: child.minutes_read,
    today: child.today,
    startsOn: child.starts_on,
    endsOn: child.ends_on,
  })
  if (progress.minutesRemaining === 0) return 'Goal reached! Every extra minute still counts.'
  if (progress.minutesPerDayNeeded === null) return `${child.first_name} read ${minutesText(child.minutes_read)}. Thank you for reading!`
  return `About ${minutesText(progress.minutesPerDayNeeded)} a day reaches the goal.`
}

/** "Thursday, April 8" for a `YYYY-MM-DD` date, in English, without moving it across time zones. */
export function formatDay(day: IsoDate, withWeekday = true): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: withWeekday ? 'long' : undefined,
    month: 'long',
    day: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** Entries grouped by day, newest day first, keeping the order given within a day. */
export function entriesByDay<T extends Pick<Entry, 'read_on'>>(entries: readonly T[]): { day: IsoDate; entries: T[] }[] {
  const days = new Map<IsoDate, T[]>()
  for (const entry of entries) {
    const list = days.get(entry.read_on)
    if (list) list.push(entry)
    else days.set(entry.read_on, [entry])
  }
  return [...days.entries()].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0)).map(([day, list]) => ({ day, entries: list }))
}

/** Percent of goal, rounded down and capped at 100, so 100 only shows once the goal is met. */
export function percentOfGoal(minutes: number, goal: number): number {
  if (goal <= 0) return 100
  return Math.min(Math.floor((minutes * 100) / goal), 100)
}

/** A student's line on the teacher home (A45): "120 of 600 minutes (20%)". */
export function classMinutesText(minutes: number, goal: number): string {
  return `${minutes} of ${minutesText(goal)} (${percentOfGoal(minutes, goal)}%)`
}
