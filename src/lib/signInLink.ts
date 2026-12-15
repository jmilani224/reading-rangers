import { describeAuthError, type SignInLinkType } from '../domain/signIn.ts'
import { getSupabase } from './supabase.ts'

// Exchanges a sign-in link's token hash for a session (`/?token_hash=...&type=email`, see
// docs/DEPLOY.md step 5). Called only from the "Finish signing in" button's click handler, never
// on page load or in an effect, so neither an email scanner nor StrictMode's double effects can
// spend the one-time token. Resolves to an error message, or null on success
// (the session listener then shows the home page). Never rejects, and gives up after
// LINK_TIMEOUT_MS so a dead phone connection does not leave "Signing you in…" up forever.
const LINK_TIMEOUT_MS = 20_000

export async function verifySignInLink(link: { tokenHash: string; type: SignInLinkType }): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), LINK_TIMEOUT_MS)
  })
  try {
    const result = await Promise.race([
      getSupabase().auth.verifyOtp({ token_hash: link.tokenHash, type: link.type }),
      timeout,
    ])
    if (result === 'timeout') {
      console.error('Sign-in link check timed out')
      return 'Checking your sign-in link is taking too long. Check your connection, then try the link again or ask for a new code.'
    }
    return result.error ? describeAuthError(result.error.code, result.error.message) : null
  } catch (caught) {
    console.error('Sign-in link could not be checked', caught)
    return 'Could not reach the sign-in service to check your link. Check your connection, then ask for a new code.'
  } finally {
    clearTimeout(timer)
  }
}
