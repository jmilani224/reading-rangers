# Spec: school and roster setup (#13)

Status: **SPEC_APPROVED** by Joel, 2026-12-15.

## Why

Nothing in the read-a-thon works until a school, its event, its classes, its teachers and its
students exist in the database. Class codes (#6), logging minutes (#7) and leaderboards (#11) all
start from a student row, and today the only way to make one is the SQL editor. This item gives the
people who run the event a way to set it up and to check the roster before any family joins.

It is also the item with the longest wait on people outside the app: the school has to agree to
share a roster and say what it looks like. The questions at the end are written so they can go to
the PTA lead in one message.

## Who it is for

| Role | Who (A3) | What they do here |
|------|----------|-------------------|
| District admin | Joel | Adds a school and invites its school admin |
| School admin | The PTA project lead (maybe a second person) | Creates the event, invites teachers, imports the roster, fixes it, and signs it off |
| Teacher | Each classroom teacher | Accepts their invite and sees their own class list and class code (read only) |
| Parent | | Nothing changes. Parents meet the roster only through #6 |

## Assumptions (the PTA has not replied yet)

Joel's standing call (2026-12-01): build on written assumptions. Numbered on from the data model's
A1 to A16.

| # | Assumption | If it turns out wrong |
|---|------------|-----------------------|
| A17 | The school (or the PTA lead) gives us a **spreadsheet saved as CSV** with at least first name, last name, grade and teacher (or class) name. Column names vary, so the app recognises common spellings ("First Name", "Student First", "Teacher", "Homeroom", "Gr"). Any other column (birthdate, student id, address) is **dropped in the browser and never sent** (A2). | A different format means a new parser, not a schema change. |
| A18 | **A class is identified by its name within the event**, usually the teacher's name ("Ms. Rivera"). The import creates a class the first time it sees a name. A class's grade is its students' most common grade (ties go to the lower grade); students keep their own grade (A16). | Admin renames a class or edits its grade. |
| A19 | **Staff join by email invite** (no invite email in v1 confirmed by Joel, 2026-12-15). An admin types a teacher's email (and optionally their class); when that person signs in with that email, they become a teacher there. Until then the invite waits, for 30 days. **No invite email is sent in v1**: the admin tells the teacher to sign in at reading-rangers.app. | Sending an invite email later needs an edge function and the Brevo API key; it does not change the data. |
| A20 | Teachers can be invited three ways, all making the same invites: one at a time, a **staff CSV** (email, class name, optional display name; Joel, 2026-12-15), or a teacher email column in the roster file (for classes that import creates). The staff CSV goes through the same parse-in-browser, dry-run-in-database path as the roster, via `import_staff_invites(p_event, p_rows, p_dry_run)`. **No account is created ahead of time**: an invite is only a promise of a role, and the teacher's first sign-in (code or link sent to that inbox) both creates the account and proves they own the email. Typing a teacher's email therefore gives nobody else anything; pre-creating accounts would need the server-only `service_role` key and adds no safety. | None. |
| A21 | **Re-importing adds and updates, never deletes.** A student is matched by class plus first and last name (ignoring case and extra spaces). Students in the database but missing from the new file are listed as "not in this file" and the admin chooses whether to mark them as left (`active = false`, A13's minutes stay). Moving a child between classes is done on the student, not by re-import. | A "replace the roster" mode later. |
| A22 | **Roster sign-off** means the school admin confirms the roster is right for this event. Until it is signed off, **class codes do not work** (#6 enforces this). After sign-off the admin can still add, fix or mark students as left, because children join mid-year. The sign-off records who and when; the admin can reopen it. | Remove the gate in #6's claim function. |
| A23 | **One school admin can do everything for their school.** A school can have more than one admin; only the district admin adds or removes admins (already the rule in `school_staff`). | None. |
| A24 | **A real roster is not imported until #17 is done** (Supabase Pro with backups, and previews no longer reaching real data). Until then the import is tested with made-up names. This is a process rule for Joel, not a code check. | |

## What changes

### Data (one migration, expand only)

- **`staff_invites`**: `id`, `school_id`, `email` (stored lowercase, trimmed), `role`
  (`admin` | `teacher`), `class_id` (nullable, teachers only), `invited_by`, `expires_at`
  (default now() + 30 days), `accepted_at`, `accepted_by`, `created_at`, `display_name`. Unique on
  (`school_id`, `email`, `role`, `class_id`) while not accepted, so a teacher can be invited to two
  classes. Deleting a class deletes its invites. `school_id` is set from the class when one is
  given (rule 3), and a class must belong to the same school.
- **`events`**: add `roster_approved_at` and `roster_approved_by` (nullable). Not in any column
  grant, so they change only through `approve_roster()`.
- **`import_roster(p_event uuid, p_rows jsonb, p_dry_run boolean) returns jsonb`**, security
  definer, `search_path = ''`. Checks the caller is admin of the event's school. Takes the rows the
  browser parsed (`first_name`, `last_name`, `grade`, `class_name`, optional `teacher_email`,
  plus the row number in the file). It **validates every row in the database** (rule 6: names
  1-100 characters after trimming, grade 0-5, class name present, at most 2,000 rows, the same
  child twice in one class is an error, a valid email shape). Then:
  - with any error: writes nothing and returns the problems by row number;
  - with `p_dry_run = true`: writes nothing and returns what would happen (classes to create,
    students to add, students unchanged, grades that would change, students "not in this file",
    invites to create);
  - otherwise does exactly that in one transaction and returns the same summary.
  The preview the admin sees is the database's own verdict, so the page repeats no rule.
- **`import_staff_invites(p_event uuid, p_rows jsonb, p_dry_run boolean) returns jsonb`**: the
  staff CSV (A20). Takes the event because class names are looked up in that event's classes. Admin
  of the event's school only; teacher role only; each class must be in that school;
  all-or-nothing like `import_roster`.
- **`approve_roster(p_event uuid, p_approved boolean)`**: admin only; sets or clears the two
  columns.
- **`invite_staff(p_school uuid, p_email text, p_role text, p_class uuid, p_display_name text)`** and
  **`cancel_invite(p_invite uuid)`**: a school admin invites teachers; only the district admin
  invites school admins (same rule as `school_staff`). Nobody can invite themselves into a role they
  could not grant.
- **`claim_my_invites() returns int`**: called by the app after each sign-in. It reads the caller's
  email from `auth.users`, **only if `email_confirmed_at` is set** (always true after a code or
  link sign-in), and turns every unexpired, unaccepted invite for that email into `school_staff`
  (and `class_teachers` when a class was given). Safe to call twice. Added in review: it claims
  nothing for a session that did not sign in by emailed code or link (never a password session),
  and skips invites whose sender can no longer give that role.
- **Removed staff stay removed** (added in review): removing someone from staff or a class
  withdraws their open invites and their class assignments. A teacher email in the roster file
  makes an invite only for a class that import creates; teachers for existing classes are added
  on the staff page. So re-importing an old file never re-invites a removed teacher. Both previews
  list every email they would invite, and the roster preview lists the teacher emails it skipped.
  Password sign-in is still possible through Supabase Auth's API even though the app never uses
  it; blocking it is #20.
- RLS on `staff_invites`: SELECT for the school's admins and the district admin. No direct INSERT,
  UPDATE or DELETE (functions only). Teachers and parents see nothing.

Existing tables already let an admin add, edit and delete classes, students and class teachers
directly (the #4 grants and policies), so single edits use those, not new functions.

### Screens

The app has one page today and no router; this item adds simple path routing (Workers static
assets already fall back to `index.html`). Admin pages must work on a phone but are designed for a
laptop, because rosters arrive as files.

1. **District** (`/district`, district admin only): list of schools; add a school (name, time
   zone); invite or remove a school admin; see pending invites.
2. **School setup** (`/school/<slug>`, school admin), in the order the work happens:
   1. **Event**: create or edit name, dates, default goal, daily cap.
   2. **Roster**: choose a CSV file or paste one. The page shows which columns it found and which it
      dropped, then the database's dry-run summary. "Import" runs it for real. Errors list the row
      number and what is wrong, in plain words.
   3. **Classes**: name, grade, teachers, student count and class code for each. A class page lists
      its students with edit, move to another class, mark as left, and add one student.
   4. **Staff**: teachers and admins, pending invites (with "copy sign-in instructions"), invite a
      teacher, upload a staff CSV (preview first, like the roster), remove a teacher.
   5. **Sign-off**: a short checklist (students imported, every class has a teacher, no class is
      empty; event dates are always set once the event exists), then "Approve roster". Shows who approved it and when, with "Reopen".
3. **Teacher home**: their class name, class code and student list (first and last name, grade),
   read only. Logging sessions is #8.
4. **Home page** (#5): links to District or School setup for accounts with those roles, and the
   invite claim runs after sign-in.

### Emails

None in v1 (A19).

## Who sees what, and what they must not see

- **District admin**: every school, event, class, student and invite.
- **School admin**: everything in their own school, nothing in another school. `import_roster`,
  `approve_roster` and `invite_staff` all re-check the school from the event or class id they are
  given, never from anything the page sends about the school (rule 4).
- **Teacher**: their own class's students and code only (already the #4 policies). No invites, no
  other classes, no other teachers' emails.
- **Parent**: nothing from this item. They never see class codes, invites, or the roster.
- **Signed out**: nothing.
- **The roster file never leaves the browser.** It is not uploaded or stored; only the four allowed
  fields per row are sent, to the function. Dropped columns are not sent at all. No roster contents
  in logs or error reports (rule 1).

## What does not change

Sign-in (#5), the data model's tables and policies (only additions), class code format and
regeneration, reading logs, parent links. No donations, sponsors or leaderboards.

## Tests

**Unit test decision: YES.**

- **Vitest, `src/domain/roster.ts`**: the CSV parser and column matcher (pure logic with quiet
  failure modes): quoted fields with commas, a byte-order mark from Excel, Windows line endings,
  blank rows, header spellings, grade spellings (`K`, `KG`, `Kindergarten`, `0`, `1st`, `Grade 3`,
  and rejecting `6`, `PK`), names with apostrophes, hyphens and accents, extra spaces, and dropped
  columns never appearing in the output.
- **pgTAP**: `import_roster` refuses another school's event and non-admins; a dry run writes
  nothing; one bad row writes nothing; a second identical import changes nothing; "not in this
  file" is reported, not deleted; the 2,000-row limit. `claim_my_invites` ignores an unconfirmed
  email, another person's email, an expired or accepted invite, and gives a class only in the
  invite's school. `import_staff_invites` refuses another school's class and an admin role, and a dry run writes nothing. A school admin cannot invite an admin; a teacher or parent cannot read
  `staff_invites` or call `approve_roster`.
- **No tests** for the admin pages (page layouts).

Existing tests replaced by this spec: **none** (it adds behaviour only).

## Open questions

For the PTA lead and school (add to #16):

1. Will the school share a roster for the read-a-thon, and who has to approve that (FERPA)? Who
   sends it, and when could we have it?
2. What does the file look like: which columns, and is it one file for the school or one per
   class? Does it include teacher emails?
3. Who is the school admin: the PTA project lead only, or a second person too?
4. Who keeps the roster current when a child joins or leaves during the event?

For Joel:

5. ~~Invites without an email (A19)~~ **Decided 2026-12-15 (Joel):** no invite emails in v1; admins
   tell staff outside the app at launch.
6. ~~Can a teacher add a missing student?~~ **Decided 2026-12-15 (Joel):** no, only the admin adds
   students, so one person guards against duplicates.

## Dependent specs

- **#6 class codes**: its claim function must refuse codes while the event's roster is not signed
  off (A22).
- **#17 Supabase Pro**: must be done before a real roster is imported (A24).

## Builds after approval, in order

1. Migration (invites, sign-off columns, the four functions) with pgTAP tests; apply after the
   advisor shows zero ERRORs.
2. `src/domain/roster.ts` parser with Vitest tests.
3. Routing, and the invite claim after sign-in.
4. District page.
5. School setup pages (event, roster, classes, staff, sign-off).
6. Teacher home.
7. `docs/APP_STATE.md`.

**Before the first real staff invite:** #17 (Supabase Pro) and #20 (block password sign-in).

This can ship as two PRs: 1-3 (no visible change beyond claiming invites), then 4-7.

## Approval checklist
- [x] Joel approves this spec (2026-12-15)
- [ ] Open questions resolved (PTA questions included)
- [ ] Privacy check: each role sees only what it should
- [ ] Dependent specs written (list them): #6 class codes
- [ ] Tests for replaced behaviour identified for deletion (none)
