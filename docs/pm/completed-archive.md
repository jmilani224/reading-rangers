# Completed archive

Closed backlog rows, verbatim, oldest first. Read only for questions about past work.

| 1 | Frontend framework | Must be cheap to host on a free tier, work well on phones, and pair with Supabase Auth and RLS. Decide with the hosting choice (#2) in mind. Record the decision and the reasons in `CLAUDE.md` "Stack". | Closed 2026-11-10: Vite + React + TypeScript SPA on Cloudflare Pages; see CLAUDE.md "Stack".
| 2 | Cloudflare Pages | From the #3 review: when Pages is wired up, make the production build fail if Supabase settings are missing or hold a secret key (`loadEnv` + `readSupabaseConfig` in `vite.config.ts`, only when `CF_PAGES` is set so CI still builds). | Closed 2026-12-01: live at https://reading-rangers.app (PR #6); see `docs/DEPLOY.md`.
| 18 | Custom email for sign-in | **2026-12-15**: Supabase refuses template edits until custom SMTP is on (Joel). Options compared in `docs/EMAIL.md`; **Joel chose Brevo** (free, 300/day, footer accepted). Brevo click-tracks links in transactional email (off only for Enterprise); our `token_hash` links survive that, and the typed code needs no link. Resend or Amazon SES are the fallbacks. Joel approves accounts, DNS and spending. **Set up 2026-12-15** (Joel): root domain `reading-rangers.app`, sender `signin@reading-rangers.app`, Supabase SMTP on, 40 emails/hour, both templates updated; DNS checked the same day. Remaining: first test email to a non-team address. Found 2026-12-09 while building #5. Supabase's built-in email only delivers to members of the project's team and only a few an hour, so parents cannot sign in until Auth sends through our own SMTP provider (Resend and Brevo both have free tiers and documented Supabase setups). Pick the provider here, since #12 reminders will reuse it. Needs a sending domain on reading-rangers.app (SPF/DKIM records in Cloudflare DNS), the SMTP settings in Supabase, a higher Auth email rate limit, and both the "Magic link" and "Confirm signup" templates edited to carry the code `{{ .Token }}` and a `token_hash` link back to the app (`docs/DEPLOY.md` step 5). Consider Supabase Auth CAPTCHA (Cloudflare Turnstile, free) in the same step: sign-up is open, so anyone can make us send sign-in emails to any address, which hurts the sending domain's reputation. **Closed 2026-12-15** (PR #14): Gmail and Microsoft 365 sign-in tested; Joel to check a phone link and a first-time Outlook inbox. |
| 13 | School and roster setup | **SPEC_APPROVED 2026-12-15** (Joel): `docs/pm/specs/school-roster-setup.md` (assumptions A17-A24, roster questions for the PTA, invite-by-email for staff, sign-off gates class codes). Joel decided: no invite emails in v1; only admins add students; staff CSV invites added. Build order there: migration + pgTAP, CSV parser, routing and invite claim, then the district, school setup and teacher pages. A real roster waits on #17. Closed 2026-12-17 (PRs #16-#20, #21): district page, school setup, class pages, staff invites, teacher home. |
| 6 | Class codes | **Done 2026-12-17** (PR #22, migration applied, advisor 0 ERRORs). **SPEC_APPROVED 2026-12-17** (Joel): `specs/class-codes.md` (assumptions A25-A35). No school step: codes are unique district-wide, so families go to reading-rangers.app, sign in and type the code (Joel weighed per-class links and teacher or school dropdowns). A parent enters the class code plus the child's first and last name; one database function (`claim_child`) checks it, with the same message for every wrong answer, 5 failed tries per 15 minutes, and caps of 4 adults per child and 8 children per adult. Links are instant (Joel: not teacher approval); teachers and admins see linked adults and can remove one, which blocks that account from re-claiming; co-parents see a count, not names. PTA questions added to #16. |
| 7 | Log reading minutes | **SPEC_APPROVED 2026-12-18** (Joel): `specs/reading-logs.md`. Shipped 2026-12-18 (PR #27). Parent home with family total and child cards, Log reading (several children at once, Today / Yesterday / Other day), child page with entries, edit, delete and goal; teacher home gains minutes per student; first motion (trail walk). Two new read functions (`my_reading()`, `class_reading()`); no table changes, the #4 trigger keeps every rule. Assumptions A36-A45. Joel 2026-12-18: teacher minutes stay in #7; goals stay editable during the event. |
| 22 | Per-class try limit | **Done 2026-12-22** (PR #31, migration applied by the Apply migrations workflow). Found 2026-12-17 in the #6 RLS audit. `claim_child`'s limit (5 failed tries per 15 minutes) and the removed-link block (A33) are per account, so someone holding a code who makes new email accounts gets fresh guesses, and a removed adult can link again from a new account. Sketch: add `class_id` to `link_attempts`, record it on failures, refuse when a class has 30 failures in an hour. The custody question in #16 (teacher approval) is the full answer to the second half. |

## Old wrap notes and Recently completed entries

Moved at the 2026-12-18 wrap.

- **2026-12-01**: #2 shipped: https://reading-rangers.app is live from `main` (PR #6). Joel approved
  the #4 data model spec. Next: build #4 (migration, pgTAP isolation tests, types). Payments (#9,
  #10) are **paused** by Joel's call: build the rest of the app first.
- **2026-12-09**: Joel: run on **one free-plan Supabase project** until close to launch (production
  and previews share it; no separate dev project). Supabase Pro is now #17, due before real family
  data arrives. #4 shipped (PR #10) and its migration is applied.

- 2026-12-01 · #2 Cloudflare hosting (Workers Builds) and the reading-rangers.app domain, build guard, security headers, `/ship` deploy check (PR #6)
- 2026-11-10 · #3 App skeleton: Vite + React + TypeScript, supabase-js, oxlint, Vitest, CI build (PR #4)
- 2026-11-10 · #1 Frontend stack chosen: Vite + React + TypeScript SPA on Cloudflare Pages, supabase-js with RLS (see CLAUDE.md "Stack")
- 2026-11-10 · Repo scaffolding: `/pm`, `/ship`, code-reviewer, rls-auditor, review gate, backlog

Moved at the 2026-12-22 wrap.

- **2026-12-18 wrap**: #6 class codes (PR #22), #15 brand guideline (PR #25) and #7 reading logs
  (PR #27) shipped, plus the class code display fix (PR #24); nothing in progress. Next: #20 block
  password sign-in, then #22, both due before real staff and families sign up. Payments (#9, #10)
  stay paused, so #11 leaderboards waits too.
