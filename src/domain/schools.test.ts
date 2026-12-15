import { describe, expect, it } from 'vitest'
import { defaultTimeZone, inviteInstructions, schoolDate, timeZoneLabel } from './schools.ts'

describe('defaultTimeZone', () => {
  it('uses the browser zone when it is a choice', () => {
    expect(defaultTimeZone('America/Chicago')).toBe('America/Chicago')
  })
  it('falls back to Eastern otherwise', () => {
    expect(defaultTimeZone('Europe/London')).toBe('America/New_York')
    expect(defaultTimeZone('')).toBe('America/New_York')
  })
})

describe('timeZoneLabel', () => {
  it('names known zones and shows others as they are', () => {
    expect(timeZoneLabel('America/Denver')).toBe('Mountain time')
    expect(timeZoneLabel('America/Detroit')).toBe('America/Detroit')
  })
})

describe('inviteInstructions', () => {
  it('names the school, role and the exact email to sign in with', () => {
    const text = inviteInstructions({ schoolName: 'Oak Elementary', email: 'pat@example.org', role: 'teacher', expiresAt: '2027-01-15T03:00:00Z', timeZone: 'America/Chicago' })
    expect(text).toContain('a teacher for Oak Elementary')
    expect(text).toContain('Sign in with pat@example.org')
    expect(text).toContain('https://reading-rangers.app')
    expect(text).toContain('works until January 14, 2027')
  })
})

describe('schoolDate', () => {
  it('uses the school time zone, not the machine one', () => {
    expect(schoolDate('2027-01-15T03:00:00Z', 'America/Chicago')).toBe('January 14, 2027')
    expect(schoolDate('2027-01-15T03:00:00Z', 'Pacific/Honolulu')).toBe('January 14, 2027')
    expect(schoolDate('2027-01-15T12:00:00Z', 'America/New_York')).toBe('January 15, 2027')
  })
})
