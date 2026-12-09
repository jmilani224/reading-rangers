import { describe, expect, it } from 'vitest'
import { effectiveGoal, goalProgress } from './goals.ts'

const april = { startsOn: '2027-04-01', endsOn: '2027-04-30' }

describe('effectiveGoal', () => {
  it('uses the parent-set goal, else the event default', () => {
    expect(effectiveGoal(900, 600)).toBe(900)
    expect(effectiveGoal(null, 600)).toBe(600)
  })
})

describe('goalProgress', () => {
  it('works out minutes a day needed, counting today', () => {
    // 30 days in April; on the 21st, 10 days are left including today.
    const p = goalProgress({ goalMinutes: 600, minutesRead: 400, today: '2027-04-21', ...april })
    expect(p).toMatchObject({ percent: 66, minutesRemaining: 200, daysLeft: 10, minutesPerDayNeeded: 20 })
  })

  it('rounds percent down without floating-point slips', () => {
    // 29 / 100 * 100 is 28.999... in floating point; the answer must still be 29.
    expect(goalProgress({ goalMinutes: 100, minutesRead: 29, today: '2027-04-10', ...april }).percent).toBe(29)
    expect(goalProgress({ goalMinutes: 600, minutesRead: 174, today: '2027-04-10', ...april }).percent).toBe(29)
  })

  it('rounds minutes a day up, so following it always reaches the goal', () => {
    const p = goalProgress({ goalMinutes: 600, minutesRead: 599, today: '2027-04-29', ...april })
    expect(p.minutesPerDayNeeded).toBe(1)
  })

  it('shows 100% only when the goal is met, and never more', () => {
    expect(goalProgress({ goalMinutes: 600, minutesRead: 599, today: '2027-04-10', ...april }).percent).toBe(99)
    const over = goalProgress({ goalMinutes: 600, minutesRead: 900, today: '2027-04-10', ...april })
    expect(over).toMatchObject({ percent: 100, minutesRemaining: 0, minutesPerDayNeeded: null })
  })

  it('counts every event day as ahead before the event starts', () => {
    const p = goalProgress({ goalMinutes: 600, minutesRead: 0, today: '2027-03-15', ...april })
    expect(p).toMatchObject({ daysLeft: 30, minutesPerDayNeeded: 20 })
  })

  it('has no days left and no daily target after the event ends', () => {
    const p = goalProgress({ goalMinutes: 600, minutesRead: 100, today: '2027-05-01', ...april })
    expect(p).toMatchObject({ daysLeft: 0, minutesRemaining: 500, minutesPerDayNeeded: null })
  })

  it('treats the last day as one day left', () => {
    const p = goalProgress({ goalMinutes: 600, minutesRead: 550, today: '2027-04-30', ...april })
    expect(p).toMatchObject({ daysLeft: 1, minutesPerDayNeeded: 50 })
  })

  it('is not thrown off by a daylight-saving change in the window', () => {
    // US clocks change on 2027-03-14; UTC date math must still count 3 days.
    const p = goalProgress({ goalMinutes: 30, minutesRead: 0, today: '2027-03-13', startsOn: '2027-03-13', endsOn: '2027-03-15' })
    expect(p.daysLeft).toBe(3)
  })

  it('rejects bad input loudly', () => {
    expect(() => goalProgress({ goalMinutes: 0, minutesRead: 0, today: '2027-04-01', ...april })).toThrow()
    expect(() => goalProgress({ goalMinutes: 600, minutesRead: -5, today: '2027-04-01', ...april })).toThrow()
    expect(() => goalProgress({ goalMinutes: 600, minutesRead: 0, today: '2027-02-30', ...april })).toThrow()
    expect(() => goalProgress({ goalMinutes: 600, minutesRead: 0, today: '4/1/2027', ...april })).toThrow()
  })
})
