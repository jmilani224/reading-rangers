// The app's pages and their paths (#13). Pure: turns a pathname into a route and back, so links and
// the page switch in App.tsx agree. Which pages a person may open is decided by RLS, not here: a
// route only says what was asked for (CLAUDE.md rule 2).

export type Route =
  | { page: 'home' }
  | { page: 'district' }
  | { page: 'school'; slug: string }
  | { page: 'class'; slug: string; classId: string }
  | { page: 'log' }
  | { page: 'child'; studentId: string }
  | { page: 'not-found'; path: string }

// Same shape as the schools.slug check in the #4 migration.
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Reads a pathname such as `/school/lincoln-elementary/`. Trailing slashes are ignored. */
export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter((part) => part !== '')
  if (parts.length === 0) return { page: 'home' }
  if (parts.length === 1 && parts[0] === 'district') return { page: 'district' }
  if (parts.length === 1 && parts[0] === 'log') return { page: 'log' }
  if (parts.length === 2 && parts[0] === 'child' && UUID.test(parts[1].toLowerCase())) {
    return { page: 'child', studentId: parts[1].toLowerCase() }
  }
  if ((parts.length === 2 || parts.length === 4) && parts[0] === 'school') {
    let slug: string
    try {
      slug = decodeURIComponent(parts[1]).toLowerCase()
    } catch {
      return { page: 'not-found', path: pathname }
    }
    if (!SLUG.test(slug)) return { page: 'not-found', path: pathname }
    if (parts.length === 2) return { page: 'school', slug }
    const classId = parts[3].toLowerCase()
    if (parts[2] === 'class' && UUID.test(classId)) return { page: 'class', slug, classId }
  }
  return { page: 'not-found', path: pathname }
}

export function routePath(route: Exclude<Route, { page: 'not-found' }>): string {
  switch (route.page) {
    case 'home':
      return '/'
    case 'district':
      return '/district'
    case 'school':
      return `/school/${route.slug}`
    case 'class':
      return `/school/${route.slug}/class/${route.classId}`
    case 'log':
      return '/log'
    case 'child':
      return `/child/${route.studentId}`
  }
}

/**
 * A web address name for a school, from its name: "St. Mary's Elementary" becomes
 * "st-marys-elementary". Accents are dropped ("José" to "jose"). Returns '' when nothing usable is
 * left, so the form asks for one. The database checks the shape and uniqueness again.
 */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
}

export function isSlug(value: string): boolean {
  return SLUG.test(value)
}
