# Transactional Email with Amazon SES on a Custom Domain

An investigation and reference implementation for sending **transactional**
email (password resets, sign-up confirmations, "your story is ready"
notifications, billing receipts) from a custom domain using **Amazon Simple
Email Service (SES)**.

Transactional ≠ marketing. Transactional mail is triggered by a user action,
sent one-recipient-at-a-time, and expected by the recipient. That expectation
is what keeps complaint rates low and deliverability high — but only if the
domain is set up correctly. This guide is mostly about that setup; the actual
"send an email" code is the small part.

---

## TL;DR — what it actually takes

| Area | Effort | One-time? |
|------|--------|-----------|
| Verify domain + DKIM (3 CNAMEs) | ~15 min + DNS propagation | Yes |
| Custom MAIL FROM subdomain (MX + SPF) | ~10 min | Yes |
| DMARC record | ~5 min | Yes |
| Request production access (leave sandbox) | 5 min form, **up to 24h approval** | Yes |
| IAM sending user/role | ~10 min | Yes |
| Configuration set + bounce/complaint handling | ~1–2 hrs | Yes |
| Sending code (SDK or SMTP) | ~1 hr | — |
| **Cost** | **$0.10 per 1,000 emails** | ongoing |

Realistically: **half a day of focused work**, most of it waiting on DNS
propagation and the ~24h production-access review. Budget a day of calendar
time before you can send to real users.

---

## Prerequisites

- An AWS account.
- Control of your domain's DNS (Route 53, Cloudflare, Namecheap, etc.).
- A domain you own, e.g. `yourwriting.com`.
- Decide on a **From** address, e.g. `no-reply@yourwriting.com` or
  `hello@yourwriting.com`.

---

## Step 1 — Pick a region (and commit to it)

SES is regional. Domain identities, configuration sets, and suppression lists
all live in one region. Pick the region closest to your users (e.g.
`us-east-1`, `us-west-2`, `eu-west-1`) and use it everywhere. Sandbox status and
production access are **also per-region** — a common gotcha is getting
production access in `us-east-1` but sending from `us-west-2` and staying
sandboxed.

---

## Step 2 — Verify the domain and enable DKIM

In the SES console → **Identities** → **Create identity** → **Domain**. Enter
`yourwriting.com`.

- Enable **Easy DKIM** with an Amazon-managed key (2048-bit RSA is fine).
- SES generates **three CNAME records**. Add all three to your DNS.
- Leave "Publish DNS records to Route 53" checked if you use Route 53 — it adds
  them automatically.

DKIM cryptographically signs your mail so receivers can verify it wasn't
tampered with and genuinely came from your domain. This is the single most
important deliverability lever. Verification is usually done within minutes but
can take up to 72h depending on your DNS provider's TTL.

**Verify a subdomain instead of the root** if you want to isolate sending
reputation, e.g. verify `mail.yourwriting.com` and send from
`no-reply@mail.yourwriting.com`. For a single small site, verifying the root
domain is simpler and fine.

---

## Step 3 — Custom MAIL FROM domain (SPF alignment)

By default SES uses `amazonses.com` as the envelope MAIL FROM, which means SPF
authenticates against Amazon's domain, not yours. For **DMARC alignment** (and
to look professional in "via amazonses.com" headers), set a **custom MAIL FROM
subdomain**.

In the identity settings → **Custom MAIL FROM domain** → enter e.g.
`mail.yourwriting.com` (or `bounce.yourwriting.com`). SES asks you to add:

- An **MX record** on that subdomain pointing to
  `feedback-smtp.<region>.amazonses.com` (priority 10) — this routes bounces.
- A **TXT (SPF) record**: `v=spf1 include:amazonses.com ~all`

Set the "behavior on MX failure" to **Reject message** for stricter handling,
or **Use default MAIL FROM domain** if you'd rather degrade gracefully.

---

## Step 4 — DMARC

Add a DMARC TXT record at `_dmarc.yourwriting.com`. Start in monitoring mode:

```
v=DMARC1; p=none; rua=mailto:dmarc-reports@yourwriting.com; fo=1
```

Once you've confirmed (via the aggregate reports) that legitimate mail passes
DKIM + SPF alignment, tighten to `p=quarantine` and eventually `p=reject`.
DMARC with alignment is increasingly **required** by Gmail/Yahoo for bulk
senders and materially helps inbox placement even at low volume.

With Steps 2–4 done you'll have the trifecta receivers check: **SPF + DKIM +
DMARC**, all aligned to your domain.

---

## Step 5 — Leave the sandbox (production access)

New SES accounts are in a **sandbox**:

- Only send **to verified** addresses/domains.
- **200 messages / 24 hours**, **1 message/second**.

To send to real users you must request production access. In the console warning
"Your Amazon SES account is in the sandbox" → **Get set up** → **Request
production access**:

- Choose **Transactional** (not Marketing).
- Website URL: your site.
- Describe your use case honestly: "Transactional emails — account
  confirmation, password reset, and notifications for users of my
  AI-assisted creative-writing website. Recipients are users who created an
  account and opted in. Bounces and complaints are processed via SNS and added
  to a suppression list."
- Confirm you handle bounces/complaints and honor unsubscribes.

Approval is typically within **24 hours**. Production access also raises your
quota (starting figures vary by account/use case and grow automatically as you
build a good reputation). **Do this early** — it's the longest pole.

---

## Step 6 — IAM: least-privilege sending credentials

Don't send with root or an admin key. Create a dedicated IAM user (for SMTP or
long-lived keys) **or**, better, an IAM **role** if your app runs on
EC2/ECS/Lambda/App Runner so you avoid static secrets entirely.

Minimal policy (scoped to one identity and one configuration set):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["ses:SendEmail", "ses:SendRawEmail"],
    "Resource": [
      "arn:aws:ses:us-east-1:ACCOUNT_ID:identity/yourwriting.com",
      "arn:aws:ses:us-east-1:ACCOUNT_ID:configuration-set/transactional"
    ]
  }]
}
```

For **SMTP**, generate SMTP credentials from the SES console (they are *derived*
from an IAM user but are a distinct username/password) rather than reusing raw
access keys.

---

## Step 7 — Configuration set + event handling (do NOT skip)

A **configuration set** is a named bundle of rules attached to each send. Create
one called `transactional` and set every email to use it. It gives you:

- **Event publishing**: deliveries, bounces, complaints, opens, clicks → sent to
  **SNS**, **EventBridge**, **CloudWatch**, or **Kinesis Firehose**.
- **Reputation metrics** and optional dedicated IP pools.

### Bounce and complaint handling is mandatory

AWS will throttle or suspend accounts whose **bounce rate exceeds ~5%** or
**complaint rate exceeds ~0.1%**. You must:

1. Route bounce/complaint events (via the configuration set → SNS topic, or
   EventBridge) to a handler (Lambda, webhook, queue).
2. On a **hard bounce** or **complaint**, stop mailing that address — add it to
   your own DB flag.
3. Lean on the **account-level suppression list**: SES can automatically add
   hard-bounced and complained addresses and then silently drop future sends to
   them. Enable it (`SuppressedReasons: BOUNCE, COMPLAINT`).

See [`src/bounce-complaint-handler.mjs`](src/bounce-complaint-handler.mjs) for a
Lambda that consumes SES notifications from SNS.

---

## Step 8 — Send the email

Two interfaces, same backend:

- **SES API v2** (`@aws-sdk/client-sesv2`, `SendEmailCommand`) — recommended for
  app code. IAM-native, no SMTP connection management.
- **SMTP** — use when you have an existing mail library (Nodemailer, Django's
  email backend, etc.) or non-AWS infra. Endpoint:
  `email-smtp.<region>.amazonaws.com` port 587 (STARTTLS) or 465 (TLS).

Runnable Node.js example: [`src/send-email.mjs`](src/send-email.mjs).

```js
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const ses = new SESv2Client({ region: "us-east-1" });

await ses.send(new SendEmailCommand({
  FromEmailAddress: "no-reply@yourwriting.com",
  Destination: { ToAddresses: ["user@example.com"] },
  ConfigurationSetName: "transactional",
  Content: {
    Simple: {
      Subject: { Data: "Reset your password" },
      Body: {
        Html: { Data: "<p>Click <a href=\"...\">here</a> to reset.</p>" },
        Text: { Data: "Reset link: ..." },
      },
    },
  },
}));
```

For templated, repeatable emails, create **SES templates** and use
`SendEmailCommand` with `Content.Template` (server-side templating with
per-recipient variables) instead of building HTML in app code.

---

## Deliverability best practices (transactional-specific)

- **Always send `text/plain` alongside HTML.** Text-only fallback improves
  spam scores.
- **Meaningful, honest subject lines.** No `RE:`/`FWD:` tricks.
- **Set `Reply-To`** to a monitored inbox even if `From` is `no-reply@`.
- **One-click list-unsubscribe** headers even for transactional borderline cases
  (e.g. notification digests) — Gmail/Yahoo reward it.
- **Warm up gradually.** Don't blast thousands on day one from a cold domain;
  ramp volume over days/weeks.
- **Shared vs dedicated IP.** At low volume, use SES's **shared IP pool** (free,
  and reputation is pooled/managed by AWS). A **dedicated IP** ($24.95/mo) only
  makes sense above ~tens of thousands/month or when you need isolation.
- **Monitor the SES reputation dashboard** and consider **Virtual Deliverability
  Manager (VDM)** for per-message insights (note: VDM **doubles** the per-email
  charge — each send counts as 2 message charges).
- **Use the mailbox simulator** (`bounce@simulator.amazonses.com`,
  `complaint@simulator.amazonses.com`, `success@simulator.amazonses.com`) to
  test your bounce/complaint pipeline without hurting your reputation.

---

## Costs (2026)

- **$0.10 per 1,000 emails** sent (outbound). Inbound also $0.10/1,000 if you
  ever receive.
- **Free tier** depends on account age:
  - Accounts created **before 2025-07-15**: up to **3,000 message charges/month
    free for the first 12 months**.
  - Accounts created **on/after 2025-07-15**: up to **$200 in AWS Free Tier
    credits** (the old "62,000 free when sending from EC2" tier is gone).
- **Dedicated IP**: $24.95/mo each (optional, usually unnecessary at small
  scale).
- **VDM**: doubles per-email charges when enabled.
- Data-transfer and attachment-size charges are negligible for typical
  transactional volume.

For a creative-writing site sending, say, 10,000 transactional emails/month:
**~$1/month.** SES is dramatically cheaper than SendGrid/Mailgun/Postmark at
volume — the trade-off is you own the setup and monitoring.

---

## SES vs. a managed provider — is this the right call?

| | Amazon SES | Postmark / SendGrid / Resend |
|---|---|---|
| Price at scale | Cheapest ($0.10/1k) | 3–10× more |
| Setup effort | Higher (this guide) | Lower (mostly done for you) |
| Bounce/complaint handling | **You build it** | Built-in dashboards |
| Deliverability tooling | VDM / dashboard | Polished out of the box |
| Vendor lock-in | Low (standard SMTP/API) | Medium |

If you value the lowest cost and don't mind ~half a day of infra setup, SES is
excellent. If you'd rather pay more to skip Steps 6–7, a managed provider like
**Resend** or **Postmark** is a reasonable alternative — several of them are
literally thin layers over SES.

---

## Setup checklist

- [ ] Region chosen and used consistently
- [ ] Domain identity created, **3 DKIM CNAMEs** added, verified
- [ ] Custom MAIL FROM subdomain (MX + SPF) configured
- [ ] DMARC record published (`p=none` → tighten later)
- [ ] Production access approved (Transactional)
- [ ] Least-privilege IAM user/role
- [ ] `transactional` configuration set created and used on every send
- [ ] Bounce/complaint events → SNS/EventBridge → handler
- [ ] Account-level suppression list enabled
- [ ] `text/plain` part included; `Reply-To` set
- [ ] Tested via mailbox simulator + real inbox (Gmail, Outlook, Apple)
- [ ] Reputation dashboard monitored

---

## Sources

- [Amazon SES pricing](https://aws.amazon.com/ses/pricing/)
- [Request production access (moving out of the sandbox)](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)
- [Managing your Amazon SES sending limits](https://docs.aws.amazon.com/ses/latest/dg/manage-sending-quotas.html)
- [Service quotas in Amazon SES](https://docs.aws.amazon.com/ses/latest/dg/quotas.html)
- [Amazon SES FAQ](https://aws.amazon.com/ses/faqs/)
