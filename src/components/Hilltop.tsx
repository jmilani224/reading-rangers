import type { ReactNode } from 'react'

// Flourish 1 (#15, brand.md): the deep-purple hilltop band with its curved lower edge and the gold
// trail winding across it. Only for screens families see every day (sign-in, home, logging
// minutes); utility and admin pages stay plain. The trail here is decoration: a progress trail
// that fills with minutes comes with #7.
export default function Hilltop({ children }: { children: ReactNode }) {
  return (
    <div className="hilltop">
      <div className="hilltop-content">{children}</div>
      <svg className="hilltop-art" viewBox="0 0 375 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path className="hilltop-ground" d="M0 0h375v40c-60 24-120 30-190 18S50 40 0 52z" />
        <path className="hilltop-trail" d="M-4 34c40 10 80 12 120 2s90-20 140-6 90 12 124 2" />
      </svg>
    </div>
  )
}
