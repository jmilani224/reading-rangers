// Goal progress for display. The database decides what can be logged (CLAUDE.md rule 6); this
// only turns totals the database returned into numbers a page shows.

/** A calendar date as `YYYY-MM-DD`, already in the school's time zone. */
export type IsoDate = string

export type GoalProgress = {
  goalMinutes: number
  minutesRead: number
  /** 0 to 100, rounded down, so 100 only shows once the goal is actually met. */
  percent: number
  minutesRemaining: number
  /** Days left in the event, counting today. 0 once the event is over. */
  daysLeft: number
  /** Minutes a day needed to finish on time; null when the goal is met or no days are left. */
  minutesPerDayNeeded: number | null
}

/** The child's own goal when a parent set one, otherwise the event's default. */
export function effectiveGoal(studentGoal: number | null, eventDefaultGoal: number): number {
  return studentGoal ?? eventDefaultGoal
}

export function goalProgress(input: {
  goalMinutes: number
  minutesRead: number
  today: IsoDate
  startsOn: IsoDate
  endsOn: IsoDate
}): GoalProgress {
  const { goalMinutes, minutesRead } = input
  if (!Number.isInteger(goalMinutes) || goalMinutes < 1) {
    throw new Error(`goalMinutes must be a whole number of at least 1, got ${goalMinutes}`)
  }
  if (!Number.isInteger(minutesRead) || minutesRead < 0) {
    throw new Error(`minutesRead must be a whole number of at least 0, got ${minutesRead}`)
  }

  const minutesRemaining = Math.max(goalMinutes - minutesRead, 0)
  const percent = Math.min(Math.floor((minutesRead * 100) / goalMinutes), 100)

  // Before the event, every day of it is still ahead.
  const from = daysBetween(input.startsOn, input.today) > 0 ? input.today : input.startsOn
  const daysLeft = Math.max(daysBetween(from, input.endsOn) + 1, 0)

  const minutesPerDayNeeded =
    minutesRemaining === 0 || daysLeft === 0 ? null : Math.ceil(minutesRemaining / daysLeft)

  return { goalMinutes, minutesRead, percent, minutesRemaining, daysLeft, minutesPerDayNeeded }
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
function daysBetween(a: IsoDate, b: IsoDate): number {
  return (parseIsoDate(b) - parseIsoDate(a)) / 86_400_000
}

function parseIsoDate(value: IsoDate): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) throw new Error(`expected a YYYY-MM-DD date, got "${value}"`)
  const [, y, m, d] = match.map(Number)
  const time = Date.UTC(y, m - 1, d)
  if (new Date(time).getUTCDate() !== d) throw new Error(`not a real date: "${value}"`)
  return time
}
