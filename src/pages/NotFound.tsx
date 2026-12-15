import AppShell from '../components/AppShell.tsx'
import Link from '../components/Link.tsx'

export default function NotFound() {
  return (
    <AppShell>
      <h1>Page not found</h1>
      <p>There is no page at this address.</p>
      <p>
        <Link to="/">Go to your home page</Link>
      </p>
    </AppShell>
  )
}
