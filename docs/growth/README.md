# Growing WIOF's audience: the plan

Status: **proposal, awaiting decisions** (2026-12-08). Nothing in this folder is built yet. The exceptions are the Breaking News batch script (`scripts/add-news.js`, 9.3.4) and its first checked batch, which is live on staging.

## The problem

The site is in good shape: Planet Passport, Take Action, Voice, the calendar, polls and news. But people only come if something brings them, and today nothing does:

- **Breaking News was five months stale** until today. Its newest story was from 7 July 2026, and the home page leads with it.
- **The newsletter list has never been emailed.** `Subscriptions` stores names and emails, but no sender exists and there is no unsubscribe link (see [WEEKLY_EMAIL_PLAN.md](../WEEKLY_EMAIL_PLAN.md)).
- **Polls and posts change only when an admin has time.**
- **Nobody is told when something new appears.**

A site that looks the same every visit teaches people not to come back. So we need two things: **a steady rhythm of fresh, trustworthy content**, and **a channel that tells people about it**.

## The loop we're building

```
 fresh content every week ──► people are told (email, WhatsApp, social)
        ▲                                     │
        │                                     ▼
 what they read, answer, do ◄── they visit, earn stamps, come back
```

Each part already exists in the product except the two arrows at the top. Those two arrows are what this plan adds.

## The documents

| Document | What it covers |
|---|---|
| [CONTENT_AGENT_PLAN.md](CONTENT_AGENT_PLAN.md) | A weekly agent on this machine that finds environmental news, checks every story against several sources, writes it in our words, and puts it in front of an admin to approve. Later it does the same for polls, Voice posts and blog drafts. |
| [EMAIL_PLAN.md](EMAIL_PLAN.md) | Two emails: a one-time **"we've relaunched"** email to the existing list, and a **weekly digest**. Covers deliverability rules, Indian privacy law, and which service to use. Builds on the November plan. |
| [AUDIENCE_AND_GROWTH.md](AUDIENCE_AND_GROWTH.md) | Who we're for, what the research says they want from an environmental site, which channels reach them in India, and how we'll measure whether any of it works. |

## The order I recommend

The order matters more than the speed. Email without fresh content has nothing to say. Content that nobody hears about doesn't bring anyone.

| Step | What | Why this order | Size |
|---|---|---|---|
| 1 | **Weekly news agent (drafts only)** and an Admin "Review drafts" page | It fixes the stalest, most visible gap first. A human approves everything, so nothing goes live unchecked. | 1 session |
| 2 | **Email foundations**: sender domain (SPF/DKIM/DMARC), unsubscribe, privacy policy | Every later email depends on it, and you need 1–2 days for DNS. Your steps can run alongside step 1. | 1 session plus your setup |
| 3 | **"We've relaunched" email** to the existing list, as a re-permission send | The list is old. Asking "do you still want to hear from us?" protects the domain's reputation before any regular email. | small |
| 4 | **Weekly digest**: news, a poll, the calendar, the community total | Now there is something new every week to point to. | 1–2 sessions |
| 5 | **Weekly poll and Voice post drafts** from the same agent | The same pattern as news, reusing its review page. | 1 session |
| 6 | **Blog drafts**: AI-assisted, edited and signed by a person | Slowest to get right, with the most risk to trust and to search ranking. Comes last, and stays human-led. | ongoing |
| 7 | **WhatsApp Channel and social**: one post a week from the digest | It reuses the digest, so it costs no extra writing. | small |

## Decisions I need from you

1. **Who approves content?** One named admin, each week, within a day or two of the run. My suggestion: the agent runs Sunday night, the admin approves Monday, and the digest goes out Tuesday morning IST.
2. **The email service:** Brevo (free for 300 a day) or Resend (free for 100 a day, 3,000 a month). How many subscribers prod has decides this, because Resend's free daily cap is below a weekly send to a list of a few hundred. See [EMAIL_PLAN.md](EMAIL_PLAN.md).
3. **The sender address**, e.g. `hello@worldisonefamily.com`, and who reads its replies.
4. **May an approved story publish straight to production**, or should staging always be checked first? I recommend straight to prod after approval. Staging is for code, not for weekly content.
5. **Blogs:** whose name goes on them, and are you comfortable with a line saying "drafted with AI assistance, edited by …"? I recommend yes (see [AUDIENCE_AND_GROWTH.md](AUDIENCE_AND_GROWTH.md)).

## What I won't do without you

- Publish anything to production that a person hasn't approved.
- Email anyone from a list before the unsubscribe link and the privacy policy are live.
- Write to production data myself. The scripts run with the production key; I prepare the batches, and you or an admin approve them.
