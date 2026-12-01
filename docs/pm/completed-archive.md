# Completed archive

Closed backlog rows, verbatim, oldest first. Read only for questions about past work.

| 1 | Frontend framework | Must be cheap to host on a free tier, work well on phones, and pair with Supabase Auth and RLS. Decide with the hosting choice (#2) in mind. Record the decision and the reasons in `CLAUDE.md` "Stack". | Closed 2026-11-10: Vite + React + TypeScript SPA on Cloudflare Pages; see CLAUDE.md "Stack".
| 2 | Cloudflare Pages | From the #3 review: when Pages is wired up, make the production build fail if Supabase settings are missing or hold a secret key (`loadEnv` + `readSupabaseConfig` in `vite.config.ts`, only when `CF_PAGES` is set so CI still builds). | Closed 2026-12-01: live at https://reading-rangers.app (PR #6); see `docs/DEPLOY.md`.
