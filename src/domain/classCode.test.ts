import { describe, expect, it } from 'vitest'
import { familiesLinkedText, formatCodeInput, isCompleteCode, otherAdultsText, parseClaimResult } from './classCode.ts'

describe('formatCodeInput', () => {
  it('upper-cases and adds a dash after three characters', () => {
    expect(formatCodeInput('abc234')).toBe('ABC-234')
  })
  it('keeps short input without a dash', () => {
    expect(formatCodeInput('ab')).toBe('AB')
    expect(formatCodeInput('abc')).toBe('ABC')
    expect(formatCodeInput('abcd')).toBe('ABC-D')
  })
  it('drops spaces, dashes and punctuation', () => {
    expect(formatCodeInput(' ab c-2 3.4 ')).toBe('ABC-234')
  })
  it('re-formats its own output without change', () => {
    expect(formatCodeInput(formatCodeInput('xyz789'))).toBe('XYZ-789')
  })
  it('stops at six characters', () => {
    expect(formatCodeInput('ABC2345678')).toBe('ABC-234')
  })
  it('drops look-alike characters codes never use', () => {
    expect(formatCodeInput('O0I1abc')).toBe('ABC')
  })
  it('returns empty for empty input', () => {
    expect(formatCodeInput('')).toBe('')
  })
})

describe('parseClaimResult', () => {
  it('reads a success', () => {
    expect(parseClaimResult({ ok: true, student_id: 'x', first_name: 'Maya', last_name: 'Ng', class_name: 'Ms. Rivera', school_name: 'Lincoln' })).toEqual({
      ok: true,
      firstName: 'Maya',
      className: 'Ms. Rivera',
      schoolName: 'Lincoln',
    })
  })
  it('reads a refusal', () => {
    expect(parseClaimResult({ ok: false, message: 'Too many tries.' })).toEqual({ ok: false, message: 'Too many tries.' })
  })
  it('throws on anything else', () => {
    expect(() => parseClaimResult(null)).toThrow()
    expect(() => parseClaimResult({ ok: true })).toThrow()
    expect(() => parseClaimResult({ ok: false })).toThrow()
    expect(() => parseClaimResult('ok')).toThrow()
  })
})

describe('isCompleteCode', () => {
  it('is true only for six characters', () => {
    expect(isCompleteCode('ABC-234')).toBe(true)
    expect(isCompleteCode('ABC-23')).toBe(false)
    expect(isCompleteCode('')).toBe(false)
  })
})

describe('otherAdultsText', () => {
  it('says nothing when nobody else is linked', () => {
    expect(otherAdultsText(0)).toBeNull()
  })
  it('uses the singular for one', () => {
    expect(otherAdultsText(1)).toBe('Also linked: 1 other adult')
  })
  it('uses the plural for more', () => {
    expect(otherAdultsText(3)).toBe('Also linked: 3 other adults')
  })
})

describe('familiesLinkedText', () => {
  it('counts linked children', () => {
    expect(familiesLinkedText(18, 22)).toBe('18 of 22 children have a family linked.')
  })
  it('handles none and all', () => {
    expect(familiesLinkedText(0, 1)).toBe('0 of 1 child has a family linked.')
    expect(familiesLinkedText(5, 5)).toBe('All 5 children have a family linked.')
    expect(familiesLinkedText(1, 1)).toBe('The child has a family linked.')
  })
  it('handles an empty class', () => {
    expect(familiesLinkedText(0, 0)).toBe('No students in this class yet.')
  })
})
