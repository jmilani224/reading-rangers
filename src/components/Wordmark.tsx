// The Reading Rangers wordmark (#15): a gold mark (an open book with a peak and a star, the trail
// the reader climbs) beside the name in the display face. The mark is decorative; the name is the
// accessible text. A placeholder until a logo is designed (brand.md "Open").
export default function Wordmark({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={onDark ? 'wordmark on-dark' : 'wordmark'}>
      <svg className="wordmark-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <path d="M3 25c4.5-2.5 8.5-2.5 13 0 4.5-2.5 8.5-2.5 13 0" />
        <path d="M7 20l9-11 9 11" />
        <circle cx="16" cy="4.5" r="2" />
      </svg>
      <span className="wordmark-name">Reading Rangers</span>
    </span>
  )
}
