# Email: sign-in emails through our own provider (#18)

Supabase's built-in email only sends to members of the Supabase team, a few emails an hour, and
it will not let us edit the email templates until custom SMTP is on (Joel, 2026-12-15). So parents
cannot sign in until Supabase Auth sends through our own provider. This page compares providers,
recommends one, and lists the setup steps.

_Status 2026-12-15: **provider not chosen yet.** Nothing below has been done. Joel decides the
provider and does every account, DNS and dashboard step himself (or approves each one)._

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
| **Brevo** | 300 a day | Starter from about 5,000 a month | Listed by Supabase, with a guide. | Marketing company. Reviews disagree on whether free-plan email carries a "Sent with Brevo" footer. |
| **Amazon SES** | 3,000 a month for 12 months (or AWS credits for new accounts) | About $0.10 per 1,000 | Listed by Supabase. | Cheapest by far (10,000 emails is about $1). New accounts start in a sandbox (verified recipients only, 200 a day) until AWS approves a production request. More AWS setup. |
| **Cloudflare Email Sending** | None: needs Workers Paid ($5/month), which includes 3,000 a month | $0.35 per 1,000 after that | SMTP supported | **Beta.** Our domain and hosting are already on Cloudflare. $60 a year for Workers Paid. |
| **Postmark** | 100 a month (test only) | From about $15/month | Listed by Supabase. | Best reputation for transactional email, but no usable free tier. |
| **SendGrid** | Free tier ended (2025) | Paid only | Listed by Supabase. | Not worth it at our size. |

## Recommendation: Resend

1. **Simplest setup we can get right.** It has an official Supabase integration, and its
   Cloudflare button adds the DNS records automatically. Fewer manual steps means fewer ways to
   break deliverability.
2. **$0 until the event.** The free tier covers setup, testing and the slow months.
3. **Known cost for the busy month.** If kickoff or reminders need more than 100 a day, turn on
   Pro ($20) for March and April and turn it off afterwards: about $40 a year. Supabase's own
   rate limit (below) stops us going over the free cap by accident before then.
4. **Clean emails.** No provider branding in the footer, and it is made for transactional email,
   so it does not mix our sign-in emails with marketing senders.

**Fallback if Joel wants zero monthly cost at any volume:** Amazon SES. It costs more setup time
and needs AWS's sandbox approval, which can take a day or more and is sometimes refused for new
accounts.

## Setup steps (Resend), once Joel approves

Nothing secret goes in this repo. The Resend API key lives only in Resend and in the Supabase
dashboard.

### 1. Resend account
1. Sign up at resend.com with the email address that should own the account (one the PTA can
   reach if Joel hands the project over). Turn on two-factor sign-in.
2. Domains → Add domain → `mail.reading-rangers.app`. Using a subdomain is Resend's
   recommendation: if sending ever goes wrong, the main domain's reputation is unaffected.
   Region: US East.
3. Domain settings: **click tracking and open tracking off**. Tracking rewrites links, which
   breaks Supabase's one-time sign-in links (Supabase docs, production checklist).

### 2. DNS (Cloudflare, zone `reading-rangers.app`)
Easiest: on the Resend domain page, use **Sign in to Cloudflare**. It adds the records itself.
Manual alternative, copying each value from the Resend domain page:

| Type | Name (Cloudflare adds `.reading-rangers.app`) | Value | Notes |
|------|------|-------|-------|
| MX | `send.mail` | from Resend (feedback-smtp…amazonses.com) | Priority 10 |
| TXT | `send.mail` | from Resend (`v=spf1 include:amazonses.com ~all`) | SPF |
| TXT | `resend._domainkey.mail` | from Resend (`p=…` DKIM key) | DKIM |
| TXT | `_dmarc` | `v=DMARC1; p=none;` | Start in monitor mode; tighten to `p=quarantine` once mail flows cleanly. Add `rua=mailto:…` only if someone will read the reports. |

- Every record must be **DNS only (grey cloud)**, not proxied.
- Then press **Verify** in Resend. It usually takes minutes, sometimes longer.
- This changes no existing records: the site's own DNS is untouched.

### 3. Resend API key
API Keys → Create: name `supabase-auth`, permission **Sending access**, domain
`mail.reading-rangers.app` only. Copy it once, straight into Supabase (next step). Never paste it
into the repo, a chat, or a `VITE_` setting.

### 4. Supabase SMTP (Authentication → Emails → SMTP Settings)
| Field | Value |
|-------|-------|
| Enable custom SMTP | on |
| Sender email | `sign-in@mail.reading-rangers.app` |
| Sender name | `Reading Rangers` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | the API key from step 3 |

Alternative: Resend's Supabase integration fills these in for you.

### 5. Supabase rate limit (Authentication → Rate Limits)
Supabase starts custom SMTP at 30 emails an hour. Set "emails sent per hour" to **20** on the
free tier, so a burst cannot use up Resend's 100 a day in a few hours. Raise it (for example to
200) only when Resend is on Pro for the event.

### 6. Email templates (`docs/DEPLOY.md` step 5, items 3 and 4)
Now editable. Update **Magic link** and **Confirm signup** to carry the code and the
`token_hash` link, as written there. Keep them short and plain, with no marketing, per Supabase's
deliverability advice.

### 7. Check it
1. Sign in at https://reading-rangers.app with an address that is **not** on the Supabase team
   (for example a family Gmail). The email arrives from `sign-in@mail.reading-rangers.app`, with
   a code, and is not in spam.
2. Type the code: you are signed in. Then try the link on another device.
3. In Gmail, "Show original" shows `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`.
4. Resend → Emails shows the message as delivered.

## Later, separate items
- **CAPTCHA (Cloudflare Turnstile, free)** on sign-in. Sign-up is open, so anyone can make us send
  emails to any address, which hurts the sending domain's reputation and uses up the daily cap.
  It needs a small code change (the page passes a Turnstile token to `signInWithOtp`) plus the
  CSP, so it is backlog #19.
- **Reminders (#12)** reuse this provider, from a different address (for example
  `reminders@mail.reading-rangers.app`), so a problem with reminders does not affect sign-in.
