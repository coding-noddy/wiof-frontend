# WIOF Voice: proposal

**Status:** approved 2026-12-07 and built in 9.1.0 (branch `feat/voice`). Not yet on staging or production.

**Decided by the user:** Voice spreads environmental information other than breaking news. Petitions only link out, to an email or a third-party site. On 2026-12-07: the WIOF team posts only (suggestions through feedback), no comments or likes, **no "Have your say" consultations** in the first release, and the name is **Voice**. Who writes items, and how often, is still open.

**Added on 2026-12-07 at the user's request:** save to My Library, "Picked for your elements", a redesigned page (Teal hero, open petitions with their own buttons and days left, element patterns as card art), "More from Voice" on item pages, likes on posts (signed-in members, thumbs-up; none on petitions), "Fill from link" in Admin → Voice (ordinary web pages; Instagram and Facebook are named but not read, and images are never copied), and "From Voice" on the home page under Breaking News.

**Built differently from this proposal:** "Have your say" is left out (see §2). The menu link is behind a switch in Admin → Site Settings, so production can ship with Voice hidden while the first items are written, and hiding it again needs no redeploy (§10). Publishing a petition needs the §6 checklist ticked in the admin form.

## 1. Objective

Voice is where people find environmental issues that need attention, and a way to speak up about them. Each item answers two questions: **what is happening**, and **what can I do about it?**

It fills a gap between what WIOF has today:

| Today | What it is for |
|---|---|
| Breaking News | what just happened |
| Stories (blogs) | long reads that explain a subject |
| Take Action | things to do in your own life |
| **Voice** | **issues to know about, pass on and speak up for** |

## 2. What goes in Voice

| Type | What it is | Its button |
|---|---|---|
| **Post** | a short piece of information: an issue, a local effort, good news, a myth corrected | Read the source (optional) |
| **Petition** | a cause to support on another site, or by email | Sign on {site} / Write the email |
| **Have your say** | an official consultation open for public comments, such as a draft environmental rule | Send your comments, with the closing date |

"Have your say" works exactly like a petition plus a closing date, so it costs almost nothing extra. Few people hear about these consultations in time.

**Events** (clean-ups, tree planting) are left for later. They need venues, safety and organiser checks.

## 3. First release

**Members and visitors**
- A `/voice` page with cards, newest first, and filters for type and element. No sign-in needed.
- A page for each item (`/voice/{id}`), so it can be shared. WhatsApp and social previews show its own title and image.
- Every outside link names where it goes before the tap ("Opens change.org").
- For an email petition, the button opens the visitor's own email app with the address, subject and text filled in. They can edit it, and they send it themselves. A "Copy the text" button covers people without an email app.
- Items past their closing date move to "Closed" by themselves.
- "Know something we should share?" opens the existing Share feedback form.

**Admins**
- Admin → Voice: create, preview, publish and unpublish. It follows the Workshops admin page.

**Not in this release**
- Posts by members, comments, likes and follower counts.
- Signature counts. Signing happens elsewhere, so WIOF can't know who signed.
- Passport stamps for petitions, for the same reason: the server can't check it, and Passport stamps use only trusted counts.
- Notifications and emails.

## 4. Why only the team posts at first

Member posts need moderation, reporting, blocking, rules for takedowns, and someone checking every day. The backlog says the same: "No generic social network without purpose and safety plan" (WIOF-603). Suggestions through the feedback form show whether members want to contribute before that is built.

## 5. How it would be built

| Part | Plan |
|---|---|
| Data | New collection `voice_items`: type, title (120 characters), summary (280), body (up to 2,000, plain text), element, image, source name and link, action link **or** email (to, subject, text), closing date, published, dates |
| Rules | The public reads published items only. Admins write. Every field is checked, as for `workshops`: web links must be http(s), and email addresses are checked |
| Page and admin | New `pages/voice` and `pages/admin-dashboard/voice`, plus a model and a service |
| Share previews | `socialMetaTags` learns `/voice/{id}`, as it did for conversations |
| Images | Storage `voice-images/`, under the existing storage rules |
| Menu | "Voice" in the header and mobile menu. The desktop header already has five links, so its fit on small laptops must be checked |
| Measurement | Google Analytics events for opens, shares and outgoing taps. Reported as "taps", never as "signatures" |

There is no data to migrate.

## 6. Risks

| Risk | Answer |
|---|---|
| A linked petition is misleading or a scam | A short checklist before publishing: who runs it, who it is addressed to, whether it asks for money, and a source for each claim |
| Voice looks like WIOF's official or political position | A line on every petition: "Run by {organiser}, not by WIOF". No party or candidate campaigns |
| The other site collects personal data | The link says it leaves WIOF. The privacy policy gets a sentence about it |
| The page goes stale | Closing dates, and an agreed pace of new items |

**Please check with whoever advises WIOF legally** whether its registration limits promoting petitions. I can't answer that from the code.

## 7. Done when

- An admin can publish each type without a developer.
- A signed-out visitor can read, share and act on an item on a phone.
- A shared link shows the item's own title and image.
- Drafts can't be read by the public, and unsafe links are rejected by the rules.
- The page works with a keyboard and screen reader.

**Tests:** rules tests (drafts, links, non-admin writes), unit tests (email links, closing dates), and an end-to-end test on staging.

**Rollout:** staging, then 4–6 real items written by the team, then production with your approval. **Rollback:** remove the menu link and redeploy the previous site version. The data can stay.

**Size:** medium, with no new kind of infrastructure. The ongoing work is writing the items, not running the code.

## 8. Decisions needed

| # | Question | Recommendation |
|---|---|---|
| 1 | Who can post? | The WIOF team only, with suggestions through feedback |
| 2 | Comments and likes? | None in the first release |
| 3 | Include "Have your say" consultations? | Yes |
| 4 | Name? | **Voice**. The Passport already has a "Your Voice" stamp for polls; renaming that stamp later is display-only |
| 5 | Who writes items, and how often? | One named person, one or two a week |

## 9. Later, if people use it

0. Embedded Instagram and Facebook posts (Meta's embed code), behind the cookie-consent choice, if authors mostly share from there.
0. "Have your say": official consultations open for public comments, with a closing date (left out of 9.1.0; the closing-date logic is already built for petitions).

1. Members submit posts, and an admin approves each one before it appears.
2. Events and local drives.
3. Links between Voice items and related stories and actions (Explore next).
4. A Voice section in the weekly email, once that exists.

## 10. Release steps (9.1.0)

1. Staging: `npm run deploy:staging -- -Backend` (functions, rules, then hosting; the tests run first). The functions deploy needs `YOUTUBE_API_KEY` in `functions/.env.wiof-staging`, as today.
2. Samples are on staging (`node scripts/seed-voice-samples.js`; `--delete` removes them). Admin → Voice on staging: write 4–6 real items as drafts, open each with the eye button, publish. Check a shared link's preview (WhatsApp) and the email button on a phone.
3. Admin → Site Settings → Voice in the menu → Turn on (staging), and check the header on a small laptop.
4. Production: `npm run deploy:prod -- -Backend`, with your approval. Voice stays out of the menu until an admin turns it on there.

**Rollback:** turn the menu switch off, or unpublish items. No redeploy needed; the data can stay.
