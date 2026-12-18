# Backlog

Index of open work. One line per item; detail lives in `backlog-detail.md`. Managed by `/pm`.

Event starts **April 2027**.

## Now

- **2026-12-01**: #2 shipped: https://reading-rangers.app is live from `main` (PR #6). Joel approved
  the #4 data model spec. Next: build #4 (migration, pgTAP isolation tests, types). Payments (#9,
  #10) are **paused** by Joel's call: build the rest of the app first.
- **2026-12-09**: Joel: run on **one free-plan Supabase project** until close to launch (production
  and previews share it; no separate dev project). Supabase Pro is now #17, due before real family
  data arrives. #4 shipped (PR #10) and its migration is applied.

## Before launch

### Foundations
- **#19** CAPTCHA (Cloudflare Turnstile) on sign-in so bots cannot make us send email · Feature · P2
- **#20** Block password sign-in (Supabase Auth hook) so nobody can pre-register a teacher's or parent's address with a password · Tech Debt · P1 · Due before: real staff or families sign up (#13, #6)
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
- **#22** Limit failed class-code tries per class too, not only per account (a new email account gets fresh tries, and a removed adult can claim again from one) · Tech Debt · P1 · Due before: class codes go to real families
- **#23** Class page: show removed family links with Undo; stop showing removed adults' names to teachers · UI Tweak · P3
- **#21** Database check that a student can only move to a class in the same school and event (today only the page limits it; a district admin could move one across schools by API) · Tech Debt · P2
- **#14** Sponsor pages, tiers and emailed click reports · Feature · P2 · SPEC_NEEDED

## Waiting on PTA

- **#16** Replies on the requirements doc (doc written 2026-11-06; no reply as of 2026-11-10), plus the roster questions from the #13 spec: will the school share a roster and who approves it (FERPA); its columns and whether it has teacher emails; who the school admin(s) are; who updates it when a child joins or leaves; plus the #6 class code questions (custody and teacher approval, how codes reach families, teacher-made links) · PTA Decision · P1

## After launch

- Google and Apple sign-in, if not done before launch · Feature · P4
- Roll out to the other district elementary schools · Process · P4

## Recently completed

- 2026-12-18 · #7 Log reading minutes: parent home with family total and progress trails, Log reading (several children, any event day), child page with entries and goal, teacher minutes per student; teachers see totals only (RLS). Migration applied, security advisor 0 ERRORs (PR #27)
- 2026-12-18 · #15 Brand guideline: purple and gold palette (AA contrast computed), Bricolage Grotesque + Atkinson Hyperlegible Next, two flourishes (hilltop trail, big number), app bar and sign-in restyled; parent home and logging mocks for #7 in the design system page (https://claude.ai/artifact/3T1FvWPsPMgZEqeTbpyhYZ). Built without Ashley and Aaron by Joel's call; real logo still open
- 2026-12-17 · #6 Class codes: parents link a child with the class code and the child's name (same answer for every wrong try, 5 failed tries per 15 minutes, 4 adults per child, 8 children per adult); Your children with Unlink; teachers and admins see linked adults and can remove one. Migration applied, security advisor 0 ERRORs. Before real families get codes: #22, #20, #17 (PR #22)
- 2026-12-17 · #13 School and roster setup: page addresses, district page (schools, admin invites), school setup (event, roster CSV import with database preview, classes and class pages, staff invites incl. staff CSV, roster sign-off), teacher home. Real rosters and staff still wait on backlog #17 and #20 (PRs #16-#20 and #21)
- 2026-12-15 · #18 Sign-in email through Brevo on reading-rangers.app; links wait for a tap so mail scanners cannot use them; Gmail and Microsoft 365 work email tested. Joel still to check: link on a phone, and a first-time Outlook/school inbox in about a week (PR #14)
- 2026-12-15 · #5 Email sign-in: passwordless code or link, sign-out, account home page with editable name and roles; display-name migration applied, security advisor 0 ERRORs (PR #12)
- 2026-12-09 · #4 Data model and RLS: 12 tables, 85 pgTAP tests, generated types, goal math; migration applied, security advisor 0 ERRORs (PR #10)
- 2026-12-01 · #2 Cloudflare hosting (Workers Builds) and the reading-rangers.app domain, build guard, security headers, `/ship` deploy check (PR #6)
- 2026-11-10 · #3 App skeleton: Vite + React + TypeScript, supabase-js, oxlint, Vitest, CI build (PR #4)
- 2026-11-10 · #1 Frontend stack chosen: Vite + React + TypeScript SPA on Cloudflare Pages, supabase-js with RLS (see CLAUDE.md "Stack")
- 2026-11-10 · Repo scaffolding: `/pm`, `/ship`, code-reviewer, rls-auditor, review gate, backlog
