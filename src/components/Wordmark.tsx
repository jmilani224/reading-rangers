// The Reading Rangers wordmark (#15): the name on one line in the display face, no mark (Joel,
// 2026-12-18). On purple, "Rangers" is gold; on white the whole name is one color, because gold
// text on white is unreadable and a second purple sits too close to the ink.
export default function Wordmark({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={onDark ? 'wordmark on-dark' : 'wordmark'}>
      Reading <span className="wordmark-accent">Rangers</span>
    </span>
  )
}
