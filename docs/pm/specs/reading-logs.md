# Spec: log reading minutes, goals and progress (#7)

Status: **SPEC_APPROVED** by Joel, 2026-12-18 (teacher minutes in #7; goals editable during the event).

## Why

Logging minutes is what families come to the app to do, nearly every day of the event, mostly on a
phone. Everything people see later is built on these entries: teacher sessions (#8) add to the
same goals, leaderboards (#11) rank the totals, and reminders (#12) nudge families who have not
logged. The database already holds the rules (#4): who may log, the event window, the edit window
and the daily cap. This item adds the screens families use, the read functions they need, and the
motion moments in the brand guideline.

## Who it is for

| Role | What they do here |
|------|-------------------|
| Parent (any linked adult) | Logs minutes for one or more linked children; sees each child's total, goal and progress; fixes or deletes an entry; sets a child's goal |
| Teacher | Sees each student's minutes and progress in their own class, read only. (Class sessions are #8.) |
| School admin / district admin | Nothing new on screen. They can already correct entries through the database. |
| Signed out | Nothing |

## Assumptions (the PTA has not replied yet)

Joel's standing call (2026-12-01): build on written assumptions. Numbered on from A35. The rules
already written in #4 stay as they are: logging any day from the event start to today (A6), edits
until 7 days after the end (A6), a 300-minute daily cap across all entries (A7), a per-child goal
with the event's 600-minute default (A9).

| # | Assumption | If it turns out wrong |
|---|------------|-----------------------|
| A36 | **Minutes only.** No pages, books or titles. | A nullable column and a form field later. |
| A37 | **One log covers several children.** A parent picks one or more linked children, a day and minutes, and each child gets their own entry with the same minutes. It is all or nothing: if one child would go over the daily cap, nothing is saved and the database's message names that child. | None. The page can log one child at a time instead. |
| A38 | **The day is Today, Yesterday or Other day**, where Other day offers only days from the event start to today. "Today" is today in the school's time zone, from the database, never the phone's clock (a phone set to another zone must not move the day). | None. |
| A39 | **Several entries a day are allowed** and add up toward the cap (as #4 built it). The form shows "Already logged today: 20 minutes" for the chosen child and day so families don't double-log by mistake. | None. |
| A40 | **Any linked adult can fix or delete any home entry for their child**, including one another adult made, until the edit window closes. (The #4 policies already allow this.) The list says "You" or "Another adult" beside each entry, never a name (same as A34). A class session entry (#8) shows "Class reading" and only its teacher can remove it. | A policy change to limit edits to the adult who logged it. |
| A41 | **Parents may change their child's goal at any time** until the edit window closes, between 1 and 100,000 minutes, or go back to the school's default. | Add a date check to `set_student_preferences`. |
| A42 | **Before the event starts**, home shows the start date and no Log reading button. **After the event ends**, families can still add or fix minutes for the event's days until the edit window closes (the #4 trigger already allows this), and home says until when. After that, everything is read only. The days come from the database (`log_from`, `log_until`). | The range comes from one database function, so the page changes nothing. |
| A43 | **The hilltop shows the family total**: every linked child's minutes added together, for the current event. With one child it is that child's total. | Display only. |
| A44 | **Gentle pacing only.** A child card may say "About 15 minutes a day reaches the goal" (from `goalProgress`), never "behind" or a countdown (brand voice). Once the goal is met: "Goal reached! Every extra minute still counts." | Copy. |
| A45 | **Teachers see minutes, not entries.** Teacher home adds each student's total and percent of goal. Teachers do not see a family's individual entries or who logged them, and this is enforced in RLS: the teacher branch of the `reading_logs` policies now covers only class session entries (#8), and teachers no longer add or edit home entries directly (found in the #7 RLS audit). | A policy change. |

## What changes

### Data (one migration, expand only)

No table changes. The `reading_logs` policies are narrowed for teachers (A45), and
`set_student_preferences` applies the edit window to goal changes only (never to hiding a child
from leaderboards). Two read functions, `security definer`, `stable`, `search_path = ''`, granted to
`authenticated` only:

- **`my_reading()`**: one row per actively linked child (the same children as `my_children()`):
  `student_id`, `first_name`, `goal_minutes` (the child's own or the event default, with
  `goal_is_default`), `minutes_read` (sum of all entries), `minutes_today`, `event_name`,
  `starts_on`, `ends_on`, `daily_cap_minutes`, `today` (school time zone), `can_log` (today is
  within the event), `can_edit` (today is on or before `ends_on + edit_grace_days`), `edit_until`,
  and `log_from` / `log_until` (the days an entry can be added for, A42). The page uses these
  instead of repeating the date rules (CLAUDE.md rule 6).
- **`class_reading(p_class uuid)`**: for the class's teacher or a school admin, one row per active
  student: `student_id`, `minutes_read`, `goal_minutes`. Raises the same "only this class's teacher"
  error as `class_parent_links`.

Entries themselves are read straight from `reading_logs` (RLS already limits them to linked
children), with `logged_by = auth.uid()` turned into "You" on the page. Writes are direct
inserts, updates and deletes on `reading_logs`; the #4 trigger checks each one. A multi-child log
is one insert of several rows, so it is a single transaction (A37).

### Screens (mobile first, from the mocks on the design system page)

1. **Parent home** (`/`): the hilltop with the family total as the big number; a card per child
   with their progress trail, minutes read of the goal, and the A44 line; "Link another child"
   (from #6); the gold "Log reading" button held at the bottom. States: no children linked (the
   #6 form), before the event, after the event, loading, error.
2. **Log reading** (`/log`, or `/log?child=<id>` from a child card): who read (chips, more than
   one allowed, the card's child preselected), when (Today, Yesterday, Other day), how many
   minutes (the big number, minus and plus in 5s, quick amounts 10, 15, 20, 30, 45, 60), the
   "Already logged" line, then the gold "Log 20 minutes for Maya" (or "for Maya and Leo"). On
   success it returns home, where "+20" rises into the hilltop and each child's trail walks to
   the new total. Errors are the database's sentences, shown in place.
3. **Child page** (`/child/<id>`): the child's trail and big number, the goal with Change goal
   (number field, "Use the school's goal"), and the entries, newest day first, each with day,
   minutes, You / Another adult / Class reading, and Edit or Delete while `can_edit`. Delete asks
   in place ("Delete 20 minutes on April 8?") rather than in a browser dialog.
4. **Teacher home**: each student row gains minutes read and percent of goal (A45).

### Motion (brand guideline, first animations)

The tokens `--motion-fast`, `--motion-walk` and `--ease-out`; the marker walking the trail on log
and on first load; "+20" rising into the hilltop; the minute number ticking on steppers; cards
arriving; a milestone sparkle at 25, 50, 75 and 100 percent; the flag wave at the goal. Under
`prefers-reduced-motion: reduce` everything jumps to its end state, and the numbers are right
before any animation runs.

### Emails

None. Reminders are #12.

## Who sees what, and what they must not see

| Role | Sees | Must not see |
|------|------|--------------|
| Parent | Their linked children's totals, goals and every entry for them; "Another adult" on entries by a co-parent | Any other child's minutes or entries; who the other adult is; other families in the class |
| Teacher | Totals and percent of goal for students in their own class | Individual entries or who logged them (A45); other classes |
| School admin | Unchanged (can read the school's entries through RLS; no new screen) | Other schools |
| Signed out | Nothing (no grants to `anon`) | Everything |

## What does not change

The #4 tables, trigger rules and policies; class codes and linking (#6); school setup (#13);
`my_children()` (kept for the Your children list). No leaderboards (#11), no hide-from-leaderboards
toggle (that goes with #11), no teacher sessions (#8), no donations.

## Tests

**Unit test decision: YES.** The event window, "today" in the school's time zone and goal
progress are exactly the kind of edge cases that quietly show a family a wrong number.

pgTAP (`supabase/tests/`), using the #4 fixtures:
- `my_reading()` returns only the caller's linked children (not a removed link, not another
  family's child, not another school), with totals that include home and session entries.
- `can_log` and `can_edit` at the boundaries: the day before the start, the start, the end, the
  last day of the edit window and the day after, in a school whose time zone puts "today" on a
  different date than UTC.
- `class_reading()` works for the class's teacher and the school admin, and refuses another
  class's teacher, a parent and a school B admin.
- A multi-row insert where the second child would go over the cap saves nothing.
- A co-parent can edit and delete the other adult's home entry; neither can delete a class
  session entry.

Vitest (`src/domain/`): the family total; the day choices offered (Yesterday hidden on the first
day; Other day bounded by start and today); the quick amounts and steppers staying within 1 and
the cap; the "Log 20 minutes for Maya and Leo" label; the entry label (You, Another adult, Class
reading); milestone crossings (which of 25/50/75/100 a log just passed, for the sparkle).

No tests for page layout or animation.

Existing tests replaced by this spec: one #4 assertion in `rls_isolation.test.sql` expected a
teacher to read a home entry; it now expects none (A45).

## Open questions

For the PTA (add to #16):
1. Is 600 minutes a good default goal for K-5, or should it differ by grade?
2. Minutes only, or do they also want books or pages (A36)?
3. Should a co-parent be able to fix the other adult's entries (A40)?

For Joel:
4. ~~Teacher minutes in #7 or #8~~ **Decided 2026-12-18 (Joel):** either is fine; kept in #7,
   because `class_reading()` is built here anyway and #8 then only adds sessions (A45).
5. ~~Lock the goal once the event starts?~~ **Decided 2026-12-18 (Joel):** no, the goal stays
   editable (A41).

## Dependent specs

- **#8 teacher sessions** builds on the entries list here ("Class reading").
- **#11 leaderboards** and **#12 reminders** read the totals; no spec changes needed here.

## Builds after approval, in order

1. Migration: `my_reading()` and `class_reading()` with pgTAP tests; apply after the security
   advisor shows zero ERRORs.
2. `src/domain/` functions with Vitest tests; routes `/log` and `/child/<id>`.
3. Motion tokens and the progress trail component.
4. Parent home, Log reading, child page.
5. Teacher home minutes.
6. `docs/APP_STATE.md`.

One PR, or two if it grows (database first, then screens).

## Approval checklist
- [x] Joel approves this spec (2026-12-18)
- [ ] Open questions resolved (PTA questions included)
- [ ] Privacy check: each role sees only what it should (deliberate choices: co-parents shown as
      "Another adult", A40; teachers see totals only, A45)
- [ ] Dependent specs written (list them): none new; #8 builds on the entries list
- [ ] Tests for replaced behaviour identified for deletion (none)
