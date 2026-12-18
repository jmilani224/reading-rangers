import type { ChildReading, Entry } from '../domain/reading.ts'
import { getSupabase } from './supabase.ts'

// Reads for logging minutes (#7). my_reading() returns only this account's linked children, with
// the event's can-log and can-edit flags; reading_logs is limited by RLS to those children's
// entries (reading_logs_select in the #4 migration).

export async function loadMyReading(): Promise<ChildReading[]> {
  const { data, error } = await getSupabase().rpc('my_reading')
  if (error) throw new Error(error.message)
  return data
}

export async function loadEntries(studentIds: readonly string[]): Promise<Entry[]> {
  if (studentIds.length === 0) return []
  const { data, error } = await getSupabase()
    .from('reading_logs')
    .select('id, student_id, read_on, minutes, logged_by, class_session_id')
    .in('student_id', [...studentIds])
    .order('read_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data
}

// What was just logged, so the home page can celebrate it (the "+20" and the trail walking from
// each child's old total). Kept in memory only: a reload shows the plain home page.
export type JustLogged = { minutes: number; names: string[]; before: Record<string, number> }

let justLogged: (JustLogged & { at: number }) | null = null

/** Only a log from the last minute is celebrated, so a failed trip home never replays an old one. */
const FRESH_MS = 60_000

export function rememberLogged(value: JustLogged): void {
  justLogged = { ...value, at: Date.now() }
}

/** The last log, if the home page has not shown it yet. Call clearLogged() once it is shown. */
export function peekLogged(): JustLogged | null {
  return justLogged && Date.now() - justLogged.at < FRESH_MS ? justLogged : null
}

export function clearLogged(): void {
  justLogged = null
}

/**
 * Sets a child's goal, or with null goes back to the school's goal. Leaderboard visibility is left
 * as it is. The generated types cannot say these arguments may be null; set_student_preferences
 * reads null as "the school's goal" and "leave it as it is" (#4 migration), so the casts live here.
 */
export async function setGoal(studentId: string, goalMinutes: number | null): Promise<string | null> {
  const { error } = await getSupabase().rpc('set_student_preferences', {
    p_student: studentId,
    p_goal_minutes: goalMinutes as number,
    p_hide_from_leaderboards: null as unknown as boolean,
  })
  return error ? error.message : null
}
