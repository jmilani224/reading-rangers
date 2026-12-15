import { describe, expect, it } from 'vitest'
import { describeAccess } from './access.ts'

const none = { active: 0, pending: 0 }

describe('describeAccess', () => {
  it('returns nothing for a brand-new account', () => {
    expect(describeAccess({ isDistrictAdmin: false, staff: [], linkedChildren: none })).toEqual([])
  })

  it('lists district, then schools alphabetically with admin before teacher, then children', () => {
    const lines = describeAccess({
      isDistrictAdmin: true,
      staff: [
        { schoolId: 'oak', schoolName: 'Oak Elementary', schoolSlug: 'oak-elementary', role: 'teacher' },
        { schoolId: 'maple', schoolName: 'maple Elementary', schoolSlug: 'maple-elementary', role: 'teacher' },
        { schoolId: 'oak', schoolName: 'Oak Elementary', schoolSlug: 'oak-elementary', role: 'admin' },
      ],
      linkedChildren: { active: 2, pending: 1 },
    }).map((line) => line.text)
    expect(lines).toEqual([
      'District admin for every school',
      'Teacher at maple Elementary',
      'School admin at Oak Elementary',
      'Teacher at Oak Elementary',
      'Parent of 2 children',
      '1 child link is waiting for the school to approve',
    ])
  })

  it('uses singular and plural correctly', () => {
    const one = describeAccess({ isDistrictAdmin: false, staff: [], linkedChildren: { active: 1, pending: 0 } })
    expect(one.map((line) => line.text)).toEqual(['Parent of 1 child'])
    const pending = describeAccess({ isDistrictAdmin: false, staff: [], linkedChildren: { active: 0, pending: 3 } })
    expect(pending.map((line) => line.text)).toEqual(['3 child links are waiting for the school to approve'])
  })

  it('drops duplicate staff rows and gives every line a unique key', () => {
    const lines = describeAccess({
      isDistrictAdmin: false,
      staff: [
        { schoolId: 'oak', schoolName: 'Oak Elementary', schoolSlug: 'oak-elementary', role: 'teacher' },
        { schoolId: 'oak', schoolName: 'Oak Elementary', schoolSlug: 'oak-elementary', role: 'teacher' },
      ],
      linkedChildren: { active: 1, pending: 1 },
    })
    expect(lines.map((line) => line.text)).toEqual([
      'Teacher at Oak Elementary',
      'Parent of 1 child',
      '1 child link is waiting for the school to approve',
    ])
    expect(new Set(lines.map((line) => line.key)).size).toBe(lines.length)
  })

  it('keeps two schools that share a name apart', () => {
    const lines = describeAccess({
      isDistrictAdmin: false,
      staff: [
        { schoolId: 'one', schoolName: 'Lincoln Elementary', schoolSlug: 'lincoln-elementary', role: 'teacher' },
        { schoolId: 'two', schoolName: 'Lincoln Elementary', schoolSlug: 'lincoln-elementary', role: 'teacher' },
      ],
      linkedChildren: none,
    })
    expect(lines).toHaveLength(2)
    expect(new Set(lines.map((line) => line.key)).size).toBe(2)
  })

  it('links the district page and school setup for admins, not for teachers or parents', () => {
    const lines = describeAccess({
      isDistrictAdmin: true,
      staff: [
        { schoolId: 'oak', schoolName: 'Oak', schoolSlug: 'oak', role: 'admin' },
        { schoolId: 'oak', schoolName: 'Oak', schoolSlug: 'oak', role: 'teacher' },
      ],
      linkedChildren: { active: 1, pending: 0 },
    })
    expect(lines.map((line) => line.link)).toEqual(['/district', '/school/oak', undefined, undefined])
  })

  it('does not mutate the input', () => {
    const staff = [
      { schoolId: 'b', schoolName: 'B', schoolSlug: 'b', role: 'teacher' as const },
      { schoolId: 'a', schoolName: 'A', schoolSlug: 'a', role: 'teacher' as const },
    ]
    describeAccess({ isDistrictAdmin: false, staff, linkedChildren: none })
    expect(staff.map((row) => row.schoolName)).toEqual(['B', 'A'])
  })
})
