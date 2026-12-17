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
