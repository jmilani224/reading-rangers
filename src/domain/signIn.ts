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
 * Returns null when the URL carries no error.
 */
export function readAuthRedirectError(hash: string): { code: string; message: string } | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  const code = params.get('error_code') ?? params.get('error')
  const description = params.get('error_description')
  if (!code && !description) return null
  const resolvedCode = code ?? 'unknown'
  return { code: resolvedCode, message: describeAuthError(resolvedCode, description) }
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
