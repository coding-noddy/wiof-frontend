# The weekly content agent

Status: **proposal** (2026-12-08). Part of the [growth plan](README.md).

The goal: every week, without anyone having to remember, WIOF gets a fresh set of environmental news that is **true, checked and written in our own words**, ready for one admin to approve. Polls, Voice posts and blog drafts follow the same pattern later.

## What we learned from doing it by hand today

On 2026-12-08 I built the first batch by hand ([news-2026-12-08.json](../../scripts/data/news-2026-12-08.json)), as a dry run of what the agent will do:

- **Searching gives plenty of candidates, but they need checking.** Search summaries mixed up dates, and one event calendar listed events I couldn't find anywhere else.
- **One story failed the check.** Coverage said a University of Reading study predicted that humid heatwaves in India would *triple* by 2100. The university's own press release says nothing of the kind. Its study is about what causes these heatwaves today, and the "five-fold" projection comes from a different, unreviewed paper. Without the check, we would have published a made-up number.
- **Delhi's air quality this week had only one solid source**, so it was left out. "We couldn't confirm it twice" is a fine reason to skip a story.
- **Images are the awkward part.** Photos in news articles belong to the publishers. We used WIOF's own element illustrations instead, and that's the rule going forward.

So the agent's real job is **not finding news; it's throwing out what can't be confirmed.**

## How it works

```
Sunday 22:00 IST, Windows Task Scheduler on this machine
  └─ run-weekly-news.ps1
       1. claude -p  (research + writing; web access only, no Firebase, no keys)
            └─ writes scripts/data/news-<date>.json  (+ a short report)
       2. node scripts/check-news.js   (a plain script, no AI: structure, links, dates)
       3. node scripts/add-news.js --project staging --apply      (live on staging)
          node scripts/add-news.js --project prod --as-draft --apply  (drafts on prod)
       4. tells the admin: "4 stories are waiting for review"
Monday: an admin opens Admin → News → Review drafts, reads, edits if needed, approves
         → the story is published on worldisonefamily.com
```

### Why it's split this way

- **The AI never holds a key.** Step 1 only reads the web and writes a JSON file. Writing to Firebase is done by plain scripts (steps 2 and 3), which do the same thing every time and can be read and tested. If the AI makes a mistake, the worst it can do is write a bad file, which the check script and the admin then catch.
- **Production gets drafts, never published stories.** Nothing reaches the live site without a person. This matches how the Associated Press runs AI in its newsroom: every AI output is reviewed and edited by a journalist before it's published, and AI is not a replacement for checking sources.
- **Staging gets the batch live**, so the admin can see exactly how it will look on the home page before approving.

## Step 1: the research prompt (the rules the agent follows)

The prompt lives in the repo (`scripts/agents/weekly-news.md`), so changes to it are reviewed like code. Its rules:

**What to look for**
- Environmental news from the **last 7 days**, plus anything bigger from the last 14 days that we missed.
- A mix across the five elements (Air, Water, Earth, Energy, Spirit), with **at least one story about India** each week where there is a confirmed one.
- **At least one solutions story** if there's a confirmed one: something that worked, a policy that passed, a community that acted. (Why: see [AUDIENCE_AND_GROWTH.md](AUDIENCE_AND_GROWTH.md#what-the-research-says-people-want).)
- 3 to 6 stories. Fewer, well-checked stories beat more, half-checked ones.

**Where to look first** (primary and reputable sources; the agent may find others but must confirm against these)
- **International bodies:** UN News, UNEP, UNFCCC, WMO, IPCC.
- **India:** Down To Earth (CSE), Mongabay India, The Hindu (Environment), PIB press releases, IMD, CPCB, National Green Tribunal orders.
- **Global newsrooms:** Reuters, AP, BBC, The Guardian (Environment), Carbon Brief, Climate Home News.
- **Science:** the journal or university press release behind any study.

**The checking rules**
1. **Two independent sources for every story.** "Independent" means separate newsrooms, not two sites copying the same wire story. For an event or a study, **one of them should be the primary source** (the UN body, the agency, the journal or the court order) wherever one exists.
2. **Every number must appear in a source.** If a figure can't be traced to a source the agent opened, it is removed from the summary.
3. **Dates are checked against the article itself**, not against the search snippet, which may be wrong.
4. **If the sources disagree**, the summary says less (e.g. "around", "at least") or the story is dropped.
5. **Anything that can't be confirmed goes into the report as "skipped"**, with the reason. The admin sees what was left out, and why.

**How to write**
- **In our own words**, never copied: about 80–150 words, in plain English, readable on a phone.
- What happened, why it matters, and, where it's honest to say so, **what a person can do**. Link to a matching Take Action item when there is one.
- A neutral headline: no clickbait, no exclamation marks, at most 90 characters.
- The category is the element it most belongs to.
- The image is one of WIOF's own element illustrations, **never a publisher's photo**.
- End with an "Also reported by: …" line naming the other sources. Readers can see we checked.

**Allowed tools:** web search and web fetch, and writing files only inside `scripts/data/`. No shell, no Firebase, no git.

## Step 2: `check-news.js`, the plain-script check (to build)

It runs after the AI and before anything is written. It refuses the whole batch if any story fails:

- **Shape:** every field is present, the category is valid, the headline is 90 characters or fewer, and the content has no scripts or inline event handlers (the same rules `add-news.js` already enforces).
- **Links work:** the source link and every `verifiedBy` link return HTTP 200 and are on an https domain. A short allow-list of known-good domains raises a flag, not a failure, when a source is outside it.
- **Two different domains:** the main source and at least one `verifiedBy` link are on different sites.
- **Fresh:** the story's date is within 14 days of the run.
- **No duplicates:** the id and the headline don't match a story already in Firestore.

## Step 3: drafts on production (to build)

- **A new collection, `news_drafts`**, that only admins can read or write, so drafts can never appear on the public site, whatever the query.
- **`add-news.js --as-draft`** writes to `news_drafts` instead of `News`. That's a small change to the script we already have.
- **Admin → News → "Review drafts"**: each draft shows how it will look, with its sources as links, the agent's notes, an editor for the text, and **Approve** (moves it to `News`, uploads the image, records who approved it and when) or **Reject** (keeps it, marked rejected, so the agent learns not to try it again).
- **An audit field on each approved story:** `approvedBy`, `approvedAt`, `verifiedBy[]`. It's a record if anyone ever asks "where did this come from?".

## Step 4: telling the admin

The simplest version that works: the script prints a summary, and Windows shows a notification. Better, once email exists: a short email to the admins, "4 news drafts are ready — review them". It comes free with the [email plan](EMAIL_PLAN.md).

## Running it on this machine

- **Windows Task Scheduler**, weekly, Sunday 22:00 IST, set to "Run whether the user is logged on or not" and "Start in" the repo folder.
- **Claude Code headless mode:** `claude -p` with `--allowedTools` set to web search, web fetch and file writes. Claude Code's documentation describes `-p` for non-interactive runs, `--allowedTools` for pre-approving named tools, and a `--bare` mode that needs `ANTHROPIC_API_KEY` set. That matters for a job that runs without your interactive login.
  - **Which login to use is your decision.** Your Claude subscription works when you're signed in on this machine; an API key with a small monthly spending limit is more dependable for a job that runs at night. My estimate is a few dollars a month for one weekly run; we'll see the real figure after the first runs.
- **Logs:** each run writes `scripts/backups/agent-news-<date>.log` and keeps the AI's report. If a run fails, nothing is written, and next week's run simply tries again.
- **If this machine is off on Sunday night,** Task Scheduler's "run as soon as possible after a missed start" catches up the next time it starts.
- **An alternative for later:** a cloud scheduled task, so the machine can stay off. Not now: it would need the Firebase keys stored in the cloud, and keeping keys on one machine you control is simpler and safer to start with.

## Later: polls, Voice posts and blogs, on the same pattern

| What | How often | What the agent drafts | What stays human |
|---|---|---|---|
| **Poll** | weekly | One question tied to that week's top story, with 3–4 balanced options. No leading wording, and one option such as "Not sure yet". | Approving the question; anything political or about a person. |
| **Voice post** | weekly | A short prompt that invites members to share ("What's one thing your area does about water?"). | Approval. The agent never posts **as** a member or invents member voices. |
| **Blog draft** | 2 a month | An outline and a first draft on an evergreen, practical topic (e.g. "Composting in a flat in Bengaluru"), with sources and links to Take Action items. | Editing, the angle, the byline and publishing. See [AUDIENCE_AND_GROWTH.md](AUDIENCE_AND_GROWTH.md#blogs-written-with-ai-help). |

Each gets its own drafts collection and tab on the same Review drafts page, and the same rules: two sources for facts, our own words, our own images, and a person approves.

## Risks, and how this design handles them

| Risk | What protects us |
|---|---|
| The AI makes up a fact or a number | Two sources, numbers traced to a source, the link check, and a human approves |
| A story is true but out of date | The date is checked against the article; there's a 14-day freshness check |
| Copyright | We write our own summary and link to the original. No copied text, no publisher photos. (Some outlets, such as Mongabay and Dialogue Earth, allow republishing under Creative Commons with conditions. We don't need it: summarise and link.) |
| A prompt-injection page tells the AI to do something | The AI has no keys, no shell and no Firebase access; it can only write a JSON file that a plain script checks |
| A weekly job quietly stops | The admin notice is missing on Monday; the log shows why |
| Too much negative news | The prompt asks for at least one solutions story and a "what you can do" line |
| Prod writes by mistake | Prod only ever receives drafts; publishing is an admin click |

## What I'll build, in order (step 1 of the growth plan)

1. The `news_drafts` collection and its rules (admin only), with rules tests.
2. `add-news.js --as-draft`, and `check-news.js`.
3. Admin → News → Review drafts (approve, edit, reject).
4. `scripts/agents/weekly-news.md` (the prompt) and `scripts/agents/run-weekly-news.ps1`, plus the Task Scheduler setup steps for you.
5. A first supervised run: I run it with you watching, we review the drafts together, and then it runs on its own.

## Sources

- AP's AI rules, with human review before publication, reported by [Digital Watch](https://dig.watch/?p=263880).
- The two-source verification baseline: [NC State, *Consider the Source*](https://ncstate.pressbooks.pub/considerthesource/?p=190).
- [Writing guidelines for AI in the newsroom (Nieman Lab)](https://www.niemanlab.org/2023/07/writing-guidelines-for-the-role-of-ai-in-your-newsroom-here-are-some-er-guidelines-for-that/).
- [Poynter: public AI ethics guidelines](https://www.poynter.org/wp-content/uploads/2025/06/public_ai_ethics_guidelines.pdf).
- [Mongabay Creative Commons terms](https://news.mongabay.com/copyright/creative-commons/) and [Dialogue Earth republishing terms](https://dialogue.earth/en/republishing/).
- [Claude Code headless mode](https://code.claude.com/docs/en/headless).
- The Reading study's own description: [University of Reading press release](https://www.reading.ac.uk/news/2026/Research-News/Weather-patterns-behind-Indias-moist-heatwaves-uncovered).
