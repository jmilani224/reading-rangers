import Wordmark from '../components/Wordmark.tsx'

// Shown when someone opens the sign-in link from their email (#5, #18). The link is only used when
// they tap the button: work and school email systems open every link in a hidden browser to check
// it for danger, and using the link on page load let that hidden browser spend it (and with it the
// emailed code). A person taps; a scanner does not.
export default function FinishSignIn({
  checking,
  onFinish,
  onUseCode,
}: {
  checking: boolean
  onFinish: () => void
  onUseCode: () => void
}) {
  return (
    <main className="page narrow">
      <h1>
        <Wordmark />
      </h1>
      <section className="stack">
        <h2>Finish signing in</h2>
        <p>Tap the button to sign in on this device.</p>
        {checking && <p role="status">Signing you in…</p>}
        <button type="button" className="primary" onClick={onFinish} disabled={checking}>
          Finish signing in
        </button>
        <button type="button" className="link" onClick={onUseCode} disabled={checking}>
          Get a new code instead
        </button>
      </section>
    </main>
  )
}
