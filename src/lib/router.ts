import { useSyncExternalStore } from 'react'

// A tiny path router (#13): the address bar is the state. Workers static assets serve index.html
// for any unknown path (wrangler.jsonc not_found_handling), so a reload or a shared link works.
const CHANGE = 'reading-rangers:navigate'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange)
  window.addEventListener(CHANGE, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(CHANGE, onChange)
  }
}

/** The current pathname; re-renders on back/forward and on navigate(). */
export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname)
}

/** Goes to an in-app path, adding a history entry, and scrolls to the top. */
export function navigate(path: string): void {
  if (path === window.location.pathname) return
  window.history.pushState(null, '', path)
  window.scrollTo(0, 0)
  window.dispatchEvent(new Event(CHANGE))
}
