# Deploying to Cloudflare

The app is a static Vite build hosted on Cloudflare as a **Worker with static assets**, built by
**Workers Builds** from GitHub (free plan, commercial use allowed). Joel set it up this way on
2026-12-01 rather than as a Pages project. Its deploy settings live in the dashboard (no wrangler
config is committed yet). It is live at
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
   - Deploy command: `npx wrangler deploy` (the default); non-production branches use
     `npx wrangler versions upload` (the default)
   - The static assets folder is `dist`, and unknown paths must fall back to `index.html`
     (single-page app). Both are set by Cloudflare's setup today; a committed `wrangler.jsonc`
     would make that reviewable (follow-up).
   - Node version comes from `.node-version` (22).
3. **Build variables** (the Worker's Settings → Build → Variables and secrets; these are read at
   build time, which is what Vite needs). Set them for **both** the production branch and
   non-production branches, with the same values; a preview build without them stops at the
   build guard ("missing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY"):
   - `VITE_SUPABASE_URL`: the project URL from Supabase → Project Settings → API
   - `VITE_SUPABASE_ANON_KEY`: the **anon / publishable** key from the same page
   - Never the `service_role` or `sb_secret_` key, under any name. The build refuses one (see below).
   - Use plain text variables. Both values end up in the page anyway; RLS protects the data.
4. **Custom domain** (Custom domains → Set up a domain): add `reading-rangers.app`. The domain is
   on Cloudflare Registrar, so the DNS record and certificate are created automatically. `.app`
   domains only work over HTTPS, which Cloudflare provides.
5. In **Supabase → Authentication → URL Configuration** (needed from #5), set the Site URL to
   `https://reading-rangers.app` and add `https://reading-rangers.app/**` to the redirect URLs.
   Previews are served from a `*.workers.dev` address; copy one real preview URL from the
   dashboard and add its pattern too if sign-in should work on previews.
6. **One Supabase project for everything (until #17).** Production and preview builds use the
   same free-plan Supabase project (decided 2026-12-09), so the non-production build variables
   hold the same two values as production. That is safe only while the database has no real
   family data. Before real families sign up (#17, Supabase Pro), either give previews their own
   database or protect preview URLs with Cloudflare Access (free for small teams) or turn them off.

## What protects a deploy

- `vite.config.ts` fails the build on Cloudflare (`WORKERS_CI` or `CF_PAGES` is set) when either
  Supabase setting is missing or any `VITE_` setting holds a secret key, so a broken config never goes live. The app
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
