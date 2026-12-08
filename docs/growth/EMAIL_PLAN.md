# Email: the relaunch email and the weekly digest

Status: **proposal** (2026-12-08). Part of the [growth plan](README.md). This updates [WEEKLY_EMAIL_PLAN.md](../WEEKLY_EMAIL_PLAN.md) from November 2026. Everything in that plan still holds: consent first, one-click unsubscribe, a scheduled Cloud Function, an Admin preview, and a pause switch. This document adds the relaunch email, the newer rules, and the order to do things in.

## Two emails

| | **"We've relaunched"** | **Weekly digest** |
|---|---|---|
| Sent | once | every week, Tuesday 8:00 IST (after Monday's news approval) |
| To | everyone already in `Subscriptions` | people who confirmed (subscribers) or turned it on (members) |
| Job | Tell people the site is new, and **ask if they still want to hear from us** | Bring people back for what's new that week |
| Length | short: 3 things to try, one button | short: 5 sections, each a line or two |

### Why the relaunch email asks permission again

The list has never been emailed, and some sign-ups may be years old. People forget they signed up, and an email they don't recognise is the one they mark as spam. Spam reports are what gets a domain's mail sent to junk for everyone. So the first email is also a **re-permission** email:

- It says plainly who we are, when and where they signed up ("You joined the WIOF newsletter at worldisonefamily.com"), and what's new.
- It has one clear button: **"Yes, keep me posted"**. Clicking it records fresh consent (`confirmedAt`).
- Anyone who doesn't click after the email and **one reminder a week later** is not emailed again. They stay in the database, marked `lapsed`, never deleted without reason, and they can re-subscribe any time.
- The unsubscribe link and the one-click unsubscribe header are there as well.

This makes the list smaller and much healthier. The weekly digest then goes only to people who said yes.

**What the relaunch email says** (draft; final copy after your review):
> **Subject:** WIOF has a new home, and a Planet Passport for you
>
> Hi {first name},
> You joined the World Is One Family newsletter a while ago. We've rebuilt the site, and you're among the first to hear:
> - **Planet Passport:** earn stamps for the stories you read, the polls you answer and the actions you take.
> - **Take Action:** small, real things to do this week, and what they add up to.
> - **This week's environmental news**, checked against several sources and written in plain words.
>
> [ Yes, keep me posted ] — one email a week, nothing else. Not for you? [Unsubscribe] and we won't write again.

### What the weekly digest says

A refresh of the November plan's sections, in this order:

1. **This week's news:** the lead story, plus 2 headlines (from the approved news).
2. **This week's poll:** the question, with one-tap answer buttons that open the poll.
3. **Coming up:** 2–3 environment calendar days, each with its "Did you know?".
4. **Together:** the community impact total (only when there are 20 members or more, as on the site).
5. **For members:** your streak, the next stamp you're close to, and "Did you try …?" for an action you started.

Plus a single footer line: why you're getting this, unsubscribe, and the postal/contact line.

**If nothing new was approved that week, the digest isn't sent** (as in the November plan).

## The rules we must meet

### Getting into the inbox: Gmail, Yahoo, Microsoft

- **Who enforces what:** Gmail and Yahoo have enforced sender requirements since 2024, and Microsoft (Outlook, Hotmail) since **5 May 2025**. Non-compliant mail is now often rejected outright, not just filtered to spam.
- **The basics that apply to us even at small volume:**
  - **SPF and DKIM** on `worldisonefamily.com` (the email service gives you the DNS records).
  - **DMARC**, starting with `p=none` so we can watch reports, then tightening once the reports are clean.
  - The **"From" address on our own domain**, aligned with SPF/DKIM. Not a gmail.com address.
  - **One-click unsubscribe**: the `List-Unsubscribe` and `List-Unsubscribe-Post` headers (RFC 8058), and a visible link. It must work without signing in.
  - **A low spam-complaint rate.** Google asks senders to stay below 0.1% and never reach 0.3%. Re-permissioning the old list is our main protection here.
- **The "bulk sender" line** (about 5,000 a day to Gmail) is far above our size, but the services and mailbox providers judge everyone by these basics now. It's cheaper to start right.

### Indian privacy law: the DPDP Act 2023 and the DPDP Rules 2025

- The Rules were notified in **November 2025** and are phased in over 18 months. The consent and notice duties apply from **13 May 2027**.
- We're designing for them now, because it costs little and the list is being rebuilt anyway:
  - **A clear notice at sign-up:** what we send, how often, and how to stop. "Weekly email about WIOF news, polls and events. Unsubscribe any time."
  - **Consent that is specific and recorded:** each subscription stores when, where (which form or page) and what was agreed (`consentText` version), plus `confirmedAt` from the relaunch button.
  - **Withdrawing is as easy as giving:** one click, no sign-in.
  - **Only the data we need:** name and email.
  - **The privacy policy names the contact email.** That's still pending from before; the sender address can be it.
- *This is a practical reading, not legal advice.* Before the May 2027 date it's worth one review by someone who knows DPDP.

## Which service

| | Brevo | Resend |
|---|---|---|
| Free tier | 300 emails/day (about 9,000 a month) | 3,000/month, **capped at 100 a day** |
| Fits | Marketing and newsletters, plus a dashboard for one-off campaigns | Transactional email from code; very clean API |
| Weekly digest to 300+ people | fits in a day on free | needs a paid plan or spreading over days |

**My recommendation is now Brevo**, because Resend's 100-a-day free cap is below one weekly send to even a modest list. The November plan offered both; Resend's daily cap tips it.

**A data point from staging (2026-12-08):**
- **The size:** 415 subscription rows with **377 distinct email addresses**, so duplicates exist and the send must de-duplicate.
- **The ages:** by sign-up year: 2020: 3, 2021: 102, 2023: 1, 2024: 30, 2025: 13, 2026: 12, and 254 whose date can't be read. Most of the list is old, which is the reason for the re-permission email.
- **What it means for sending:** if prod is similar, the relaunch send is above Brevo's 300 a day too. Either split it over two days, which works on the free tier and also eases the domain in gently, or use a paid month. After re-permission, the confirmed list will very likely fit the free tier.

Before we choose, **you run this to count prod subscribers** (read-only):

```
node scripts/count-subscribers.js --project prod
```

It prints totals only, never names or emails.

## What I'll build (steps 2–4 of the growth plan)

**Foundations (step 2)**
- Subscription fields: `status` (`pending` / `confirmed` / `lapsed` / `unsubscribed`), `consentAt`, `consentSource`, `consentText`, `confirmedAt`, `unsubscribedAt`. Existing rows are marked `legacy`. Rules allow the sign-up form to create a row, and only the server can change it.
- A signed unsubscribe link (a Cloud Function), which also handles the one-click POST.
- The sign-up form shows the notice, and the privacy policy is updated.
- Admin → Email: preview, "send a test to me", a pause switch, and recent sends.

**Relaunch (step 3)**
- `sendRelaunch`: an admin-triggered function. It sends to `legacy` rows in small batches, logs each send, and never sends twice. The reminder a week later goes only to people who haven't clicked.
- "Yes, keep me posted" sets `confirmed`.

**Weekly digest (step 4)**
- `buildWeeklyDigest`: scheduled for Tuesday 8:00 IST, content as above, sent only to `confirmed` subscribers and opted-in members. It skips the week if nothing is new.
- Links carry `utm_source=weekly_email`, so GA and Admin → Analytics show the visits.

## How we'll know it's working

Typical figures for nonprofit newsletters (vendor benchmarks vary, so these are only a guide):

- **Opens about 25–30%.** Higher numbers are often inflated by Apple Mail's privacy feature, so trust clicks more than opens.
- **Clicks about 3%.**
- **Unsubscribes under 0.5% per send.** Higher than that, sustained, means we're sending too often or the content isn't landing.

What matters most for WIOF: **visits from the email** (in GA) and **people who come back within 7 days** (Admin → Analytics, "Coming back").

## Your steps (they can run in parallel with step 1)

1. Choose **Brevo** (or tell me otherwise) and create the account with a WIOF team email, with two-factor sign-in on.
2. Choose the **sender address** and who reads its replies.
3. Add the **DNS records** Brevo shows (SPF, DKIM, DMARC). I'll walk you through them; allow a day for them to take effect.
4. Create an **API key** and keep it for the Firebase secret step. Don't paste it in chat or git.
5. Run the **subscriber count** on prod: `node scripts/count-subscribers.js --project prod`.
6. Approve the **relaunch email copy**.

## Sources

**Sender requirements**
- [MarTech: Google, Yahoo and Microsoft bulk-sender rules](https://martech.org/new-rules-for-bulk-email-senders-from-google-yahoo-what-you-need-to-know/)
- [Red Sift: bulk sender requirements](https://redsift.com/guides/bulk-email-sender-requirements)
- [EasyDMARC: Google, Yahoo, Microsoft, iCloud](https://easydmarc.com/blog/google-yahoo-microsoft-icloud/)
- [Google's email sender guidelines](https://support.google.com/a/answer/81126)

**DPDP Rules 2025**
- [PIB notification](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)
- [Taxmann: timeline and obligations](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/)
- [YourStory: 18-month rollout](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months)

**Email service free tiers**
- [Resend pricing](https://resend.com/pricing.md)
- [Brevo email API](https://www.brevo.com/features/email-api/)

**Benchmarks**
- [Bloomerang](https://bloomerang.com/blog/email-marketing-for-nonprofits)
- [Neon One](https://neonone.com/resources/blog/nonprofit-email-benchmarks/)
- [Brevo 2026 benchmarks](https://www.brevo.com/blog/email-marketing-benchmarks/)
