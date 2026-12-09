// Input cleanup and plain-words errors for email sign-in (#5). Pure, so it can be unit-tested.
// Supabase Auth decides whether an email or code is valid; these only tidy what a parent typed on a
// phone and turn Auth's error codes into words that say what to do next.

/** Trims and lowercases, so " Pat@Example.com " and "pat@example.com" are the same account. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

/**
 * A light check before sending, so an obvious typo is caught without a round trip.
 * Supabase Auth still has the final say.
 */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** Supabase sends 6 to 10 digit codes depending on project settings. */
export const MIN_CODE_LENGTH = 6
export const MAX_CODE_LENGTH = 10

/**
 * Keeps only the digits of a pasted or typed code ("123 456", "123-456"), up to the longest code.
 * Returns null when what is left is too short to be a code.
 */
export function cleanSignInCode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '').slice(0, MAX_CODE_LENGTH)
  return digits.length >= MIN_CODE_LENGTH ? digits : null
}

/**
 * Reads an error that Supabase Auth put in the URL after a sign-in link failed, for example
 * `#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid...`.
 * Auth can use the query string or the hash; like supabase-js, the query string wins.
 * Returns null when the URL carries no error.
 */
export function readAuthRedirectError(search: string, hash: string): { code: string; message: string } | null {
  for (const part of [search, hash]) {
    const params = new URLSearchParams(part.replace(/^[?#]/, ''))
    const code = params.get('error_code') ?? params.get('error')
    const description = params.get('error_description')
    if (!code && !description) continue
    const resolvedCode = code ?? 'unknown'
    return { code: resolvedCode, message: describeAuthError(resolvedCode, description) }
  }
  return null
}

/** The email types a sign-in link can carry (signup is a new account's first link). */
export type SignInLinkType = 'email' | 'magiclink' | 'signup'

/**
 * Reads a sign-in link that points at the app, `/?token_hash=...&type=email`, as the email
 * templates in docs/DEPLOY.md build it. The app then exchanges the hash itself, so no session
 * token is ever put in the URL. Returns null for anything else, including unknown types.
 */
export function readSignInLink(search: string): { tokenHash: string; type: SignInLinkType } | null {
  const params = new URLSearchParams(search.replace(/^\?/, ''))
  const tokenHash = params.get('token_hash')?.trim()
  const type = params.get('type') ?? 'email'
  if (!tokenHash) return null
  if (type !== 'email' && type !== 'magiclink' && type !== 'signup') return null
  return { tokenHash, type }
}

/**
 * Plain words for the Auth errors a parent is likely to hit. Anything else falls back to Auth's
 * own message, so an unexpected error is still shown rather than hidden.
 */
export function describeAuthError(code: string | undefined | null, fallback?: string | null): string {
  switch (code) {
    case 'otp_expired':
      return 'That code or link did not work. It may be mistyped, expired or already used. Check it, or ask for a new one.'
    case 'over_email_send_rate_limit':
      return 'Too many sign-in emails were sent just now. Wait a few minutes, then try again.'
    case 'over_request_rate_limit':
      return 'Too many tries in a short time. Wait a few minutes, then try again.'
    case 'email_address_invalid':
      return 'That email address was not accepted. Check it for typos.'
    case 'email_address_not_authorized':
      return 'Sign-in emails cannot be sent to that address yet. The school is still setting up email.'
    case 'signup_disabled':
    case 'otp_disabled':
    case 'email_provider_disabled':
      return 'Email sign-in is turned off right now. Ask your school for help.'
    default:
      return fallback?.trim() || 'Something went wrong signing in. Try again in a moment.'
  }
}
