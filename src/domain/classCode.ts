// Display helpers for class codes and family links (#6). Pure. The database decides whether a code
// and name find a child (claim_child) and normalises the code again itself; these only shape what
// the parent types and the words the page shows (CLAUDE.md rule 6).

/** Characters a class code is made of: no I, O, 0 or 1, which look alike. */
const CODE_ALPHABET = /[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g

/**
 * The code box as the parent types: capitals, a dash after three characters, at most six
 * characters. "abc 23" becomes "ABC-23". Look-alike letters the codes never use are dropped, so a
 * typed O or 1 never silently turns into another character.
 */
export function formatCodeInput(raw: string): string {
  const chars = raw.toUpperCase().replace(CODE_ALPHABET, '').slice(0, 6)
  return chars.length > 3 ? `${chars.slice(0, 3)}-${chars.slice(3)}` : chars
}

/** Whether the box holds a full six-character code. */
export function isCompleteCode(formatted: string): boolean {
  return formatted.replace('-', '').length === 6
}

export type ClaimResult =
  | { ok: true; firstName: string; className: string; schoolName: string }
  | { ok: false; message: string }

/**
 * Reads claim_child's answer. Anything that is not the expected shape throws, so a change in the
 * database's reply shows as an error instead of "Linked to undefined".
 */
export function parseClaimResult(value: unknown): ClaimResult {
  if (typeof value === 'object' && value !== null && 'ok' in value) {
    const v = value as Record<string, unknown>
    if (v.ok === false && typeof v.message === 'string') return { ok: false, message: v.message }
    if (v.ok === true && typeof v.first_name === 'string' && typeof v.class_name === 'string' && typeof v.school_name === 'string') {
      return { ok: true, firstName: v.first_name, className: v.class_name, schoolName: v.school_name }
    }
  }
  throw new Error('The server sent an answer this page does not understand. Reload the page and try again.')
}

/** "Also linked: 1 other adult", or null when nobody else is linked. */
export function otherAdultsText(count: number): string | null {
  if (count <= 0) return null
  return count === 1 ? 'Also linked: 1 other adult' : `Also linked: ${count} other adults`
}

/** "18 of 22 children have a family linked." */
export function familiesLinkedText(linked: number, total: number): string {
  if (total === 0) return 'No students in this class yet.'
  if (linked === total) return total === 1 ? 'The child has a family linked.' : `All ${total} children have a family linked.`
  return `${linked} of ${total} ${total === 1 ? 'child has' : 'children have'} a family linked.`
}
