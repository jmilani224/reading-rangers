# Backlog

Index of open work. One line per item; detail lives in `backlog-detail.md`. Managed by `/pm`.

Event starts **April 2027**.

## Now

- **2026-12-22 wrap**: #22 per-class code try limit shipped (PR #31), and merging to `main` now
  applies migrations to production (PR #32; its first run applied #22's migration). #20 is merged
  but waits on Joel to turn on the access token hook (`docs/DEPLOY.md` step 5). Next: #25 email
  change route, the last P1 before real staff are invited; then #17 Supabase Pro before the first
  real roster. Payments (#9, #10) stay paused, so #11 leaderboards waits too.

## Before launch

### Foundations
- **#19** CAPTCHA (Cloudflare Turnstile) on sign-in so bots cannot make us send email · Feature · P2
- **#20** MERGED, migration applied 2026-12-19 (PR #29); waiting on Joel to turn the hook on in the dashboard and run the hand check (`docs/DEPLOY.md` step 5) · Block password sign-in (Supabase Auth hook) so nobody can pre-register a teacher's or parent's address with a password · Tech Debt · P1 · Due before: real staff or families sign up (#13, #6)
- **#17** Move Supabase to Pro ($25/month) and separate previews from real data, before real family data arrives · Tech Debt · P0 · Due before: the first real roster import

### Families and reading
- **#8** Teacher sessions count toward student goals · Feature · P2
- **#24** Small follow-ups from the #7 review (stale comment, teacher-delete pgTAP case, home loads reading twice, one class_reading call per class) · Tech Debt · P3

### Donations
- **#9** Test Zeffy: does a student-name custom field come through the API/webhook? · Open Question · P0 · PAUSED (2026-12-01)
- **#10** Donation flow and payment webhook (Zeffy, or Stripe fallback) · Feature · P1 · SPEC_NEEDED · PAUSED (2026-12-01) · Blocked by: #9

### Leaderboards and comms
- **#11** Leaderboards (signed-in only): readers by class/grade/school, donations by class/grade · Feature · P1 · SPEC_NEEDED · Blocked by: #10
- **#12** Email reminders (reuse Brevo from #18) · Feature · P2

### Admin
- **#23** Class page: show removed family links with Undo; stop showing removed adults' names to teachers · UI Tweak · P3
- **#25** IN_PROGRESS (2026-12-22) Block the email-change route to someone else's invites: a stranger changes their own account's email to an address with no account yet; if the owner clicks the confirm email, the stranger can claim that address's staff invites · Tech Debt · P1 · Due before: real staff are invited
- **#26** Small follow-ups from the #20 review (more hook test cases, refresh check and test-user cleanup in the hand check, duplicate `hook` key note in config.jsonc, pre-registrant picks the starting display name) · Tech Debt · P3
- **#27** Small follow-ups from the #22 review (admin class delete vs claim deadlock, paused-code-past-edit-window test, two-school pause test, old code rows cleaned only on the next claim) · Tech Debt · P3
- **#21** Database check that a student can only move to a class in the same school and event (today only the page limits it; a district admin could move one across schools by API) · Tech Debt · P2
- **#14** Sponsor pages, tiers and emailed click reports · Feature · P2 · SPEC_NEEDED

## Waiting on PTA

- **#16** Replies on the requirements doc (doc written 2026-11-06; no reply as of 2026-11-10), plus the roster questions from the #13 spec: will the school share a roster and who approves it (FERPA); its columns and whether it has teacher emails; who the school admin(s) are; who updates it when a child joins or leaves; plus the #6 class code questions (custody and teacher approval, how codes reach families, teacher-made links) · PTA Decision · P1

## After launch

- Google and Apple sign-in, if not done before launch · Feature · P4
- Roll out to the other district elementary schools · Process · P4

## Recently completed

- 2026-12-22 · Migrations apply to production on merge to `main` ("Apply migrations" workflow, Database is a required check); first run applied #22 (PR #32)
- 2026-12-22 · #22 Class code try limit per code: 30 failed tries an hour from any accounts pauses the code for an hour; 20 new pgTAP tests. Migration applied by the new workflow. A removed adult linking again from a new account still waits on teacher approval (#16) (PR #31)
- 2026-12-18 · #7 Log reading minutes: parent home with family total and progress trails, Log reading (several children, any event day), child page with entries and goal, teacher minutes per student; teachers see totals only (RLS). Migration applied, security advisor 0 ERRORs (PR #27)
- 2026-12-18 · #15 Brand guideline: purple and gold palette (AA contrast computed), Bricolage Grotesque + Atkinson Hyperlegible Next, two flourishes (hilltop trail, big number), app bar and sign-in restyled; parent home and logging mocks for #7 in the design system page (https://claude.ai/artifact/3T1FvWPsPMgZEqeTbpyhYZ). Built without Ashley and Aaron by Joel's call; real logo still open
- 2026-12-17 · #6 Class codes: parents link a child with the class code and the child's name (same answer for every wrong try, 5 failed tries per 15 minutes, 4 adults per child, 8 children per adult); Your children with Unlink; teachers and admins see linked adults and can remove one. Migration applied, security advisor 0 ERRORs. Before real families get codes: #22, #20, #17 (PR #22)
- 2026-12-17 · #13 School and roster setup: page addresses, district page (schools, admin invites), school setup (event, roster CSV import with database preview, classes and class pages, staff invites incl. staff CSV, roster sign-off), teacher home. Real rosters and staff still wait on backlog #17 and #20 (PRs #16-#20 and #21)
- 2026-12-15 · #18 Sign-in email through Brevo on reading-rangers.app; links wait for a tap so mail scanners cannot use them; Gmail and Microsoft 365 work email tested. Joel still to check: link on a phone, and a first-time Outlook/school inbox in about a week (PR #14)
- 2026-12-15 · #5 Email sign-in: passwordless code or link, sign-out, account home page with editable name and roles; display-name migration applied, security advisor 0 ERRORs (PR #12)
- 2026-12-09 · #4 Data model and RLS: 12 tables, 85 pgTAP tests, generated types, goal math; migration applied, security advisor 0 ERRORs (PR #10)
