// School settings shown on the district and school pages (#13). Display only; the database checks
// time zone names (private.check_timezone in the #4 migration).

/** US time zones a district school can be in: the mainland east to west, then Alaska and Hawaii. */
export const SCHOOL_TIME_ZONES = [
  { id: 'America/New_York', label: 'Eastern' },
  { id: 'America/Chicago', label: 'Central' },
  { id: 'America/Denver', label: 'Mountain' },
  { id: 'America/Phoenix', label: 'Arizona (no daylight saving)' },
  { id: 'America/Los_Angeles', label: 'Pacific' },
  { id: 'America/Anchorage', label: 'Alaska' },
  { id: 'Pacific/Honolulu', label: 'Hawaii' },
] as const

/** The browser's own zone when it is one of the choices, otherwise Eastern. */
export function defaultTimeZone(browserZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  return SCHOOL_TIME_ZONES.some((zone) => zone.id === browserZone) ? browserZone : 'America/New_York'
}

/** "Central time" for a known zone; the raw name for any other zone a school was given. */
export function timeZoneLabel(id: string): string {
  const zone = SCHOOL_TIME_ZONES.find((item) => item.id === id)
  return zone ? `${zone.label} time` : id
}

/**
 * What an admin pastes into their own email or text to a new staff member. No invite email is sent
 * in v1 (spec A19), so this is how people learn they were invited.
 */
export function inviteInstructions(input: {
  schoolName: string
  email: string
  role: 'admin' | 'teacher'
  /** The invite's `expires_at` from the database, which sets and renews it. */
  expiresAt: string
  /** The school's time zone, so the date is the school's, not the sender's browser's. */
  timeZone: string
}): string {
  const role = input.role === 'admin' ? 'a school admin' : 'a teacher'
  return [
    `You've been added as ${role} for ${input.schoolName}'s read-a-thon on Reading Rangers.`,
    '',
    `1. Go to https://reading-rangers.app`,
    `2. Sign in with ${input.email} (we email you a code; no password needed).`,
    '',
    `Your invite works until ${schoolDate(input.expiresAt, input.timeZone)}.`,
  ].join('\n')
}

/** A timestamp as a date at the school, such as "January 14, 2027". */
export function schoolDate(timestamp: string, timeZone: string): string {
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone })
}
