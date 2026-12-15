import type { MouseEvent, ReactNode } from 'react'
import { navigate } from '../lib/router.ts'

// An in-app link: a real <a href>, so it can be opened in a new tab or copied, that switches pages
// without reloading on a plain click.
export default function Link({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(to)
  }
  return (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  )
}
