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
     `supabase/migrations/20261219120000_block_password_sign_in.sql`, already applied). It refuses any token for a session that signed in with a password, at sign-in and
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
   - **Email changes are refused by the database (#25)**, nothing to turn on. Staff invites are
     claimed by confirmed email, so a trigger on `auth.users`
     (`supabase/migrations/20261222040000_block_email_change.sql`) refuses every email change:
     a user's request through the Auth API, its confirmation, and an edit in the dashboard's
     Users page (which shows "Error updating user"). For a mistyped address, prefer fixing the
     invite and having the person sign in with the right address (a new account). If an account
     must be edited, first check the person really reads the new inbox, then run in the SQL
     editor, in one go (it unconfirms the address and signs them out, so their next code sign-in
     proves the new inbox before any invite is claimed):
     ```sql
     begin;
     set local reading_rangers.allow_email_change = 'on';
     -- The new address in lowercase. Clears every pending code, as Supabase Auth itself does
     -- when it changes an email, so a code sent to the old address cannot sign in.
     update auth.users set email = 'new@address', email_confirmed_at = null,
       confirmation_token = '', confirmation_sent_at = null, recovery_token = '', recovery_sent_at = null,
       email_change = '', email_change_token_current = '', email_change_token_new = '',
       email_change_sent_at = null, reauthentication_token = '', reauthentication_sent_at = null
      where id = '<user id>';
     update auth.identities set identity_data = identity_data
         || jsonb_build_object('email', 'new@address', 'email_verified', false)
      where user_id = '<user id>' and provider = 'email';
     delete from auth.one_time_tokens where user_id = '<user id>';
     delete from auth.sessions where user_id = '<user id>';
     commit;
     ```
     If Supabase Auth ever fails after a platform upgrade with "cannot change their email
     address" in its logs, this trigger is the thing to check.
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

## Database migrations (automatic on merge)

`.github/workflows/migrate.yml` applies new files in `supabase/migrations/` to the production
Supabase project whenever they reach `main` (and on demand from Actions → Apply migrations → Run
workflow, on `main` only). The merge is the approval for the migration: before merge, the PR's
**Database** job applies every migration to a fresh stack, runs the pgTAP tests and fails on any
security advisor ERROR. After the push, the run checks that the database has nothing left to apply
and that the advisor still shows no ERROR. Migrations are no longer applied by hand or through the
Supabase connector. A red run arrives as an email from GitHub; read its log before merging anything
else.

Because merge now means "live in the database", rule 7 matters at review time: a migration that
drops or renames something the deployed code reads must wait for its own PR, after the code that
stops reading it is deployed and checked. The Cloudflare deploy and the migration run side by side,
so for a minute or two new code can be live before its migration is.

One-time setup (Joel). **Do steps 1 to 4 before merging the PR that adds the workflow**; its merge
starts the first run.

1. **Token.** Supabase dashboard → your avatar → **Account preferences → Access Tokens**
   (https://supabase.com/dashboard/account/tokens) → **Generate new token**. Name it
   `reading-rangers GitHub migrations`. A token without scopes can change **every** project in
   your Supabase account, so if the page offers scopes, limit it to this project and to
   `database_write`, `database_pooling_config_read`, `projects_read`, `advisors_read` and
   `branching_production_read`. Pick an expiry (a year is fine) and tell Claude the date so it goes
   on the backlog. Copy the token; it is shown once.
2. **Environment.** GitHub → the repo → **Settings → Environments → New environment**
   (https://github.com/jmilani224/reading-rangers/settings/environments/new), name `production`.
   Under **Deployment branches and tags**, choose **Selected branches and tags** → **Add deployment
   branch or tag rule** → `main`. Save.
3. **Secret.** On that `production` environment page, **Environment secrets → Add environment
   secret**: name `SUPABASE_ACCESS_TOKEN`, value the token. Put it here, not under repository
   secrets: an environment secret reaches only jobs that run from `main`, so a workflow pushed on
   another branch cannot read it. No database password is needed.
4. **Required checks.** **Settings → Branches → `main` rule → Edit**. Under "Require status checks
   to pass", add **Database** next to Checks and Code review gate. Optionally tick "Require
   branches to be up to date before merging" so two PRs that each add a migration are tested
   together. Save.
5. After the merge: **Actions → Apply migrations** shows a run on `main`. It must be green.

The project ref (`dwolekmilbwxfehttwgm`) is in the workflow itself; it is public, the same one in
`VITE_SUPABASE_URL`. The workflow never runs on pull requests, and its job refuses any branch but
`main`. If the token expires or is revoked, runs fail at "Token is set" or "Migrations still to
apply" until a new one is saved in the environment.

When a run fails:

- "Remote migration versions not found in local migrations directory": someone changed the
  database outside the repo. Do not force it: put that change in a migration file, or ask before
  using `supabase migration repair`.
- A pending file older than the newest applied one (two PRs that raced): in a new PR, rename the
  unapplied file to a later timestamp. Never add `--include-all` to the workflow without a review.
- A migration's SQL fails: files before it stay applied. Check what of the failing file landed
  (`supabase migration list` in the log, the Table Editor) before fixing it in a new PR; the next
  run continues from there.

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
