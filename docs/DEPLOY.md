# Deploying to Cloudflare Pages

The app is a static Vite build hosted on Cloudflare Pages (free plan, commercial use allowed), at
**https://reading-rangers.app** (bought on Cloudflare Registrar, 2026-12-01).
Pages builds from GitHub: every merge to `main` deploys production, and every push to another
branch gets a preview URL. **Deploy only through Git.** A manual `wrangler pages deploy` skips the
build guard below.

## One-time setup (Joel, in the Cloudflare dashboard)

1. **Workers & Pages → Create → Pages → Connect to Git**, pick `jmilani224/reading-rangers`.
2. Build settings:
   - Framework preset: **None** (or Vite)
   - Production branch: `main`
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version comes from `.node-version` (22).
3. **Environment variables** (Settings → Variables and Secrets), for both Production and Preview:
   - `VITE_SUPABASE_URL`: the project URL from Supabase → Project Settings → API
   - `VITE_SUPABASE_ANON_KEY`: the **anon / publishable** key from the same page
   - Never the `service_role` or `sb_secret_` key, under any name. The build refuses one (see below).
   - Use plain text variables. Both values end up in the page anyway; RLS protects the data.
4. **Custom domain** (Custom domains → Set up a domain): add `reading-rangers.app`. The domain is
   on Cloudflare Registrar, so the DNS record and certificate are created automatically. `.app`
   domains only work over HTTPS, which Pages provides.
5. In **Supabase → Authentication → URL Configuration**, set the Site URL to `https://reading-rangers.app`, add `https://reading-rangers.app/**` to the redirect URLs, and
   add `https://*.<pages-project>.pages.dev/**` to the redirect URLs so sign-in links work on
   previews (needed from #5).
6. **Previews and real data.** Preview URLs are public, and with the same variables they talk to
   the production database. RLS still limits what any code can read. Protect previews with
   Cloudflare Access (free for small teams) now, and switch the Preview variables to the dev
   Supabase project once it exists (see the #4 spec).

## What protects a deploy

- `vite.config.ts` fails the build on Pages (`CF_PAGES` is set) when either Supabase setting is
  missing or any `VITE_` setting holds a secret key, so a broken config never goes live. The app
  reads only the two Supabase settings by name, so other `VITE_` values are not bundled.
- `public/_headers` sets a Content Security Policy that only allows this site and `*.supabase.co`,
  turns on HSTS, blocks framing, and caches the fingerprinted `/assets/*` files for a year.
- Pages serves `index.html` for unknown paths (there is no top-level `404.html`), so app routes
  work on reload without a redirects file.

## Checking a deploy

A green tick is not evidence. After a merge:

1. Cloudflare dashboard → the project → Deployments: the latest production deployment shows the
   merged commit's sha and status Success.
2. Load the site on a phone-width window. The home page renders with no "Setup problem" message.
3. In the browser's developer tools, the Network tab shows no blocked (CSP) requests and the
   response for `/` carries the `Content-Security-Policy` header.
