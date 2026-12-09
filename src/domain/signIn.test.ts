import { describe, expect, it } from 'vitest'
import {
  cleanSignInCode,
  describeAuthError,
  looksLikeEmail,
  normalizeEmail,
  readAuthRedirectError,
  readSignInLink,
} from './signIn.ts'

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Pat.Lee@Example.COM ')).toBe('pat.lee@example.com')
  })
})

describe('looksLikeEmail', () => {
  it.each(['pat@example.com', 'a.b+kids@school.k12.us'])('accepts %s', (email) => {
    expect(looksLikeEmail(email)).toBe(true)
  })
  it.each(['', 'pat', 'pat@', 'pat@example', '@example.com', 'pat lee@example.com', 'pat@@example.com'])(
    'rejects %j',
    (email) => {
      expect(looksLikeEmail(email)).toBe(false)
    },
  )
})

describe('cleanSignInCode', () => {
  it('keeps a plain six-digit code', () => {
    expect(cleanSignInCode('123456')).toBe('123456')
  })
  it('strips spaces, dashes and surrounding text from a paste', () => {
    expect(cleanSignInCode(' 123 456 ')).toBe('123456')
    expect(cleanSignInCode('123-456')).toBe('123456')
    expect(cleanSignInCode('Your code: 123456')).toBe('123456')
  })
  it('keeps leading zeros', () => {
    expect(cleanSignInCode('012345')).toBe('012345')
  })
  it('allows up to ten digits and cuts anything longer', () => {
    expect(cleanSignInCode('12345678')).toBe('12345678')
    expect(cleanSignInCode('123456789012')).toBe('1234567890')
  })
  it('returns null when too short to be a code', () => {
    expect(cleanSignInCode('')).toBeNull()
    expect(cleanSignInCode('12345')).toBeNull()
    expect(cleanSignInCode('abcdef')).toBeNull()
  })
})

describe('readAuthRedirectError', () => {
  it('returns null for an empty URL or a successful sign-in', () => {
    expect(readAuthRedirectError('', '')).toBeNull()
    expect(readAuthRedirectError('', '#access_token=abc&refresh_token=def&type=magiclink')).toBeNull()
    expect(readAuthRedirectError('?token_hash=abc&type=email', '')).toBeNull()
  })
  it('reads an expired-link error from the hash and explains it', () => {
    const result = readAuthRedirectError(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    )
    expect(result).toEqual({
      code: 'otp_expired',
      message: 'That code or link did not work. It may be mistyped, expired or already used. Check it, or ask for a new one.',
    })
  })
  it('reads an error from the query string, which wins over the hash', () => {
    expect(readAuthRedirectError('?error=server_error&error_description=From+query', '#error_description=From+hash')).toEqual({
      code: 'server_error',
      message: 'From query',
    })
  })
  it('falls back to the error name, then to Auth’s description', () => {
    expect(readAuthRedirectError('', '#error=server_error&error_description=Database+down')).toEqual({
      code: 'server_error',
      message: 'Database down',
    })
    expect(readAuthRedirectError('', 'error_description=Odd+failure')).toEqual({
      code: 'unknown',
      message: 'Odd failure',
    })
  })
})

describe('readSignInLink', () => {
  it('reads a token hash and type', () => {
    expect(readSignInLink('?token_hash=pkce_abc123&type=email')).toEqual({ tokenHash: 'pkce_abc123', type: 'email' })
    expect(readSignInLink('?token_hash=abc&type=signup')).toEqual({ tokenHash: 'abc', type: 'signup' })
    expect(readSignInLink('?token_hash=abc&type=magiclink')).toEqual({ tokenHash: 'abc', type: 'magiclink' })
  })
  it('defaults the type to email', () => {
    expect(readSignInLink('?token_hash=abc')).toEqual({ tokenHash: 'abc', type: 'email' })
  })
  it('ignores links that are not sign-in links', () => {
    expect(readSignInLink('')).toBeNull()
    expect(readSignInLink('?token_hash=')).toBeNull()
    expect(readSignInLink('?token_hash=abc&type=recovery')).toBeNull()
    expect(readSignInLink('?token_hash=abc&type=invite')).toBeNull()
  })
})

describe('describeAuthError', () => {
  it('explains rate limits in plain words', () => {
    expect(describeAuthError('over_email_send_rate_limit')).toMatch(/wait a few minutes/i)
  })
  it('falls back to Auth’s message for an unknown code', () => {
    expect(describeAuthError('something_new', 'Auth said no')).toBe('Auth said no')
  })
  it('never returns an empty message', () => {
    expect(describeAuthError(undefined, '   ')).toBe('Something went wrong signing in. Try again in a moment.')
    expect(describeAuthError(null)).toBe('Something went wrong signing in. Try again in a moment.')
  })
})
