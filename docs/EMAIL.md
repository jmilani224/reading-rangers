# Email: sign-in emails through our own provider (#18)

Supabase's built-in email only sends to members of the Supabase team, a few emails an hour, and
it will not let us edit the email templates until custom SMTP is on (Joel, 2026-12-15). So parents
cannot sign in until Supabase Auth sends through our own provider. This page compares providers,
records the choice, and lists the setup steps.

_Status 2026-12-15: **Joel chose Brevo** (free plan, 300 emails a day; he is fine with Brevo's
footer). Nothing below has been done yet. Joel does every account, DNS and dashboard step himself,
or approves each one._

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
  - The app exchanges the token itself, so a scanner or the tracking redirect cannot spend it.
  - The typed code needs no link at all.
  - The catch: Brevo's systems see the one-time link. It expires within the hour and works only once.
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

### 2. Authenticate the sending domain
Brevo → Settings → **Senders, domains & dedicated IPs** → Domains → Add a domain:
`mail.reading-rangers.app`. A subdomain keeps the main domain's reputation separate if sending
ever goes wrong.

Brevo can add the records itself if you sign in to Cloudflare from that screen. Brevo replaces an
existing DMARC record that way, but there is none on `mail.` today. Or add them by hand in
Cloudflare (zone `reading-rangers.app`), copying each value from Brevo's screen:

| Type | Name (Cloudflare adds `.reading-rangers.app`) | Value | Notes |
|------|------|-------|-------|
| TXT | `mail` | `brevo-code:…` from Brevo | Proves we own the domain |
| CNAME | `brevo1._domainkey.mail` | `…dkim.brevo.com` from Brevo | DKIM. **DNS only (grey cloud)** |
| CNAME | `brevo2._domainkey.mail` | `…dkim.brevo.com` from Brevo | DKIM. **DNS only (grey cloud)** |
| TXT | `_dmarc.mail` | from Brevo, e.g. `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` | Monitor mode first |

- Brevo may show DKIM as a single TXT record instead of two CNAMEs. Use whatever its screen
  shows.
- Press **Authenticate** in Brevo. It can take a few minutes to a few hours.
- No existing record changes; the website's DNS is untouched.

### 3. Sender
Senders → Add a sender: name `Reading Rangers`, email `sign-in@mail.reading-rangers.app`. No
mailbox is needed for that address; replies go nowhere, which is normal for sign-in email.

### 4. SMTP key
Settings → **SMTP & API** → SMTP tab:
- Note the **SMTP server**, **port** and **login**. The login looks like `…@smtp-brevo.com`; it
  is not your account email.
- Generate a new **SMTP key** named `supabase-auth`. Use an SMTP key, not an API key: the API key
  will not work for SMTP.
- Copy the key once, straight into Supabase (next step). Never put it in the repo, a chat, or a
  `VITE_` setting.

### 5. Supabase SMTP (Authentication → Emails → SMTP Settings)
| Field | Value |
|-------|-------|
| Enable custom SMTP | on |
| Sender email | `sign-in@mail.reading-rangers.app` |
| Sender name | `Reading Rangers` |
| Host | `smtp-relay.brevo.com` |
| Port | `465` (SSL). If saving or sending fails, try `587` |
| Username | the SMTP login from step 4 |
| Password | the SMTP key from step 4 |

### 6. Supabase rate limit (Authentication → Rate Limits)
Supabase starts custom SMTP at 30 emails an hour. Set "emails sent per hour" to **40**. At that
rate a burst takes 7.5 hours to reach Brevo's 300 a day, and a 225-email kickoff day still gets
through in under 6 hours (both worked out with a script). Raise it only with a paid Brevo plan.

### 7. Email templates (`docs/DEPLOY.md` step 5, items 3 and 4)
These can be edited now. Update **Magic link** and **Confirm signup** so each carries the code and
the `token_hash` link, as written in DEPLOY step 5. Keep them short and plain, with no
marketing, as Supabase advises for deliverability.

### 8. Check it
1. Sign in at https://reading-rangers.app with an address that is **not** on the Supabase team
   (for example a family Gmail). The email should arrive from
   `sign-in@mail.reading-rangers.app` with a code, and not in spam.
2. Type the code: you are signed in. Then sign out and try the link on the same device.
3. In Gmail, "Show original" should show `SPF: PASS` (on Brevo's bounce domain), `DKIM: PASS` and
   `DMARC: PASS`.
4. Brevo → Transactional → Logs should show the message as delivered.

## Later, separate items
- **CAPTCHA (Cloudflare Turnstile, free)** on sign-in (#19). Sign-up is open, so anyone can make us
  send emails to any address. That hurts the sending domain's reputation and uses up the daily
  cap.
- **Reminders (#12)** reuse this provider, from a different sender (for example
  `reminders@mail.reading-rangers.app`). Watch the 300-a-day cap.
