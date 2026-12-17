import { getSupabase } from '../../lib/supabase.ts'

// A school's staff and open invites, for the school and class pages (#13). RLS limits every read
// to the school's admins (school_staff_select, staff_invites_select, profiles_select).

export type StaffMember = { staffId: string; userId: string; role: 'admin' | 'teacher'; name: string; email: string | null }
export type OpenInvite = {
  id: string
  email: string
  role: 'admin' | 'teacher'
  displayName: string | null
  classId: string | null
  expiresAt: string
}
export type StaffData = { members: StaffMember[]; invites: OpenInvite[] }

export async function loadStaff(schoolId: string): Promise<StaffData> {
  const supabase = getSupabase()
  const [staff, invites] = await Promise.all([
    supabase.from('school_staff').select('id, user_id, role').eq('school_id', schoolId),
    supabase
      .from('staff_invites')
      .select('id, email, role, display_name, class_id, expires_at, accepted_at, accepted_by')
      .eq('school_id', schoolId),
  ])
  if (staff.error) throw new Error(staff.error.message)
  if (invites.error) throw new Error(invites.error.message)

  const ids = [...new Set(staff.data.map((row) => row.user_id))]
  const profiles = ids.length ? await supabase.from('profiles').select('id, display_name').in('id', ids) : { data: [], error: null }
  if (profiles.error) throw new Error(profiles.error.message)
  const nameOf = new Map(profiles.data.map((row) => [row.id, row.display_name]))
  // Staff emails live in Supabase Auth, which the browser cannot read; an accepted invite keeps
  // the address it was sent to.
  const emailOf = new Map<string, string>()
  for (const invite of invites.data) if (invite.accepted_by) emailOf.set(invite.accepted_by, invite.email)

  const role = (value: string): 'admin' | 'teacher' => {
    if (value !== 'admin' && value !== 'teacher') throw new Error(`unknown staff role "${value}"`)
    return value
  }
  const now = Date.now()
  return {
    members: staff.data
      .map((row) => ({
        staffId: row.id,
        userId: row.user_id,
        role: role(row.role),
        name: nameOf.get(row.user_id) ?? '',
        email: emailOf.get(row.user_id) ?? null,
      }))
      .sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || '', 'en', { sensitivity: 'base' })),
    invites: invites.data
      .filter((row) => !row.accepted_at && Date.parse(row.expires_at) > now)
      .map((row) => ({
        id: row.id,
        email: row.email,
        role: role(row.role),
        displayName: row.display_name,
        classId: row.class_id,
        expiresAt: row.expires_at,
      }))
      .sort((a, b) => a.email.localeCompare(b.email)),
  }
}

/** How a staff member is shown: their name, else the email they were invited with. */
export function staffLabel(member: StaffMember): string {
  return member.name || member.email || 'No name yet'
}
