// The Reading Rangers wordmark (#15, decided by Joel 2026-12-18): a gold badge with the trail's
// pennant, then the name on one line in the display face. On purple, "Rangers" is gold; on white
// the whole name is one color, because gold text on white is unreadable and a second purple sits
// too close to the ink. The badge is decorative; the name is the accessible text.
export default function Wordmark({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={onDark ? 'wordmark on-dark' : 'wordmark'}>
      <svg className="wordmark-badge" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <circle className="wordmark-badge-disc" cx="16" cy="16" r="16" />
        <rect className="wordmark-badge-icon" x="10.48" y="6.88" width="2.88" height="20.4" rx="1.44" />
        <path className="wordmark-badge-icon wordmark-badge-pennant" d="M13.36 7.96 24.88 13 13.36 18.04Z" />
      </svg>
      <span className="wordmark-name">
        Reading <span className="wordmark-accent">Rangers</span>
      </span>
    </span>
  )
}
