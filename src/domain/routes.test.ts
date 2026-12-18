import { describe, expect, it } from 'vitest'
import { isSlug, parseRoute, routePath, slugify } from './routes.ts'

describe('parseRoute', () => {
  it('reads the home page', () => {
    expect(parseRoute('/')).toEqual({ page: 'home' })
    expect(parseRoute('')).toEqual({ page: 'home' })
  })

  it('reads the district page, with or without a trailing slash', () => {
    expect(parseRoute('/district')).toEqual({ page: 'district' })
    expect(parseRoute('/district/')).toEqual({ page: 'district' })
  })

  it('reads a school page and lower-cases its slug', () => {
    expect(parseRoute('/school/lincoln-elementary')).toEqual({ page: 'school', slug: 'lincoln-elementary' })
    expect(parseRoute('/school/Lincoln/')).toEqual({ page: 'school', slug: 'lincoln' })
  })

  it('reads a class page by its id', () => {
    const id = '0a1b2c3d-0000-4000-8000-00000000abcd'
    expect(parseRoute(`/school/oak/class/${id}`)).toEqual({ page: 'class', slug: 'oak', classId: id })
    expect(parseRoute(`/school/oak/class/${id.toUpperCase()}/`)).toEqual({ page: 'class', slug: 'oak', classId: id })
    expect(parseRoute('/school/oak/class/123')).toEqual({ page: 'not-found', path: '/school/oak/class/123' })
    expect(parseRoute(`/school/oak/room/${id}`)).toEqual({ page: 'not-found', path: `/school/oak/room/${id}` })
  })

  it('reads Log reading and a child page', () => {
    const id = '0a1b2c3d-0000-4000-8000-00000000abcd'
    expect(parseRoute('/log/')).toEqual({ page: 'log' })
    expect(parseRoute(`/child/${id.toUpperCase()}`)).toEqual({ page: 'child', studentId: id })
    expect(parseRoute('/child/maya')).toEqual({ page: 'not-found', path: '/child/maya' })
    expect(parseRoute(`/log/${id}`)).toEqual({ page: 'not-found', path: `/log/${id}` })
  })

  it('refuses anything else', () => {
    for (const path of ['/school', '/school/', '/school/a b', '/school/-x', '/school/a/b', '/districts', '/school/%E0%A4%A']) {
      expect(parseRoute(path)).toEqual({ page: 'not-found', path })
    }
  })

  it('round-trips with routePath', () => {
    for (const route of [
      { page: 'home' },
      { page: 'district' },
      { page: 'school', slug: 'oak-park' },
      { page: 'class', slug: 'oak-park', classId: '0a1b2c3d-0000-4000-8000-00000000abcd' },
      { page: 'log' },
      { page: 'child', studentId: '0a1b2c3d-0000-4000-8000-00000000abcd' },
    ] as const) {
      expect(parseRoute(routePath(route))).toEqual(route)
    }
  })
})

describe('slugify', () => {
  it('makes a web address name from a school name', () => {
    expect(slugify('Lincoln Elementary')).toBe('lincoln-elementary')
    expect(slugify("St. Mary's Elementary")).toBe('st-marys-elementary')
    expect(slugify('St. Mary’s')).toBe('st-marys')
    expect(slugify('  José   Martí  K-8 ')).toBe('jose-marti-k-8')
  })

  it('returns an empty string when nothing usable is left', () => {
    expect(slugify('!!!')).toBe('')
    expect(slugify('')).toBe('')
  })

  it('keeps it short without a trailing dash', () => {
    const slug = slugify(`${'a'.repeat(59)} b`)
    expect(slug.length).toBeLessThanOrEqual(60)
    expect(slug.endsWith('-')).toBe(false)
    expect(isSlug(slug)).toBe(true)
  })
})

describe('isSlug', () => {
  it('matches the database shape', () => {
    expect(isSlug('oak-park-2')).toBe(true)
    expect(isSlug('Oak')).toBe(false)
    expect(isSlug('oak--park')).toBe(false)
    expect(isSlug('')).toBe(false)
  })
})
