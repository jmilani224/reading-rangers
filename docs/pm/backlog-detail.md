# Backlog detail

Full rows for open items that need more than a line. Search for `| N |`.

| # | Item | Detail |
|---|------|--------|
| 4 | Data model and RLS | **SPEC_APPROVED 2026-12-01** (Joel): `specs/data-model.md`, built on written assumptions A1-A14 while the PTA has not replied; donation and sponsor tables left to #10 and #14 (payments paused). Multi-school from day one: every school-owned row has `school_id`. Core tables: schools, classes, students, parent-child links, teacher-class links, reading logs, donations, sponsors. RLS policies and isolation tests (two parents, two classes, two schools) are part of the item, not a follow-up. Generate DB types into `src/lib/database.types.ts` and use `createClient<Database>` so queries are typed from day one. |
| 9 | Zeffy test | Zeffy is free to nonprofits and has a read-only API and a `payment.completed` webhook. The open question is whether a custom student-name field arrives on the payment record. If not, Stripe is the fallback. Needs a test campaign on the PTA's Zeffy account or a sandbox. |
| 17 | Supabase Pro before real data | **Decided 2026-12-09** (Joel): one free-plan Supabase project (ref `dwolekmilbwxfehttwgm`) serves production and previews until close to launch, holding test data only; start Pro ($25/month) closer to launch, when there is real data to protect. Pro adds daily backups and no pausing after a week idle (free has neither). Do it before the first real roster or family sign-up (#13, #6), and in the same step decide how previews stop sharing real data: a separate dev project, Cloudflare Access on preview URLs, or previews off (`docs/DEPLOY.md` step 6). P0 because real child data must not sit on a database with no backups or reachable from preview builds. |
| 16 | PTA replies | Questions are in the PTA summary doc (https://claude.ai/artifact/C3sHWqpBAUJf9nwkKZ8Nob). Building continues on the decisions already made. |
