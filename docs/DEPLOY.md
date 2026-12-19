# Deploying to Cloudflare

The app is a static Vite build hosted on Cloudflare as a **Worker with static assets**, built by
**Workers Builds** from GitHub (free plan, commercial use allowed). Joel set it up this way on
2026-12-01 rather than as a Pages project. The Worker's settings (assets folder, single-page-app
fallback, workers.dev and preview URLs, previews) are in `wrangler.jsonc`; the custom domain is
managed in the dashboard. It is live at
**https://reading-rangers.app** (bought on Cloudflare Registrar, 2026-12-01).
Cloudflare builds from GitHub: every merge to `main` deploys production, and every push to another
branch gets a preview build (its result shows as the "Workers Builds" check on the PR; the log is
in the Cloudflare dashboard). **Deploy only through Git.** A manual `wrangler deploy` skips the
build guard below.

## One-time setup (Joel, in the Cloudflare dashboard)

1. **Workers & Pages → Create → Import a repository**, pick `jmilani224/reading-rangers`. (Done.)
2. Build settings (Settings → Build), as Workers Builds names them:
   - Production branch: `main`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`; non-production branches run `npx wrangler preview`,
     which needs the `previews` block in `wrangler.jsonc` (without it, preview builds fail after
     a successful build with "missing a `previews` block").
   - Everything else (the `dist` assets folder, the single-page-app fallback, `workers_dev` and
     `preview_urls` both on) comes from `wrangler.jsonc`. It lists no `routes` on purpose: with
     none, deploys leave the dashboard's custom domains alone.
   - Node version comes from `.node-version` (22).
3. **Build settings come from the repo.** `.env.production` (committed, decided 2026-12-09) holds
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the **publishable** key), so every Cloudflare
   build, production and previews, gets them without dashboard variables. Both values end up in
   the page anyway; RLS protects the data. Dashboard build variables (Settings → Build →
   Variables and secrets) are optional and win over the file if set; a preview branch copies the
   Previews Base variables only when its preview is first created, which is why the file is
   simpler. A build with neither stops at the build guard ("missing VITE_SUPABASE_URL and
   VITE_SUPABASE_ANON_KEY").
   - Never the `service_role` or `sb_secret_` key, in the file or under any `VITE_` name. Every
     build refuses one, GitHub CI included (see below).
   - Local `npm run build` uses these values too. To build against a local stack instead, put
     the settings in `.env.production.local` (gitignored); `.env.local` does not override them.
4. **Custom domain** (Custom domains → Set up a domain): add `reading-rangers.app`. The domain is
   on Cloudflare Registrar, so the DNS record and certificate are created automatically. `.app`
   domains only work over HTTPS, which Cloudflare provides.
5. **Supabase Auth for email sign-in (#5)**, in the Supabase dashboard. _2026-12-15 (Joel): URL
   configuration and the Email provider are done as below, with no preview redirect URL. Custom
   SMTP (Brevo, #18, `docs/EMAIL.md`) and both email templates are done as of 2026-12-15._
   - Authentication → URL Configuration: Site URL `https://reading-rangers.app`; redirect URLs
     `https://reading-rangers.app/**` and `http://localhost:5173/**` (local dev; reconsider it
     once real data arrives, #17).
   - **Never add a bare `https://*.workers.dev/**`** (or any wildcard that covers other people's
     sites). Anyone can ask Supabase to send a real sign-in email to any address with any allowed
     redirect, so a too-wide entry lets an attacker's own workers.dev page receive a parent's
     session from a link the parent trusts. To sign in on previews, copy one real preview URL
     from the Cloudflare dashboard and allow only this Worker's previews, in the form
     `https://*-reading-rangers.<our-account-subdomain>.workers.dev/**`. Check the list whenever
     this step changes.
   - Authentication → Sign In / Providers → Email: enabled, "Allow new users to sign up" on (a
     parent's first sign-in creates their account).
   - **Security requirement (#13):** on the same page, **"Confirm email" ON** and **"Secure email
     change" ON**; phone, anonymous and other providers OFF. Staff invites (`claim_my_invites`)
     give a school role to whoever owns the invited address, and these settings are what make a
     confirmed email mean "read that inbox". The function also refuses sessions that did not sign
     in by emailed code or link (JWT `amr` method `otp`, `magiclink` or `email/signup`).
     Supabase Auth still accepts password sign-ups through its API although the app never uses
     them, so password sessions are refused by a hook (#20, below).
   - **Authentication → Hooks → Customize Access Token (JWT) Claims hook (#20):** enable it,
     type **Postgres**, schema **`private`**, function **`custom_access_token_hook`** (from
     `supabase/migrations/20261219120000_block_password_sign_in.sql`; apply the migration
     first). It refuses any token for a session that signed in with a password, at sign-in and
     at every refresh, and passes every other token through. Check it once after turning it on:
     sign in to the app by code (must still work), then, with the public key, sign up a new test
     address with a password and confirm it through the "Confirm signup" email; signing in with
     that password must now fail with "Reading Rangers does not use passwords". From a terminal,
     with `URL` and `KEY` set to the two values in `.env.production` and an inbox you own:
     ```sh
     curl -s "$URL/auth/v1/signup" -H "apikey: $KEY" -H "Content-Type: application/json" \
       -d '{"email":"you+pwtest@example.com","password":"a-long-test-password-1"}'
     # confirm through the email it sends, then:
     curl -s "$URL/auth/v1/token?grant_type=password" -H "apikey: $KEY" -H "Content-Type: application/json" \
       -d '{"email":"you+pwtest@example.com","password":"a-long-test-password-1"}'
     ```
     The second call must return the error, not an `access_token`. If code sign-in
     ever fails for everyone, this hook is the first thing to turn off. **Do not invite real
     staff or let real families sign up until this hook is on and checked.**
   - Authentication → Emails: edit **both** "Magic link" (returning users) and **"Confirm
     signup"** (a new account's first email, while "Confirm email" is on) so each carries the
     code and a link back to the app, not to Supabase. The bodies and subjects are in
     `docs/email-templates/` (see `docs/EMAIL.md` step 7). Each link is
     `{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=email`
     (`type=signup` in Confirm signup). The app exchanges the hash itself, so no session
     token is put in the URL or browser history, and an email scanner that opens the link without
     running the page cannot use it up. Editing templates may need custom SMTP first (#18).
   - Until then the default emails carry Supabase's own link only. It still works (the app reads
     the `#access_token` it returns), but supabase-js leaves that URL in the browser's history and
     link-scanning school email can spend the link before the parent taps it. Acceptable for team
     testing; the templates above replace it before families sign up (#18).
   - Until custom SMTP (#18), Supabase's built-in email only sends to members of the Supabase
     project's team, a few emails an hour, so only the team can sign in.
6. **One Supabase project for everything (until #17).** Production and preview builds use the
   same free-plan Supabase project (decided 2026-12-09), so preview builds use the same two values
   from `.env.production`. That is safe only while the database has no real
   family data. Before real families sign up (#17, Supabase Pro), either give previews their own
   database or protect preview URLs with Cloudflare Access (free for small teams), or turn them
   off by setting `"preview_urls": false` in `wrangler.jsonc` (a dashboard toggle is undone by the
   next deploy).

## What protects a deploy

- `vite.config.ts` fails every `vite build` (Cloudflare, GitHub CI and local) when either
  Supabase setting is missing or any `VITE_` setting holds a secret key, so a broken config never
  goes live and a committed secret fails the PR's Checks job. The app
  reads only the two Supabase settings by name, so other `VITE_` values are not bundled.
- `public/_headers` sets a Content Security Policy that only allows this site and `*.supabase.co`,
  turns on HSTS, blocks framing, and caches the fingerprinted `/assets/*` files for a year.
- Unknown paths serve the app (checked 2026-12-01: `/some/route` returns 200 with `index.html`), so
  app routes work on reload without a redirects file.

## Checking a deploy

A green tick is not evidence. After a merge:

1. Cloudflare dashboard → the project → Deployments: the latest production deployment shows the
   merged commit's sha and status Success.
2. Load the site on a phone-width window. The home page renders with no "Setup problem" message.
3. In the browser's developer tools, the Network tab shows no blocked (CSP) requests and the
   response for `/` carries the `Content-Security-Policy` header.
