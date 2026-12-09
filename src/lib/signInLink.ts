import { describeAuthError, type SignInLinkType } from '../domain/signIn.ts'
import { getSupabase } from './supabase.ts'

// Exchanges a sign-in link's token hash for a session (`/?token_hash=...&type=email`, see
// docs/DEPLOY.md step 5). Called once, from main.tsx, before React renders, so StrictMode's double
// effects cannot spend the one-time token twice. Resolves to an error message, or null on success
// (the session listener then shows the home page). Never rejects.
export async function verifySignInLink(link: { tokenHash: string; type: SignInLinkType }): Promise<string | null> {
  try {
    const { error } = await getSupabase().auth.verifyOtp({ token_hash: link.tokenHash, type: link.type })
    return error ? describeAuthError(error.code, error.message) : null
  } catch (caught) {
    console.error('Sign-in link could not be checked', caught)
    return 'Could not reach the sign-in service to check your link. Check your connection, then ask for a new code.'
  }
}
