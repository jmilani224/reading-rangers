# App state

What is actually built today. Update it in the same PR as any change to what users can do.

_Last updated: 2026-12-15_

## Built

- App skeleton (#3): a Vite + React + TypeScript single-page app. It reads the Supabase URL and
  anon key from `VITE_` settings and shows a setup error on the page when they are missing.
- Email sign-in (#5): no passwords. An adult enters their email and gets a code and a sign-in
  link (sent through Brevo, #18; delivery to work addresses still being tested); the first
  sign-in creates the account. Opening the link shows a "Finish signing in" button, so email
  scanners that only open links do not use up the sign-in. A link opened while already signed
  in is not used, and the home page says so. Sign-out is for this device only. Expired or mistyped codes and links show a
  plain-words error. Signed in, the home page shows their name (editable; teachers see it) and
  what the account can do: district admin, school admin or teacher at a school, number of linked
  children. The database refuses a display name with leading, trailing or only whitespace, or
  clearing a name once set.
- Staff invites (#13, database only so far): a school admin's invite becomes a teacher or school
  admin role when that person signs in with the invited email (by emailed code or link), shown
  as a notice on the home page. Staff CSV invites exist as a database function; the staff page
  that calls it is not built yet.
- Pages and district setup (#13): the app has page addresses (`/`, `/district`,
  `/school/<web address>`), and the home page links each admin role to its page. The district
  page (district admin only) lists schools, adds a school (name, web address, time zone),
  invites a school admin by email (no email is sent; "Copy sign-in instructions" gives text to
  send yourself), cancels pending invites and removes a school admin.
- School setup (#13, school admins and the district admin): on `/school/<web address>`,
  1. create or edit the event (name, dates, goal, daily limit);
  2. import the roster from a CSV file or pasted text, with a preview from the database's dry
     run (columns found, columns ignored and never sent, what will change, or the rows to fix),
     then mark students missing from a re-import as left;
  3. a sign-off checklist (students, classes without a signed-in teacher, empty classes), and
     approve or reopen the roster.
  Teachers and parents who open the page are told it is for school admins. Classes, the class
  page, the staff step and the teacher home are not built yet.
- Hosting (#2): live at https://reading-rangers.app (Cloudflare Workers Builds from `main`).
- Database schema (#4): schools, staff, events, classes with join codes, students, parent links,
  reading logs and teacher class sessions, with RLS so each adult sees only their own children,
  class or school. Applied to the Supabase project on 2026-12-09. Only the home page reads it so
  far (your own profile, roles and child links).
- Project workflow: `/pm`, `/ship`, `/designer`, the code-reviewer and rls-auditor agents, the
  review gate (stop hook and CI job), and the backlog.

## Not built

Everything in `docs/pm/REQUIREMENTS.md`.
