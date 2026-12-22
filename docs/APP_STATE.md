# App state

What is actually built today. Update it in the same PR as any change to what users can do.

_Last updated: 2026-12-19_

## Built

- Look and brand (#15): every page uses the brand tokens in `src/styles/tokens.css` (school
  purple and gold, Bricolage Grotesque headings, Atkinson Hyperlegible Next body text, both
  self-hosted). Signed-in pages have a purple app bar with the Reading Rangers wordmark; the
  sign-in page opens with the purple hilltop band and gold trail. Rules:
  `.claude/skills/designer/references/brand.md`.
- App skeleton (#3): a Vite + React + TypeScript single-page app. It reads the Supabase URL and
  anon key from `VITE_` settings and shows a setup error on the page when they are missing.
- Email sign-in (#5): no passwords. Once the #20 hook is on (docs/DEPLOY.md step 5), Supabase
  refuses any password session, even one made through its API. An adult enters their email and gets a code and a sign-in
  link (sent through Brevo, #18; delivery to work addresses still being tested); the first
  sign-in creates the account. Opening the link shows a "Finish signing in" button, so email
  scanners that only open links do not use up the sign-in. A link opened while already signed
  in is not used, and the home page says so. Sign-out is for this device only. Expired or mistyped codes and links show a
  plain-words error. Signed in, the home page shows their name (editable; teachers see it) and
  what the account can do: district admin, school admin or teacher at a school, number of linked
  children. The database refuses a display name with leading, trailing or only whitespace, or
  clearing a name once set.
- An account's email cannot be changed (#25): the database refuses Supabase Auth's email-change
  request and confirmation, so nobody can move a teacher's address onto their own account and
  claim that teacher's staff invites. A typo is fixed by hand in SQL (docs/DEPLOY.md step 5).
- Staff invites (#13): a school admin's invite becomes a teacher or school
  admin role when that person signs in with the invited email (by emailed code or link), shown
  as a notice on the home page.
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
  3. classes: each with grade, student count, teachers and class code; add a class. Each class
     has a page (`/school/<web address>/class/<id>`) to rename it, change its grade, make a new
     code, assign or unassign teachers, and edit, move, add, or mark students as left or back;
  4. staff: teachers and the classes they teach, remove a teacher, invite one by email (with a
     class), invite many from a staff CSV (preview first), copy sign-in instructions, cancel an
     invite; school admins listed read only;
  5. a sign-off checklist (students, classes without a signed-in teacher, empty classes), and
     approve or reopen the roster, showing who approved it and when.
  Teachers and parents who open these pages are told they are for school admins.
- Teacher home (#13): a teacher's home page shows each class they are assigned to, with its
  school, event, grade, class code, whether the roster is signed off, and active students (first and last name, grade), read only.
- Class codes (#6): on the home page a signed-in adult links a child by typing the class code and
  the child's first and last name as the school has them (case, accents, spaces and punctuation
  ignored; not nicknames). Codes work once the school admin signs off the roster and until the
  event's edit window closes. Every wrong answer gets the same message; 5 failed tries in 15 minutes
  pause linking for that account, and 30 failed tries in an hour from any accounts pause that class
  code for an hour (#22; a new code from the school admin starts fresh); a child can have 4 adults and an adult 8 children; the adult must have set their
  name. "Your children" lists each linked child (grade, class, school, how many other adults are
  linked, not who) with Unlink. Teachers (on their home page) and school admins (on the class page)
  see which adults are linked to each child and can remove one; a removed adult cannot link that
  child again (no page undoes a removal yet; it takes a database edit).
- Logging minutes (#7): a parent's home page opens with the hilltop showing the family's total
  minutes and a card per linked child with a progress trail (gold fills in toward a flag at the
  goal), minutes of goal and a gentle pace line ("About 15 minutes a day reaches the goal"). The
  gold Log reading button (`/log`) picks one or more children, Today, Yesterday or another day of
  the event, and the minutes (minus and plus in 5s, quick amounts 10 to 60), shows minutes already
  logged that day, and saves one entry per child, all or nothing. Back home, "+30" rises into the
  hilltop and each trail walks to its new total (sparkles at 25/50/75/100%, the flag waves at the
  goal; reduced motion shows the end state). Each child's page (`/child/<id>`) shows their trail,
  the goal with Change goal (or the school's goal), and every entry by day, marked You, Another
  adult or Class reading, with Edit (minutes) and Delete. The database enforces every rule: days
  from the event start to today in the school's time zone, the daily limit across all entries,
  edits and goal changes until the edit window closes; before the event, home shows the start
  date. Teachers' home pages show each student's minutes and percent of goal (totals only).
- Hosting (#2): live at https://reading-rangers.app (Cloudflare Workers Builds from `main`).
- Database schema (#4): schools, staff, events, classes with join codes, students, parent links,
  reading logs and teacher class sessions, with RLS so each adult sees only their own children,
  class or school. Applied to the Supabase project on 2026-12-09.
- Project workflow: `/pm`, `/ship`, `/designer`, the code-reviewer and rls-auditor agents, the
  review gate (stop hook and CI job), and the backlog.

## Not built

Everything in `docs/pm/REQUIREMENTS.md`.
