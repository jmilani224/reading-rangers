# App state

What is actually built today. Update it in the same PR as any change to what users can do.

_Last updated: 2026-12-09_

## Built

- App skeleton (#3): a Vite + React + TypeScript single-page app. It reads the Supabase URL and
  anon key from `VITE_` settings and shows a setup error on the page when they are missing.
- Email sign-in (#5): no passwords. An adult enters their email, Supabase emails a sign-in link
  (and a code, once the email templates carry one, see `docs/DEPLOY.md` step 5), and the first
  sign-in creates the account. Opening the link shows a "Finish signing in" button, so work email
  scanners that open links cannot use up the sign-in. Sign-out is for this device only. Expired or mistyped codes and
  links show a plain-words error. Signed in, the home page shows their name (editable; teachers
  see it) and what the account can do: district admin, school admin or teacher at a school,
  number of linked children. The database refuses a display name with leading, trailing or only
  whitespace, or clearing a name once set. Until custom email (#18), only members of the Supabase team receive sign-in emails.
- Hosting (#2): live at https://reading-rangers.app (Cloudflare Workers Builds from `main`).
- Database schema (#4): schools, staff, events, classes with join codes, students, parent links,
  reading logs and teacher class sessions, with RLS so each adult sees only their own children,
  class or school. Applied to the Supabase project on 2026-12-09. Only the home page reads it so
  far (your own profile, roles and child links).
- Project workflow: `/pm`, `/ship`, `/designer`, the code-reviewer and rls-auditor agents, the
  review gate (stop hook and CI job), and the backlog.

## Not built

Everything in `docs/pm/REQUIREMENTS.md`.
