# Spec: data model and RLS (#4)

Status: **SPEC_APPROVED** by Joel, 2026-12-01.

## Why

Every feature after sign-in (class codes, logging minutes, goals, leaderboards, roster setup)
reads and writes these tables. The data is about children, so the privacy rules are part of the
schema, not something added later. This spec fixes the tables, who can see and change each row,
and how isolation is tested.

## Assumptions (the PTA has not replied yet)

The PTA has not answered the requirements doc (#16). Joel's call on 2026-12-01: build on sensible
assumptions and write them down. Each one below can be changed later with an ordinary migration;
the ones marked **(costly to change)** are worth confirming before the first real roster goes in.

| # | Assumption | If it turns out wrong |
|---|------------|-----------------------|
| A1 | One read-a-thon **event** per school per year. Classes and students belong to an event; next year's roster is a new import, and parents link again. | A multi-year student identity would need a later migration. Cheap now, as there is no data. |
| A2 | The roster holds only **first name, last name, grade (K-5) and class/teacher**. No birthdates, student ids or photos. | Adding a column is easy. Removing data already collected is the hard direction, so we start minimal. |
| A3 | **Students never log in.** Only adults have accounts: parents, teachers, school admins (the PTA project lead), and a district admin (Joel). | **(costly to change)** COPPA work if children ever get accounts. |
| A4 | **Payments are paused** (Joel, 2026-12-01). No donation or sponsor tables in this item. #10 and #14 add them later, each with `school_id` and the same rules. | None. Additive. |
| A5 | **Event dates** live on the event and the **time zone** on the school, both entered by the admin. Default time zone `America/Chicago` until the district's is confirmed. "Today" for logging means today in the school's time zone. | Admin edits the school or event. |
| A6 | Minutes can be **logged for any day from the event start to today**, never a future day, and **edited or deleted until 7 days after the event ends**. | A column on the event (`edit_grace_days`), so a change is a data edit, not code. |
| A7 | A **daily cap of 300 minutes per student** (all entries for that day added together, so one entry can be at most the cap too), from the requirements doc's typo/gaming example. Teacher sessions count toward the cap. | `events.daily_cap_minutes`. |
| A8 | **Teacher sessions count toward each student's goal**, and a home entry for the same day also counts (no de-duplication). A session adds one entry per student; the teacher can untick absent students. | Rule lives in one database function. |
| A9 | **Goals are per student**, entered by a parent or the admin. Each event has a default goal (e.g. 600 minutes) used until a parent sets one. Class, grade and school goals are not in this item. | Add columns or a goals table later. |
| A10 | **Class code linking** (decided: "class code is enough") is done by a database function in #6. This item only stores links and makes sure nobody can create one by writing to the table directly. The requirements doc's concern (a code lets anyone claim any child) is handled in #6's spec, not here. | #6 decides; the table already has a `status` column for an approval step. |
| A11 | **Two parents (or a grandparent)** can link to the same child, and one parent can link several children. | None. Many-to-many from the start. |
| A12 | A teacher sees **only their own class**: students, minutes, the class code, and which adults are linked to which child in that class. Not other classes, not school leaderboards. | Policy change. |
| A15 | Children **appear on leaderboards by default** (first name, last initial, signed-in adults at their school only), and a parent can hide their child. This follows the requirements doc, but it is opt-out, and FERPA treats names as directory information, so the PTA should confirm. | Flip the column default to hidden. |
| A16 | **Grade is stored on each student**, as well as on the class, so a combined K/1 class still ranks each child in their own grade. | None. |
| A13 | **Student data is deleted after the event**: the admin can delete an event and everything under it. The retention date is for the PTA/district to set; until then, nothing is deleted automatically. | Question added to the PTA list. |
| A14 | **One Supabase project for all schools**, separated by `school_id` and RLS, not a project per school. | **(costly to change)** but matches CLAUDE.md rule 3 and keeps cost at one project. |

## What changes

New migrations under `supabase/migrations/`, isolation tests under `supabase/tests/`, generated
types in `src/lib/database.types.ts`, and `createClient<Database>` in `src/lib/supabase.ts`. No new
screens. `docs/APP_STATE.md` gets a line that the schema exists.

## Tables

All ids are `uuid` (`gen_random_uuid()`), all tables have `created_at timestamptz default now()`,
and **every school-owned table has `school_id uuid not null references schools`**, filled by the
database from the parent row, never trusted from the client (rule 4).

| Table | Columns (beyond id, school_id, created_at) | Notes |
|-------|--------------------------------------------|-------|
| `schools` | `name`, `slug` (unique), `timezone` (default `America/Chicago`) | No `school_id`; it is the school. |
| `profiles` | `id` = `auth.users.id`, `display_name` | One per adult account, created by a trigger on sign-up. Email stays in `auth.users`. |
| `district_admins` | `user_id` | Joel. Can create schools and school admins. Written only with the service key or SQL editor. |
| `school_staff` | `user_id`, `role` (`admin` \| `teacher`) | Unique (`user_id`, `school_id`, `role`). |
| `events` | `name`, `starts_on`, `ends_on`, `default_goal_minutes` (600), `daily_cap_minutes` (300), `edit_grace_days` (7) | Check `ends_on >= starts_on`. |
| `classes` | `event_id`, `name` (e.g. "Ms. Rivera"), `grade` (0 = K to 5, the class's main grade) | Check grade between 0 and 5. |
| `class_teachers` | `class_id`, `user_id` | A class can have more than one teacher. |
| `class_codes` | `class_id` (unique), `code` (unique, 6 characters, no look-alike letters) | Separate table so the code is visible only to staff, never to parents. Generated by the database. |
| `students` | `class_id`, `first_name`, `last_name`, `grade` (0 to 5), `goal_minutes` (null = event default), `hide_from_leaderboards` (false), `active` (true) | Inactive students (left the school) keep their minutes but stop appearing. |
| `parent_links` | `user_id`, `student_id`, `status` (`active` \| `pending`) | Unique (`user_id`, `student_id`). |
| `class_sessions` | `class_id`, `read_on`, `minutes`, `logged_by` | One row per teacher session. |
| `reading_logs` | `student_id`, `read_on` (date), `minutes` (at least 1; the upper limit is the event's daily cap), `logged_by` (nullable after account deletion), `class_session_id` (nullable), `updated_at` | The one source for every minute total. |

Indexes on every foreign key and on each column a policy filters by (`school_id`, `class_id`,
`student_id`, `user_id`), plus (`student_id`, `read_on`) for the daily cap.

## Who sees and changes what

Helper functions, `security definer`, `stable`, `set search_path = ''`, each checking
`auth.uid()` itself: `is_district_admin()`, `is_school_admin(school_id)`,
`teaches_class(class_id)`, `is_parent_of(student_id)` (active links only).

"Admin" below means the school's admin or a district admin.

| Table | SELECT | INSERT / UPDATE / DELETE |
|-------|--------|--------------------------|
| `schools` | Anyone linked to it (staff or parent of a student there); district admin all | District admin |
| `profiles` | Own row; admin for staff and parents in their school; teacher for parents linked to their class | Own `display_name` only |
| `district_admins` | Own row | Nobody through the API |
| `school_staff` | Own rows; admin for their school | Admin adds or removes teachers; only district admin adds or removes school admins. Nobody can add themselves. |
| `events` | Anyone linked to the school | Admin |
| `classes` | Admin (school); teacher (own); parent (their child's class) | Admin |
| `class_teachers` | Admin; the teacher themselves | Admin |
| `class_codes` | Admin; teacher of that class. **Never parents.** | Admin (regenerate) |
| `students` | Admin (school); teacher (own class); parent (linked children only) | Admin. Parents change `goal_minutes` and `hide_from_leaderboards` only through `set_student_preferences()`, which checks the link. |
| `parent_links` | Parent (own rows); admin; teacher (their class) | INSERT only through #6's claim function. DELETE: the parent (own), teacher (their class), admin. |
| `class_sessions` | Admin; teacher (own class) | Through `log_class_session()` only |
| `reading_logs` | Admin; teacher (own class); parent (linked children) | INSERT: parent of the student, teacher of the class, admin. UPDATE/DELETE: the same people, until the edit window closes (admin any time). |

Rules every write passes, enforced in the database:

- A trigger on `reading_logs` sets `school_id` from the student, sets `logged_by = auth.uid()`,
  rejects a date before the event starts, after today in the school's time zone, or after the
  event ends, rejects edits after `ends_on + edit_grace_days` (admins exempt), and rejects an entry
  that takes the student's day over `daily_cap_minutes`. It takes `pg_advisory_xact_lock` on
  (student, day) before adding up the day, so two entries at the same moment cannot both slip under
  the cap. Error messages are plain sentences the page can show (rule 10).
- `class_session_id` must be null on any insert or update made directly; only
  `log_class_session()` sets it, so a home entry cannot pose as a teacher session.
- `WITH CHECK` on every UPDATE so a row cannot be moved to another student, class or school.
- `log_class_session(class_id, read_on, minutes, student_ids[])` checks the caller teaches the class
  (or is admin), that every student is in that class, and writes the session plus one
  `reading_logs` row per student in one transaction. If any ticked child would go over the daily
  cap, the whole session is refused with a message naming those children, so the teacher can
  untick them and try again.
- No `USING (true)` anywhere. Nothing is visible to signed-out users (`anon` gets no grants).

**Leaderboards are not table reads.** A parent cannot select other children's rows. #11 adds
functions that return ranks for the caller's own school (a teacher's, for their own class only),
showing first name and last initial, skipping hidden students, and never returning individual
log entries.

## Business rules in code

Rules that guard what can be written or read (the event window, the daily cap, who can log,
leaderboard ranking) live **once, in the database**: a page cannot be trusted to enforce them, and
pages show the database's error message rather than repeating the check. Display-only math (goal
progress, minutes still needed per day) is pure functions in `src/domain/` with tests. This is a
change to how CLAUDE.md rule 6 reads today ("pure functions with unit tests"), so approving this
spec also amends rule 6 to: "the database is the one place for rules that guard data; `src/domain`
holds display math".

## Tests

**Unit test decision: YES.** RLS isolation is exactly where a bug quietly exposes a child's data.

`supabase/tests/` (pgTAP, run with `supabase test db`), with fixtures of two schools, two classes
in school A, one class in school B, two parents, a teacher per class, and an admin per school.
Each test sets the JWT claims for one user and checks:

- Parent 1 sees only their child; reading another child's logs returns no rows; inserting a log
  for another child fails.
- A parent cannot read `class_codes`, cannot insert into `parent_links` or `school_staff`.
- Teacher A1 sees class A1 only, not A2, not school B.
- Admin A sees all of school A and nothing of school B; cannot make themselves a district admin.
- A log dated tomorrow, before the event, over the daily cap, or edited after the grace period is
  rejected with its message.
- An UPDATE that changes `student_id` to a child of another family fails.
- `log_class_session` with a student from another class fails as a whole (no partial write).
- Signed-out (`anon`) reads of every table return nothing.

`src/domain/` gets Vitest tests for goal progress and the event window.

## Environments

**Decided 2026-12-09 (Joel): one free-plan Supabase project until close to launch.** This replaces
the 2026-12-01 choice of a separate free dev project. The existing project (ref
`dwolekmilbwxfehttwgm`, in a free-plan organization) serves production and every preview build.
It holds only test data until real families sign up, so a bad migration costs a reset, not
children's data.

- Migrations are tried first in CI, against a local Supabase stack (`supabase start` works on
  GitHub runners), where the pgTAP isolation tests run. Only then are they applied to the project.
- Free-plan limits that matter here: the project pauses after a week without use (restore it from
  the dashboard), and there are no automatic backups.
- Before real family data arrives (#17): move to Supabase Pro ($25/month), and decide again
  whether previews need their own database, since they would then share real data.

## What does not change

The app's one page, the sign-in plan (#5), hosting (#2). No donation, sponsor or reward tables.

## Open questions

For the PTA (add to #16):
- Event dates and length; the district's time zone.
- How long student data is kept after the event, and who must approve sharing the roster (FERPA).
- Is a 300-minute daily cap right? Can families backdate to the event start?
- Are children shown on leaderboards unless a parent hides them (A15), or hidden unless a parent
  opts in?
- Are there combined-grade classes (A16)?

For Joel:
- Should a teacher also see grade and school totals (not leaderboards)? Assumed no (A12).
- The rule 6 amendment above.

## Builds after approval, in order

1. Migration: schools, profiles, staff, events, classes, codes, students, links, logs, sessions,
   helpers, policies, triggers.
2. pgTAP isolation tests and the CI job that runs them.
3. Generated types and `createClient<Database>`.
4. Domain functions for goal progress, with tests, and the rule 6 amendment in CLAUDE.md.

## Approval checklist
- [x] Joel approves this spec (2026-12-01)
- [ ] Open questions resolved (PTA questions included)
- [ ] Privacy check: each role sees only what it should (deliberate choices: teachers see which
      adults are linked to children in their class, A12; leaderboards are opt-out, A15)
- [ ] Dependent specs written (list them): #6 class codes, #7 logging, #11 leaderboards, #13 roster
- [ ] Tests for replaced behaviour identified for deletion (none: no behaviour is replaced)
