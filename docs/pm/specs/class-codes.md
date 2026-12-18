# Spec: class codes link parents to their children (#6)

Status: **SPEC_APPROVED** by Joel, 2026-12-17, with the recommended answers (instant links, the
limits as written, co-parents see a count). Families need no school address or school picker:
the class code is unique across the district, so it identifies the school (A35).

## Why

Families are most of the app's users, and they can do nothing until their account is linked to
their child. Logging minutes (#7), teacher sessions on a child's goal (#8), leaderboards (#11) and
per-student donations (#10) all start from a row in `parent_links`. The data model (#4) already
has the table, and every class already gets a six-character code (`class_codes`, staff-only). This
item adds the one way a link is made: a parent enters the class code and their child's name.

It is also the riskiest item for child data. A class code goes home on paper, so it will reach
people it was not meant for. The design below makes sure a code alone never shows who is in the
class, and that a wrong link is visible to the teacher and easy to undo.

## Who it is for

| Role | What they do here |
|------|-------------------|
| Parent (or grandparent, any adult in the family, A11) | Enters a class code and their child's first and last name; sees the children linked to their account; unlinks a child |
| Teacher | Hands out the class code; sees which adults are linked to each child in their class (A12) and removes a wrong one |
| School admin / district admin | Same as the teacher, for the whole school; makes a new code for a class (already built in #13) |
| Signed out | Nothing |

## Assumptions (the PTA has not replied yet)

Joel's standing call (2026-12-01): build on written assumptions. Numbered on from A24.

| # | Assumption | If it turns out wrong |
|---|------------|-----------------------|
| A25 | **Code plus the child's first and last name**, as the school has them. The code finds the class; the name finds the child. A code alone never lists or confirms anyone in the class. | Adding a third check (e.g. grade, or a per-child code) is a change to one function and one form. |
| A26 | **A link is active at once** (A10: "class code is enough"). No teacher approval step. The `pending` status stays unused. | Flip the claim to write `pending` and add an approve button for the teacher: the column and policies already exist. |
| A27 | **Names match loosely on spelling, not on nicknames.** Case, accents, extra spaces, hyphens, apostrophes and periods are ignored ("mary-kate o'brien" finds "Mary Kate OBrien"). "Will" does not find "William". The error says to use the name the school has. | Matching rules live in one database function. |
| A28 | **One wrong-answer message for everything**: a code that does not exist, a roster not signed off, and a name not in the class all get "We couldn't find that child. Check the class code and spell their name as the school has it." So the form cannot be used to test whether a name is in a class. | None. |
| A29 | **5 failed tries per account per 15 minutes**, then "Too many tries. Wait 15 minutes, or ask your child's teacher." A success does not reset the count. Guessing a code is already 1 in about 1 billion per try (32^6), so this mostly stops someone with a code from trying many names. | Two numbers in the function. |
| A30 | **At most 4 adults per child and 8 children per adult.** The fifth adult gets "This child already has 4 adults linked. Ask the teacher." | Two numbers in the function. |
| A31 | **The parent must have a name on their account before linking**, because the teacher sees it next to the child (#5 already lets them set it). The form asks for it first if it is missing. | Drop the check in one function. |
| A32 | **Codes work from roster sign-off until the event's edit window closes** (`ends_on + edit_grace_days`, A6). Before sign-off (A22) and after the window, the claim fails with the A28 message, and the parent page says nothing about why. A student marked as left cannot be claimed. | Dates in one function. |
| A33 | **A link removed by a teacher or admin stays removed for that adult.** It is kept with status `removed`, so the same account cannot claim that child again with the same code. A parent who unlinks their own child deletes the row and can link again. | Admin can delete the `removed` row to let them back. |
| A35 | **No school step.** Families go to reading-rangers.app, sign in and enter the code; the code is unique across all schools, so it finds the school. Joel considered a per-class link, a teacher dropdown, a school address and a school dropdown (2026-12-17) and chose the plain address plus a typed code for the least friction. The success message names the class and school so families know it worked. | A school-named address for flyers can be added later as a page that shows the same form. |
| A34 | **A parent sees how many other adults are linked to their child, not who.** "Also linked: 1 other adult." If that looks wrong, they ask the teacher, who sees names. Showing names to co-parents is left out on purpose, because of custody situations (question for the PTA). | A function change to return names. |

## What changes

### Data (one migration, expand only)

- **`parent_links.status`**: allow `removed` as well as `active` and `pending` (widen the check
  constraint). `is_parent_of()` already counts `active` only, so a removed link gives no access.
- **`link_attempts`**: `user_id`, `attempted_at`, `succeeded` (boolean). RLS on, no grants to
  `authenticated` or `anon`: only the claim function reads and writes it. The function deletes the
  caller's rows older than one day each time it runs, so the table stays small and holds no names
  or codes (nothing typed is stored).
- **`claim_child(p_code text, p_first_name text, p_last_name text) returns jsonb`**, security
  definer, `search_path = ''`. In order:
  1. A signed-in caller who signed in by emailed code or link (the same `amr` check as
     `claim_my_invites`; never a password session, until #20 closes that door everywhere).
  2. The caller has a display name (A31).
  3. Fewer than 5 failed tries in the last 15 minutes (A29). Takes a per-user advisory lock first,
     so parallel calls cannot slip past the count.
  4. Normalises the code (upper case, drops spaces and dashes) and finds the class, its event and
     school. The event's roster is signed off and today (school time zone) is on or before
     `ends_on + edit_grace_days` (A32).
  5. Normalises the names (A27) and finds **exactly one active student** in that class. Two
     children in one class with the same name: refused with "Two children in this class have that
     name. Ask the teacher to link you."
  6. Refuses if this adult's link to the child is `removed` (A33), with the A28 message.
  7. Checks the caps (A30), then inserts the link as `active` (or returns the existing one: safe
     to call twice).
  8. Records the try. Returns `{ student_id, first_name, class_name, school_name }`, or raises one
     of the plain-words errors above, which the page shows as they are (rule 6).
  Every failure in steps 4-6 counts as a failed try and returns the A28 message. Added in review:
  the same-name and 4-adult refusals also count (they come only after a name matched), the
  8-children cap is checked before any lookup so its answer never depends on the name, and names
  over 100 characters get the A28 message.
- **`remove_parent_link(p_student uuid, p_user uuid)`**: teacher of the child's class or school
  admin. Sets the link to `removed` (A33). The parent removing their own link keeps using the
  existing DELETE policy.
- **`my_children() returns table(...)`**: the caller's active links with the child's first and
  last name, grade, class name, school name, and the count of other active adults (A34). Reads
  only rows the caller already may see, plus that one count.
- **`class_parent_links(p_class uuid)`**: for the teacher of that class or the school admin, each
  active student with the display names of their linked adults and when each linked. Teachers can
  already read these rows (A12); one function saves the pages from joining three tables.
- **`parent_links` DELETE policy narrowed** (no page used it yet): a parent deletes only their own
  link and not one staff removed; a school admin may delete any link in their school (including a
  removed one, to let that adult back); teachers remove only through `remove_parent_link`, which
  keeps the block (A33). Decided while building, 2026-12-17, instead of a later contract migration.

### Screens

1. **Home, parent** (replaces "Soon you will enter your child's class code here"):
   - **Your children**: a card per linked child: first and last name, grade, class, school,
     "Also linked: N other adults", and **Unlink** (asks to confirm).
   - **Add a child**: class code (one box, shown in capitals as typed, six characters with no
     dash, the same way staff see it; Joel, 2026-12-18), child's first name, child's last name, **Link**. On success the new card appears
     with "Linked to Maya in Ms. Rivera's class at Lincoln Elementary". On failure, the database's message.
   - If the account has no name yet, the form asks for it first (A31).
   - Mobile first (rule 9): one column, large inputs, the code box uses a text keyboard with
     autocapitalise.
2. **Teacher home** (#13 page): each student row shows linked adults' names, or "No family linked
   yet", with **Remove** next to each adult (confirm: "They won't be able to link again with this
   code."). A count at the top: "18 of 22 children have a family linked."
3. **Class page, school admin** (#13 page): the same list and Remove.
4. **Sign-off step** (#13): already says approving lets families join with class codes; no change.

### Emails

None in v1. The teacher hands out codes (paper or the school's own email). A "your child was
linked to a new adult" email is a candidate for #12.

## Who sees what, and what they must not see

- **Parent**: their linked children's own rows, class name and school name, and a count of other
  adults. **Never** the class list, other children's names, the class code (they typed it, but
  the app never shows it back from the database), or other adults' names or emails. A wrong code
  or name reveals nothing about who is in the class (A28).
- **Teacher**: their own class's children and the display names of the adults linked to each
  (A12). Not adults' emails. Nothing from other classes.
- **School admin**: the same for every class in their school. Nothing in another school.
- **Signed out**: nothing (no `anon` grants).
- **Server-side**: the school is always taken from the code's class, never from the page (rule 4).
  `link_attempts` stores no typed text.

## What does not change

Code format and generation, regenerating a code (#13), the roster, invites, reading logs,
`set_student_preferences`, and the existing select/update policies on `parent_links`.

## Tests

**Unit test decision: YES.** The claim rules are the line between a stranger and a child's
record, and the failure modes (a loose match, a leak through different error messages, a race past
the try limit) are quiet.

- **pgTAP** (`supabase/tests/database/`): a parent with the right code and name links; wrong code,
  wrong name, unsigned-off roster, a left student, and a closed window all give the **same**
  message and write no link; loose matching (case, accents, hyphen, apostrophe, spaces) and no
  nickname match; two same-named children are refused; the sixth failure in 15 minutes is refused
  even with a right answer; a fifth adult and a ninth child are refused; claiming twice makes one
  link; a password session and an account with no display name are refused; a `removed` link
  cannot be re-claimed; a code from school B never links a school A child, and the link's
  `school_id` is the child's; a parent cannot call `remove_parent_link` or `class_parent_links`;
  a teacher cannot remove a link in another class; `my_children` returns only the caller's
  children and a count, never other adults' ids; nobody can select or write `link_attempts`.
- **Vitest** (`src/domain/classCode.ts`): formatting the code as typed (capitals, no dash,
  drops spaces, max six) and the "Also linked" wording for 0, 1 and many.
- **No tests** for the pages (layout).

Existing tests replaced by this spec: **none**. One #4 test may need updating if it asserts the
exact `parent_links.status` check constraint; the build will find it.

## Open questions

For the PTA lead and school (add to #16):

1. **Custody.** Schools keep a list of adults who must not have access to a child. A class code
   cannot know that list. Is "the teacher sees every linked adult and can remove one" enough, or
   should links wait for teacher approval (A26)?
2. How do codes reach families: a slip in the backpack, the teacher's email, or the school
   newsletter? (This decides whether we need a printable code sheet per class.)
3. Should a teacher be able to link a family themselves, for a parent who cannot get the name to
   match?

For Joel:

4. ~~Instant links vs teacher approval~~ **Decided 2026-12-17 (Joel):** instant (A26).
5. ~~The limits~~ **Decided 2026-12-17 (Joel):** as written (A29, A30).
6. ~~Co-parents see names?~~ **Decided 2026-12-17 (Joel):** a count only (A34).
7. ~~A URL with a teacher or school dropdown instead of a code~~ **Decided 2026-12-17 (Joel):**
   keep the code, with no school step (A35).

## Dependent specs

- **#7 logging minutes** starts from `my_children()`.
- **#20 block password sign-in** and **#17 Supabase Pro** must be done before real families are
  told their codes (already on the backlog).

## Builds after approval, in order

1. Migration (status widen, `link_attempts`, the four functions) with pgTAP tests; apply after the
   security advisor shows zero ERRORs.
2. `src/domain/classCode.ts` with Vitest tests.
3. Parent home: Your children and Add a child.
4. Teacher home and admin class page: linked adults and Remove; the sign-off line.
5. `docs/APP_STATE.md`.

One PR (the DELETE policy is narrowed in the same migration).

## Approval checklist
- [x] Joel approves this spec (2026-12-17)
- [ ] Open questions resolved (PTA questions included)
- [ ] Privacy check: each role sees only what it should (deliberate choices: instant links, A26;
      teachers see linked adults' names, A12; co-parents see a count, A34)
- [ ] Dependent specs written (list them): none new; #7 will build on `my_children()`
- [ ] Tests for replaced behaviour identified for deletion (none)
