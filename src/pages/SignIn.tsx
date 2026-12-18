import { useState, type FormEvent } from 'react'
import Hilltop from '../components/Hilltop.tsx'
import Wordmark from '../components/Wordmark.tsx'
import { getSupabase } from '../lib/supabase.ts'
import {
  MAX_CODE_LENGTH,
  cleanSignInCode,
  describeAuthError,
  looksLikeEmail,
  normalizeEmail,
} from '../domain/signIn.ts'

type Step = { name: 'email' } | { name: 'code'; email: string }

// Email sign-in with no password (#5). Supabase emails a one-time code and a sign-in link; either
// works. The code is there for phones, where the email app often opens links in its own browser,
// which would sign the parent in there instead of where they started. Signing in for the first
// time creates the account (a trigger adds the profile row), so there is no separate sign-up.
export default function SignIn({ initialError }: { initialError: string | null }) {
  const [step, setStep] = useState<Step>({ name: 'email' })
  const [emailInput, setEmailInput] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(initialError)
  const [notice, setNotice] = useState<string | null>(null)

  async function sendEmail(email: string): Promise<boolean> {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const { error: authError } = await getSupabase().auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/` },
      })
      if (authError) {
        setError(describeAuthError(authError.code, authError.message))
        return false
      }
      return true
    } catch (caught) {
      console.error('signInWithOtp failed', caught)
      setError('Could not reach the sign-in service. Check your connection and try again.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function onSubmitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = normalizeEmail(emailInput)
    if (!looksLikeEmail(email)) {
      setError('Enter your whole email address, like name@example.com.')
      return
    }
    if (await sendEmail(email)) {
      setCodeInput('')
      setStep({ name: 'code', email })
    }
  }

  async function onResend(email: string) {
    if (await sendEmail(email)) {
      setNotice(`We sent a new email to ${email}. Use the newest code.`)
    }
  }

  async function onSubmitCode(event: FormEvent<HTMLFormElement>, email: string) {
    event.preventDefault()
    const token = cleanSignInCode(codeInput)
    if (!token) {
      setError('Enter the code from the email. It is at least 6 digits.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const { error: authError } = await getSupabase().auth.verifyOtp({ email, token, type: 'email' })
      // On success the session listener in App switches to the home page.
      if (authError) setError(describeAuthError(authError.code, authError.message))
    } catch (caught) {
      console.error('verifyOtp failed', caught)
      setError('Could not reach the sign-in service. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page narrow">
      <Hilltop>
        <h1>
          <Wordmark onDark />
        </h1>
        <p className="lede">The district read-a-thon. Sign in to log reading and follow your class.</p>
      </Hilltop>

      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="message notice">
          {notice}
        </p>
      )}

      {step.name === 'email' ? (
        <form className="stack" onSubmit={onSubmitEmail} noValidate>
          <label htmlFor="email">Your email</label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={emailInput}
            onChange={(event) => setEmailInput(event.target.value)}
          />
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Sending…' : 'Email me a sign-in code'}
          </button>
          <p className="hint">No password needed. New here? This creates your account.</p>
        </form>
      ) : (
        <form className="stack" onSubmit={(event) => onSubmitCode(event, step.email)} noValidate>
          <h2>Check your email</h2>
          <p>
            We sent a code to <strong>{step.email}</strong>. Type it here, or tap the link in the
            email. It can take a minute to arrive; check spam too.
          </p>
          <label htmlFor="code">Sign-in code</label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={MAX_CODE_LENGTH + 4}
            required
            value={codeInput}
            onChange={(event) => setCodeInput(event.target.value)}
          />
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          <div className="row">
            <button type="button" className="link" disabled={busy} onClick={() => onResend(step.email)}>
              Send a new code
            </button>
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => {
                setError(null)
                setNotice(null)
                setStep({ name: 'email' })
              }}
            >
              Use a different email
            </button>
          </div>
        </form>
      )}
    </main>
  )
}
