# Audience and growth: who we're for, what they want, how to reach them

Status: **proposal** (2026-12-08). Part of the [growth plan](README.md).

## Who WIOF is for

WIOF's promise, *Vasudhaiva Kutumbakam*, the world is one family, fits people who **care, but don't know what to do with that care**. From the product we have, and the people it already serves (ClimatEnlighten workshops, the newsletter, members earning Passport stamps), three groups stand out:

| Who | What they're looking for | What WIOF already has for them |
|---|---|---|
| **Concerned everyday people** in Indian cities, mostly on phones | "What's happening, and is there anything I can actually do?" | Breaking News, Take Action, impact totals, Planet Passport |
| **Students and young people** | Something to learn, belong to and show for it | Passport stamps, streaks, the EQ test, workshops, sharing badges |
| **Educators, NGOs and community groups** | Material to use with groups, a place to be seen | NGO in Focus, Course in Focus, the environment calendar, ClimatEnlighten |

These are working assumptions drawn from the product, not survey results. Measuring them is part of the plan (see [Measuring it](#measuring-it)).

## What the research says people want

**1. Many people avoid the news, and negativity is the main reason.**
- The Reuters Institute's *Digital News Report 2026* finds climate is one of the topics where audiences feel worst served by existing coverage.
- In its India sample, **52% say they sometimes avoid the news**, and trust in news is 39%.
- The Reuters Institute has found before that negativity is the top reason people avoid news. Among avoiders, **55% want more positive stories and 46% want more solutions stories**.

**2. Solutions stories help, if they're honest.**
- Studies of solutions journalism find that readers feel more positive and more able to act after a story that explains a response, not just a problem. The University of Oregon found it can spur action when the story makes people feel capable.
- Climate reporters warn that it isn't a cure-all, and that "solutions" mustn't become "only good news".
- **For WIOF this means:** every week, include at least one story about something that worked, and end stories with "what you can do", linked to Take Action. Don't hide bad news; pair it with a way in.

**3. In India, people get news on video and messaging apps.**
- The same report finds that many Indian respondents rely on **YouTube** for news (about 58% in one write-up of the India data). WhatsApp is the country's everyday channel: WhatsApp Channels reached 500 million monthly users worldwide by mid-2024.
- The India sample is online and English-leaning, so it under-counts TV and print. Still, it points the same way: **short, mobile, shareable**.

**4. Trust is earned by showing your sources.**
- With trust in news low, **visible checking is a feature**: "Also reported by: UN News, CNBC, CBS".
- Say plainly when AI helped. It's our recommendation, not a research finding: being open about it costs nothing, and being found out later would cost trust.

**What we take from this.** People will come back to WIOF for **a calm, trustworthy, practical weekly dose**: what happened, why it matters, what I can do, and a small sense of progress (stamps, streaks, community totals). That is exactly what the weekly content agent and the digest produce.

## Channels: how they'll hear about us

In order of effort against return, for our size:

| Channel | What we do | Effort | Why |
|---|---|---|---|
| **Weekly email digest** | See [EMAIL_PLAN.md](EMAIL_PLAN.md) | built once, then automatic | We own the list; no algorithm between us and readers |
| **WhatsApp Channel** "World Is One Family" | One post a week from the digest: the lead story, the poll link, one action | 10 min a week (the agent can draft it) | Where Indian audiences already are; a Channel is one-way, so followers get one calm post, not a busy group chat |
| **Instagram and LinkedIn** | Passport badge shares (already built), one carousel a week from the digest | 20–30 min a week | Badges are made to be shared; LinkedIn reaches educators and NGOs |
| **YouTube** | Hero videos and ClimatEnlighten clips are already there; add a weekly 60-second "This week on Earth" Short later | later | The biggest news platform in India, but video takes the most effort |
| **Partners** | Schools, colleges and NGOs featured in NGO / Course in Focus get a "you're featured" badge or link to share | per partner | People trust people they know more than they trust ads |
| **Search (SEO)** | Evergreen, practical blogs (below); each news story has its own clean link | ongoing | Slow to build, then lasting |

**Not now:** paid ads. Until the weekly rhythm and the email exist, paid visitors arrive at a site that doesn't yet give them a reason to return.

## Blogs written with AI help

Google's position, in its own Search guidance:
- Using AI is not against its rules.
- **Generating many pages without adding value for users** can violate its *scaled content abuse* spam policy.
- Its guidance stresses checking facts and reviewing AI-generated content before publishing.

Search engines and readers reward the same thing: **experience and usefulness**.

So, for WIOF blogs:
- **Two a month, not twenty.** Quality over quantity.
- **People first, practical, and from India:** "How Pune housing societies cut water bills with rainwater harvesting", not "10 facts about water".
- **Something only we can add:** a Take Action link with its impact recipe, a quote from a workshop or NGO partner, a local example, or what our members did (from community totals).
- **AI drafts; a named person edits, checks and signs.** The byline is the editor. A short line at the end says "Drafted with AI assistance; researched, edited and fact-checked by {name}."
- **The same fact rules as news:** sources linked, numbers traced to a source.

## Polls and posts

- **A weekly poll, tied to that week's news,** gives people a reason to come back and see results. Polls already count towards Passport stamps, and results are already public. The agent drafts; an admin approves.
- **Voice posts:** the agent drafts a weekly **prompt** ("What's one change your street made this year?"), never a fake member post. The best member replies can be featured in the digest.

## Measuring it

The tools exist: GA4 is connected, and Admin → Analytics has daily stats and a "Coming back" section. What to watch, weekly:

| Question | Measure | Where |
|---|---|---|
| Are people coming? | Weekly visitors; visits by source (`utm_source=weekly_email`, `whatsapp`, `instagram`) | GA4 |
| Are they coming **back**? | Members active again within 7 and 30 days | Admin → Analytics "Coming back" |
| Is the content working? | News clicks, poll answers, actions marked done that week | Admin → Analytics; poll_results |
| Is the email healthy? | Clicks, unsubscribes, spam complaints | Brevo dashboard |
| Who are our readers, really? | A one-question poll once a quarter ("What brings you to WIOF?") | Polls |

**A first 90-day target to aim for** (a guess to test, not a promise): a weekly rhythm with no missed weeks, the digest going to the confirmed list, and **more returning than new visitors each week by the end of the quarter**.

## Sources

**Audience research**
- [Reuters Institute Digital News Report 2026](https://reutersinstitute.politics.ox.ac.uk/digital-news-report/2026) and its [executive summary](https://reutersinstitute.politics.ox.ac.uk/digital-news-report/2026/dnr-executive-summary)
- India figures: [The Wire's write-up](https://m.thewire.in/article/media/digital-news-report-by-the-reuters-institute-avoid-news-digital-youtube-social-media-report/amp)

**Solutions journalism and news avoidance**
- [Press Gazette](https://pressgazette.co.uk/publishers/digital-journalism/solutions-journalism-news-avoidance/)
- [University of Oregon study](https://news.uoregon.edu/index%2ephp/solutions-journalism-can-spur-climate-action-uo-study-finds)
- [Journalism.co.uk on its risks](https://www.journalism.co.uk/the-role-and-the-risks-of-solutions-journalism-for-climate-reporting/)

**WhatsApp**
- [Infobip WhatsApp statistics](https://www.infobip.com/blog/whatsapp-statistics-2025-global-usage-market-overview)

**Google on AI content**
- [Google Search's guidance on generative AI content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content)
- [MediaPost on its fact-checking advice](https://www.mediapost.com/publications/article/418453/google-publishes-guidelines-for-using-generative-a.html)
