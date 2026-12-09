// What a signed-in adult can do, in words, for the home page (#5). Display only: RLS decides what
// each account can actually read and write (CLAUDE.md rules 1-2). This turns the rows the database
// returned for the signed-in user into a short, stable list a page can show.

export type StaffRole = 'admin' | 'teacher'

export type AccessInput = {
  isDistrictAdmin: boolean
  /** The user's own `school_staff` rows, with the school's name. */
  staff: { schoolId: string; schoolName: string; role: StaffRole }[]
  /** Children linked to this account, by link status. */
  linkedChildren: { active: number; pending: number }
}

export type AccessLine = { key: string; text: string }

/**
 * One line per thing the account can do, district first, then each school (alphabetical, admin
 * before teacher), then children. An empty list means a new account with nothing linked yet.
 */
export function describeAccess(input: AccessInput): AccessLine[] {
  const lines: AccessLine[] = []
  if (input.isDistrictAdmin) {
    lines.push({ key: 'district', text: 'District admin for every school' })
  }

  const roleOrder: Record<StaffRole, number> = { admin: 0, teacher: 1 }
  const roleText: Record<StaffRole, string> = { admin: 'School admin', teacher: 'Teacher' }
  const seen = new Set<string>()
  const staff = [...input.staff].sort(
    (a, b) =>
      a.schoolName.localeCompare(b.schoolName, 'en', { sensitivity: 'base' }) ||
      roleOrder[a.role] - roleOrder[b.role],
  )
  for (const row of staff) {
    const key = `staff:${row.role}:${row.schoolId}`
    if (seen.has(key)) continue
    seen.add(key)
    lines.push({ key, text: `${roleText[row.role]} at ${row.schoolName}` })
  }

  const { active, pending } = input.linkedChildren
  if (active > 0) {
    lines.push({ key: 'children', text: `Parent of ${active} ${active === 1 ? 'child' : 'children'}` })
  }
  if (pending > 0) {
    lines.push({
      key: 'pending',
      text: `${pending} ${pending === 1 ? 'child link is' : 'child links are'} waiting for the school to approve`,
    })
  }
  return lines
}
