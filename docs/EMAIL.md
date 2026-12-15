# Email: sign-in emails through our own provider (#18)

Supabase's built-in email only sends to members of the Supabase team, a few emails an hour, and
it will not let us edit the email templates until custom SMTP is on (Joel, 2026-12-15). So parents
cannot sign in until Supabase Auth sends through our own provider. This page compares providers,
records the choice, and lists the setup steps.

_Status 2026-12-15: **Joel chose Brevo** (free plan, 300 emails a day; he is fine with Brevo's
footer) and set it up through step 7 the same day, on the **root domain** `reading-rangers.app`
with sender `signin@reading-rangers.app` (not the `mail.` subdomain first planned). DNS was
checked from outside the same day (below). **Step 8, the first real test email, has not been
done yet.**_

## How much email we send

Estimates, worked out with a script on 2026-12-15. The assumption is about 1.5 signed-in adults
per student, which is a guess:

| Scenario | Emails |
|----------|--------|
| Adults at one school (300 students × 1.5) | about 450 |
| Kickoff day, if half of them sign in | about 225 in a day |
| All seven schools | about 3,150 adults |

Each sign-in sends one email. Sessions last weeks on the same phone, so most parents sign in once
or twice per event. Reminders (#12) will reuse this provider and add one email per adult per
reminder, so the busiest days are kickoff and reminder days.

## Options

Prices and limits come from vendor pages and reviews as of 2026-12-15. Check them again before
signing up.

| Provider | Free tier | Paid | Setup with Supabase | Notes |
|----------|-----------|------|---------------------|-------|
| **Resend** | 3,000 a month, **100 a day** | Pro $20/month, 50,000 a month, no daily cap | Listed by Supabase. Has an official Supabase integration and a "Sign in to Cloudflare" button that adds the DNS records automatically. | Modern, made for developers, no footer branding. The 100-a-day cap is below a kickoff day. |
| **Brevo** (chosen) | 300 a day | Starter from about 5,000 a month | Listed by Supabase, with a guide. | Marketing company. Reviews disagree on whether free-plan email carries a "Sent with Brevo" footer. |
| **Amazon SES** | 3,000 a month for 12 months (or AWS credits for new accounts) | About $0.10 per 1,000 | Listed by Supabase. | Cheapest by far (10,000 emails is about $1). New accounts start in a sandbox (verified recipients only, 200 a day) until AWS approves a production request. More AWS setup. |
| **Cloudflare Email Sending** | None: needs Workers Paid ($5/month), which includes 3,000 a month | $0.35 per 1,000 after that | SMTP supported | **Beta.** Our domain and hosting are already on Cloudflare. $60 a year for Workers Paid. |
| **Postmark** | 100 a month (test only) | From about $15/month | Listed by Supabase. | Best reputation for transactional email, but no usable free tier. |
| **SendGrid** | Free tier ended (2025) | Paid only | Listed by Supabase. | Not worth it at our size. |

## Decision: Brevo (Joel, 2026-12-15)

1. **$0 at our volume.** 300 a day covers an estimated kickoff day (about 225), with room to spare.
2. **Works with Supabase.** Supabase lists it, and Brevo publishes its own Supabase guide.
3. **Trade-offs Joel accepted:**
   - Free-plan emails may carry Brevo's footer.
   - Brevo may review a new account before it can send, which can take a day or two.
   - Free accounts share sending servers with other Brevo customers.

**Things to know:**
- **Links in emails are tracked.** Brevo rewrites links in transactional email for click tracking.
  Only Enterprise customers can ask support to turn this off (Brevo community, staff reply). Our
  sign-in still works:
  - The rewritten link redirects to our `/?token_hash=` page.
  - The token is used only when the person taps "Finish signing in" on that page, so a scanner
    that just opens the link (or the tracking redirect) does not spend it. (Until 2026-12-15 the
    page used it on load, and a scanner did; see step 8.)
  - The typed code needs no link at all.
  - The catch: Brevo's systems see the one-time link. It works once, and expires after the
    project's email OTP expiry (Supabase → Authentication → Providers → Email; Supabase recommends
    an hour or less).
- **Daily limit.** If reminders (#12) push past 300 a day, Brevo's paid plans or a second
  provider for reminders are the options. Decide that in #12.
- **Fallbacks, if Brevo refuses the account or deliverability is poor:**
  - Resend: free up to 100 a day; Pro at $20 a month for event months.
  - Amazon SES: about $0.10 per 1,000 emails.

## Setup steps (Brevo)

Nothing secret goes in this repo. The Brevo SMTP key lives only in Brevo and in the Supabase
dashboard.

### 1. Brevo account
1. Sign up at brevo.com, on the Free plan, with the email address that should own the account
   (one the PTA can reach if Joel hands the project over). Turn on two-factor sign-in.
2. Fill in the organization profile Brevo asks for (the PTA, for a school read-a-thon). Brevo may
   review the account before transactional sending is turned on.

### 2. Authenticate the sending domain (done 2026-12-15)
Brevo → Settings → **Senders, domains & dedicated IPs** → Domains: **`reading-rangers.app`** (the
root domain; Joel chose it over a `mail.` subdomain). Records added by hand in Cloudflare, and
read back over public DNS on 2026-12-15:

| Type | Name | Value | Check |
|------|------|-------|-------|
| TXT | `reading-rangers.app` | `brevo-code:…` | Present |
| CNAME | `brevo1._domainkey` | `b1.reading-rangers-app.dkim.brevo.com` | Present, DNS only (answers as a CNAME); resolves to a DKIM key |
| CNAME | `brevo2._domainkey` | `b2.reading-rangers-app.dkim.brevo.com` | Present, DNS only; resolves to a DKIM key |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` | Present, monitor mode |

What this means:
- **DMARC passes on DKIM.** No SPF record is needed for our domain, because Brevo sends from its
  own bounce domain; DMARC passes through the DKIM signature.
- **The root domain has no MX record**, so nobody can email `@reading-rangers.app`, and replies
  to `signin@` bounce. That is fine for sign-in email.
- **If the domain ever gets real mailboxes** (for example Google Workspace for the PTA), the
  records above can stay. Add that provider's MX and SPF records, and keep its DKIM selector
  different from `brevo1` and `brevo2`.
- **`p=none` only reports, it never blocks.** Once a few weeks of sending look clean in Brevo's
  DMARC reports, consider `p=quarantine` so nobody can spoof `@reading-rangers.app`.

### 3. Sender (done)
Sender `Reading Rangers <signin@reading-rangers.app>`. No mailbox is needed for that address.

### 4. SMTP key (done)
Settings → **SMTP & API** → SMTP tab:
- Note the **SMTP server**, **port** and **login**. The login looks like `…@smtp-brevo.com`; it
  is not your account email.
- Generate a new **SMTP key** named `supabase-auth`. Use an SMTP key, not an API key: the API key
  will not work for SMTP.
- Copy the key once, straight into Supabase (next step). Never put it in the repo, a chat, or a
  `VITE_` setting.

### 5. Supabase SMTP (Authentication → Emails → SMTP Settings) (done)
| Field | Value |
|-------|-------|
| Enable custom SMTP | on |
| Sender email | `signin@reading-rangers.app` |
| Sender name | `Reading Rangers` |
| Host | `smtp-relay.brevo.com` |
| Port | `465` (SSL). If saving or sending fails, try `587` |
| Username | the SMTP login from step 4 |
| Password | the SMTP key from step 4 |

### 6. Supabase rate limit (Authentication → Rate Limits) (done)
Supabase starts custom SMTP at 30 emails an hour. Set "emails sent per hour" to **40**. At that
rate a burst takes 7.5 hours to reach Brevo's 300 a day, and a 225-email kickoff day still gets
through in under 6 hours (both worked out with a script). Raise it only with a paid Brevo plan.

### 7. Email templates (`docs/DEPLOY.md` step 5, items 3 and 4)
First versions were done 2026-12-15. They were one line of text and one link, and Microsoft 365
put the first one in junk. mail-tester.com scored it 7.2/10: authentication all passed, but the
body was 6% text (-1.0), Brevo's tracking images have no alt text (-0.5), and the message is
HTML only (-0.1). Two more fade or are outside our control: a domain registered in the last 14
days (-1.0, fades) and Brevo's bounce domain (-0.25). Brevo's shared IP is on one blocklist
(SWINOG, -0.5) and one allowlist (Hostkarma, +0.5), so those cancel.

Fuller versions, with a plain subject, the code first, a short "who sent this and why" and a
button that opens the "Finish signing in" page, are in `docs/email-templates/`. In Supabase →
Authentication → Emails, paste each into its template's **Message body** and set its subject:

| Template | Subject | File |
|---|---|---|
| Magic link | `Your Reading Rangers sign-in code` | `docs/email-templates/magic-link.html` |
| Confirm signup | `Welcome to Reading Rangers: your sign-in code` | `docs/email-templates/confirm-signup.html` |

They use Supabase's `{{ .Token }}`, `{{ .TokenHash }}`, `{{ .SiteURL }}` and `{{ .Email }}`.
Keep the link's `type=email` (Magic link) and `type=signup` (Confirm signup). Keep them plain,
with no images or marketing. After changing them, send one to a fresh mail-tester.com address
and compare with the 7.2 above.

### 8. Check it (first test 2026-12-15)
**Result:** a Gmail address worked. A work (Microsoft 365) address failed in three ways:
- **Junk folder.**
- **The typed code was refused.**
- **The link gave "site can't be reached".**

The Supabase auth logs show the cause of the code failure. About 25 seconds after the email was
sent, a hidden browser on a Microsoft network (Windows, a different IP from Joel's) opened the
link. It ran our page and used up the one-time token, which killed the code too.

**Fix:** the link page now waits for a tap on "Finish signing in" before using the token
(`src/pages/FinishSignIn.tsx`), as Supabase advises for email scanners. "Site can't be reached"
was most likely the work network blocking Brevo's click-tracking domain. It is unconfirmed, and
the code is the fallback either way.

To check delivery:
1. Sign in at https://reading-rangers.app with an address that is **not** on the Supabase team
   (for example a family Gmail). The email should arrive from
   `signin@reading-rangers.app` with a code, and not in spam.
2. Type the code: you are signed in. The code and the link are the same one-time token, so to
   test the link, sign out and ask for a **new** email first. Retest with a Microsoft 365 address:
   the link page should wait for the tap, and the auth logs should show no `/verify` before it.
3. In Gmail, "Show original" should show `SPF: PASS` (on Brevo's bounce domain), `DKIM: PASS` and
   `DMARC: PASS`.
4. Brevo → Transactional → Logs should show the message as delivered.

## Later, separate items
- **CAPTCHA (Cloudflare Turnstile, free)** on sign-in (#19). Sign-up is open, so anyone can make us
  send emails to any address. That hurts the sending domain's reputation and uses up the daily
  cap.
- **Reminders (#12)** reuse this provider, from a different sender (for example
  `reminders@reading-rangers.app`). Watch the 300-a-day cap.
