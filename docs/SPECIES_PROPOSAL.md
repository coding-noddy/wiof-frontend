# Your WIOF species: proposal

**Status:** proposal, awaiting approval. Nothing is built yet.
**Priority:** top priority feature (decided 2026-12-13).
**Name members see:** **"Your WIOF Buddy"**: the animal or bird a member is given to take care of (user, 2026-12-13). "Species" stays the word in code and in this document.

Following the Master Development Contract, this is the audit → proposal step. It needs approval before any code, data or prod change.

---

## 1. Objective

Every signed-in member is given one animal or bird of their own. No other member has it. The member gets to know it (and in V2 researches it) and shares it: "I'm the only one on WIOF with the Indian Pangolin." The shared link brings new people to the site, and they sign in to meet theirs.

It fits *Vasudhaiva Kutumbakam* (the world is one family): each member meets a family member from the wider living world.

**Framing: a buddy to take care of (user, 2026-12-13).** The species is not just a fun result; it is placed in the member's care. "Taking care" means learning about it, speaking up for it and doing things that help its kind: its threats, its habitat, Take Action steps in its element. The wording must not suggest a real-world adoption, a donation or a measurable effect on the animal (the roadmap's "no inflated impact claims"): "Your WIOF Buddy is in your care. Learn its story and help its kind", not "You are protecting this animal".

## 2. Decisions already made (user, 2026-12-13)

| Decision | Detail |
|---|---|
| One per member, unique | No two members ever hold the same species at the same time. |
| Signed-in members only | Guest visitors never get one. They can see the public species pages and are invited to sign in. |
| Freed on account deletion | When a member's account is deleted, their species goes back into the pool. |
| Animals **and** birds | Mammals, birds, reptiles and amphibians at least; fish and others possible later. |
| Random | The member doesn't choose. |

## 3. Audit: what exists today (read-only, 2026-12-13)

| Area | Finding | Effect on this feature |
|---|---|---|
| Member profiles | `users/{uid}` is created only by the `createUserProfile` function. Members can update only the whitelisted fields in `isValidOwnProfileUpdate` (`firestore.rules` line 38). | A new `species` field on the profile is server-only automatically, because it is not on the whitelist. No re-rolling from the browser. |
| Account deletion | **No delete-account flow exists** (no function, no app page; self-serve deletion is still an open Phase 2 item). | Freeing the species uses an Auth "user deleted" trigger, which fires however the account is deleted (Firebase console today, a self-serve button later). |
| Share images | `util/badge-share-image.ts` draws a 1080×1350 card on the member's device; nothing is uploaded. | The species card reuses this approach. |
| Storage CORS | No CORS config is in the repo. | Drawing a Storage photo onto a canvas needs CORS on the bucket for the site's origin. Otherwise the canvas is "tainted" and can't be saved. This is a one-time `gsutil cors set` per project. |
| Link previews | `socialMetaTags` (us-central1) serves previews through Hosting rewrites; Voice was added in 9.1.0 (`social-meta.js`). | Add `/species/:slug` the same way. |
| Passport | Stamps are server-authoritative and idempotent; definitions are in `passport_stamp_defs`, seeded from `passport-catalogue.js`. | A "met my species" stamp needs a new rule type in the award code. Keep the max-4-stamps-a-page rule. |
| Feature switch | `site_settings/voice.menuEnabled` turns Voice on/off. | Use a `site_settings/species.enabled` switch for launch and rollback. |
| Image resizing in scripts | `sharp` is not installed (root or functions). | Add it as a dev dependency for the catalogue script only. |
| Content scripts | `add-*.js` scripts are dry run by default, `--apply` to write, `--project staging|prod`. | The catalogue scripts follow the same pattern. |

### Can the pool be big enough?

A Wikidata count on 2026-12-13 of species that have a photo, an IUCN Red List status and an English Wikipedia article:

| Group | Species |
|---|---|
| Mammals | 3,274 |
| Amphibians | 3,247 |
| Birds | query timed out (too many to count in one query; expected to be the largest group) |
| Reptiles | query failed; retry with a narrower query |

Mammals and amphibians alone give over 6,500 candidates. The 1–2k launch target is comfortably reachable, with room to grow as members sign up.

## 4. How it works for a member

1. **Reveal (new and existing members alike).** Right after signing in, a pop-up says "Your WIOF Buddy is waiting", with the buddy hidden (a silhouette behind leaves). Tapping **Reveal** asks the server for one, and a reveal animation shows the photo, the name and "It's in your care, and no one else on WIOF has it." The buddy then **introduces the WIOF site** in a few short steps (§4a). A member who already has a buddy never sees the pop-up again. The pop-up takes the place of today's signed-in welcome (`journey-welcome`) so two welcomes never stack, and the 10-second newsletter pop-up waits until it is closed.
2. **Their species page** (`/species/:slug`):
   - photo with credit (author and licence);
   - common name (Hindi name where Wikidata has one) and scientific name;
   - group, and the WIOF element it belongs to (birds → Air; fish and amphibians → Water; land animals → Earth);
   - IUCN Red List status, with "as of" date and source;
   - a link to read more on Wikipedia.
3. **Share.** "Share my species" makes a 1080×1350 card on the device (photo, name, "Only I have this one on WIOF", photo credit, WIOF address). On phones the share sheet opens; on desktop it downloads. The link goes to the public species page.
4. **Visitors from a shared link** see the species page without the member's name, plus "Every WIOF member has a species of their own. Sign in to meet yours."
5. **Passport.** Revealing earns a stamp ("Family" or similar).
6. **Care.** The buddy page suggests ways to look after its kind: Take Action steps from its element (birds → Air actions), and later the research task. Possible later: a "care log" of what the member has done for it (V3 idea, not in V1).
7. **V2: research, published.** A short task on their buddy (where it lives, what it eats, its biggest threat, one thing people can do), with a source link for each answer. It is saved as a **draft and sent to WIOF**; an admin reviews it and publishes it (user, 2026-12-13). Published stories appear:
   - on the buddy's own page;
   - in a "Buddy stories" slider on the element page the buddy belongs to (a bird's story on the Air page, a frog's on the Water page; the Earth page gets land animals);
   - other ideas: a "Buddy of the week" on home or in the weekly email; a Passport stamp for a published story.

   Published stories show the member's first name only, never a photo or surname.

## 4a. The buddy as a companion (user idea, 2026-12-13)

The buddy doesn't disappear after the reveal. It stays on the home page as the member's guide, like the mascot of a language-learning app, but every member's guide is unique to them.

**The tour.** After the reveal the buddy walks the member through WIOF in 4–5 speech bubbles, each pointing at the real thing on the page: the five elements, Take Action, Planet Passport, Voice, ClimatEnlighten. It ends with "I'll be here on your home page."

**Always there on home.** A small round portrait of the buddy sits in a corner of the home page with a speech bubble that changes:
- a nudge to the next thing ("You haven't tried an Air action yet. Birds like me would love that.");
- news ("New today: a Voice petition about wetlands.");
- its own story (a Red List fact, with source);
- the member's streak or newest Passport stamp.

Tapping it opens the buddy page. It can be minimised, and it respects "reduce motion".

**Animation, with 2,000+ different buddies.** No one can draw 2,000 characters, so the buddy is the real photo in a round frame, animated by **its group**:

| Group | Motion |
|---|---|
| Birds | hops in, little flutter, head tilt |
| Mammals | peeks up from the bottom edge, bob |
| Reptiles | slow slide in from the side |
| Amphibians | a hop with a squash-and-stretch |
| Fish (later) | gentle sway, bubbles |

These are CSS animations, light enough for the home page's performance budget. A later option is an original illustrated character for each group (five pieces of art) wearing the member's real buddy photo as a badge.

**Other pages (later).** On Take Action and element pages the buddy could appear once, briefly, with one line relevant to that page. In V1 it lives on the home page only, because the home page performance items are still open.

## 5. How it would be built

### Data

- **`species/{slug}`** (public read, admin/script write):
  - `commonName`, `commonNameHi`, `scientificName`, `group`, `element`, `tier`;
  - `iucnStatus`, `iucnStatusAsOf`, `wikidataId`, `wikipediaUrl`;
  - `image`: `path`, `ogPath`, `author`, `licence`, `licenceUrl`, `sourceUrl`;
  - `isActive`, `claimed` (bool), `rand` (for random picking), `createdAt`.
  - Holds **no** member information. Only whether it is taken.
- **`species_claims/{slug}`** (admin read only, no client write): `uid`, `claimedAt`. The document ID is the species, so it can exist only once. This is what makes uniqueness certain.
- **`users/{uid}.species`**: `{ slug, assignedAt }`, written only by the server.
- **`site_settings/species`**: `{ enabled }`, plus a pool counter (`unclaimed`) for the admin dashboard.

### Functions

- **`assignSpecies`** (callable, sign-in and App Check like the others):
  1. If the member already has a species, return it.
  2. Pick a random candidate: active, unclaimed, from the lowest tier that still has unclaimed species (`rand >= r`, wrapping around).
  3. In one transaction: check the claim doesn't exist; create the claim; mark the species claimed; write it to the profile; lower the pool counter.
  4. If another member took it at the same instant, try the next candidate (a few attempts).
  5. If the pool is empty, return a friendly "new species are on their way" message and alert the admin.
- **`releaseSpeciesOnUserDelete`** (Auth user-deleted trigger): delete the claim, mark the species unclaimed, raise the counter. Idempotent.
- **`socialMetaTags`**: add `/species/:slug` (name, Red List status line, 1200×630 image).
- **Passport**: a new rule type for "has a species", awarded by the existing award path.

### App

- "Meet your species" card (home + My Journey; guests see a sign-in prompt instead).
- `/species/:slug` page (public; extra owner view for the member who holds it).
- `util/species-share-image.ts`, based on `badge-share-image.ts`.
- Admin → Species: pool counter, search, deactivate a species (wrong photo, bad data), view who holds a species (admins only), retry a failed import.

### Catalogue pipeline (scripts, same pattern as `add-*.js`)

1. **`scripts/build-species-catalogue.js`** queries Wikidata one group at a time and writes `scripts/data/species-candidates-<date>.json` for review. It never writes to the database.
   - Filters: species rank, photo, IUCN status, Wikipedia article.
   - Excludes: extinct species, parasites.
   - Marks: Indian species and Hindi names where known.
2. **Human review** of the candidates file (tier 1 by hand).
3. **`scripts/add-species.js --project staging|prod [--apply]`**:
   - fetches each photo's licence and author from the Commons API;
   - **accepts only** CC0, public domain, CC BY and CC BY-SA;
   - resizes to an 800px WebP card image and a 1200×630 preview with `sharp`;
   - uploads to Storage `species/`, then writes `species/{slug}`.

### Content tiers and the fact-check rule

The site's rule is 2+ independent sources per figure, or attribute it. For thousands of species that can't be done by hand, so:

- Every page shows only **structured facts that name their source**: "IUCN Red List status: Vulnerable (via Wikidata, as of 13 Dec 2026)". There is no AI-written or generated description.
- **Tier 1** (~300, India-first): the name, Red List status and photo are checked by hand (status against the IUCN site; photo looks right and shows a living animal).
- **Tiers 2–3:** automated checks plus "Report a problem" on the page and Deactivate in Admin.

Note: the IUCN Red List's own API has restrictive reuse terms, so we show the status as published on Wikidata, with its date, and link to the source.

## 6. Risks

| Risk | Mitigation |
|---|---|
| Two members get the same species | Create-only claim doc inside a transaction; tested with parallel calls on staging. |
| Pool runs out | Counter on the admin dashboard, alert below a threshold (e.g. 500), the top-up script, tiers. |
| Wrong or bad photo (dead specimen, wrong animal) | Tier-1 hand check; Report + Deactivate; deactivating someone's species gives them a new one. |
| Image licence mistakes | Licence allowlist read from Commons, not guessed; credit on page and on the share card; ShareAlike licence named on the card. |
| Privacy | Species pages never show who holds them; claims are admin-only; the share card shows no name. |
| Stale Red List status | Show "as of" date; yearly refresh with the same script. |
| Under-18 members | Low in V1 (no member writing). V2 publishes member writing, so it needs a DPDP review first (§9). |
| Scope | V1 adds no member-written content, so it stays out of the roadmap's Phase 4 "Contributions" territory. |

## 7. Releases

- **V0:** this proposal; the catalogue script and a **50-species dry run on staging** (photos, licences, data quality).
- **V1:** tier-1 catalogue (~300) on staging, then prod: reveal, species page, share card, link preview, stamp, admin page, release on delete. Launched with the switch off, turned on after checks.
- **V2:** research task + admin review + researcher stamp (after decision 3 and the DPDP check).
- **V3:** grow to 2k+, member facts on species pages, Hindi names more widely.

## 8. Done when (V1)

- A member taps Reveal and always gets a species nobody else holds (20 parallel reveals on a 10-species staging pool → exactly 10 distinct claims, 10 friendly "pool empty" answers).
- Reloading or calling again returns the same species; the browser cannot write `users.species` or any claim (rules tests).
- Deleting a test account frees its species within a minute.
- The share card shows the photo with credit and saves on desktop and phone.
- A shared link shows the species preview on WhatsApp/Facebook.
- Guests see the page and the sign-in prompt, never a species of their own.
- Unit, functions and rules tests pass; no console errors on staging.

## 9. Decisions

Made by the user on 2026-12-13:

1. **Name:** "Your WIOF Buddy", a species to take care of.
2. **Share line (for now):** "Meet my WIOF Buddy, the Indian Pangolin. It's in my care, and no one else on WIOF has it."
3. **Where:** a pop-up after sign-in, then the buddy stays on the home page as a companion and guide (§4a).
4. **Member research:** public, after WIOF reviews the draft; shown on element pages as a slider, or another idea (§4, step 7).
5. **Under-18 members:** yes, allowed. Before V2 publishes member writing, a short DPDP check of what consent we need for under-18s, plus first-name-only publishing.
6. **Existing members:** the same pop-up, shown on their **first visit after launch** while signed in (the site keeps people signed in, so it must not depend on the sign-in step itself). Tap to reveal; the buddy then introduces the site. If they close it, a "Your buddy is waiting" card stays on home. Admins get buddies too.

7. **First buddies:** the founder's "Team Animal / Team Bird 2027" list of 500 species, checked against Wikidata on 2026-12-13 (496 found; 4 names to fix; 12 subspecies kept; its ChatGPT "Why it matters" text is not published). Indian species come later as a top-up.
8. **Passport:** the identity page gets a "WIOF Buddy" line with a small photo, and members can choose their buddy as their Passport photo instead of their own (the photo credit stays reachable by tapping it).
9. **Pool size:** prod has 4–5 members (2026-12-13), so 500 species are plenty for launch: the 501st member to reveal is the first who would find it empty. An admin alert at 80% used, and the top-up script, keep the pool ahead of members.
10. **Launch target:** a slim V1 on 1 January 2027 (reveal pop-up, buddy on home, buddy page, share card, link preview, release on delete, admin pool count), with the switch off until then. The tour, speech bubbles, research, stamps and drawn characters follow in January.

## 10. Not in this proposal

The app-store app, collecting more than one species, trading or choosing species, leaderboards.

## 11. Review after the staging test (2026-12-13): keeping members connected

9.8.0 works end to end on staging (reveal, intro, home companion, buddy page, guest view, share card, link preview, admin pool count). What it does not yet do is **give a member a reason to come back**: the companion says the same 4–5 lines every visit, the buddy page's main link ("Learn its story") sends people off to Wikipedia, and the buddy is not connected to the Passport, element pages or the weekly email. Everything below reuses something WIOF already has.

### A. Small, worth doing before 1 January

| # | Idea | Why it pulls people in | Reuses |
|---|---|---|---|
| A1 | **Buddy stamp.** Revealing your buddy earns a Passport stamp (a milestone, like Earthrise). | Promised in §4 step 5 but not built. Links the two features: the buddy leads to the Passport. | `passport-catalogue.js`, `passport-awards.js` |
| A2 | **The companion knows what you have done.** Lines picked from the member's real progress: their next unfinished first step, an action in the buddy's element they haven't tried, their visit streak, their newest stamp, the newest Voice item. | This is what makes it a guide rather than a sticker: a different, true nudge each visit. | profile (streak), first-steps checklist, `user-action.service`, `passport.service`, `voice.service` |
| A3 | **Keep "its story" on WIOF.** Show the opening paragraph of the buddy's Wikipedia article on its page (CC BY-SA, credited, saved at import), with "Read more on Wikipedia" below. | Members and shared-link visitors stay on our site; the page has real content. | import script (one more field) |
| A4 | **"Still waiting" count for visitors.** On a shared buddy page: "482 buddies are still waiting for a member." | A true number that tells a visitor from WhatsApp there's one for them too, today. | pool count already in admin |
| A5 | **Calmer on phones.** The speech bubble tucks itself away after the first line on small screens; a small dot on the portrait shows when it has something new. | On a phone the bubble covers a quarter of the screen (seen in the staging test). | companion component |

**Status (2026-12-14):** the user approved A1, A2, A3 and A5, built as 9.9.0. **A4 is dropped** (user, 2026-12-14): no "still waiting" count.

**Status of B (2026-12-14):** the user asked for the next buddy and stamp items. B1, B3 and B5 are built as 9.10.0 (B5 as a lasting "Buddy Keeper" stamp, three days with an action in the buddy's element, rather than a monthly challenge). **B2 is not built:** on Wikidata only some species have a size, weight or life span, many without a source, and some are wrong for an adult (a jaguar at 800 g). B4 waits for the weekly email.

### B. January

| # | Idea | Why | Reuses |
|---|---|---|---|
| B1 | **Buddies on their element page.** "The Air family": a strip of every bird already given to a member (photos and species names only, never member names), yours marked "yours". | The element pages get living content, and members see their buddy as part of WIOF, not only on home. Early form of the V2 "Buddy stories" slider. | element pages, `buddy_species.claimed` |
| B2 | **"Did you know" facts.** One new, sourced fact on each visit (lifespan, size, countries it lives in) taken from Wikidata at import, with the source shown. | A small reason to come back daily, without unverified text. | build script |
| B3 | **Days together.** "We've been together 30 days" on the anniversaries of the reveal. | Warm and true; pairs with the existing streak stamps (Seven Sunrises, Thirty Dawns). | `buddy.assignedAt` |
| B4 | **Buddy in the weekly email.** "Buddy of the week" (a species, never a member), or "your buddy says" for members. | Brings people back from the inbox. | growth plan weekly email |
| B5 | **A buddy challenge.** A Passport challenge such as "Three actions for your buddy's element this month". | Turns "take care of it" into something done on WIOF, with a stamp. | `passport-challenges.js` |

### C. Later (already planned or needs a check first)

- V2 research stories (§4 step 7), after the DPDP check.
- "Brought a friend" stamp when someone reveals a buddy after opening your shared link: needs a privacy check before we track it.
- The five drawn group characters (§4a).

### Not recommended

- A buddy that gets sad, sick or "dies" when the member stays away: it guilt-trips, and it implies our app affects a real animal.
- Leaderboards or rare-species bragging: against §10, and members can't choose their species.

## 12. Buddy special days (2026-12-14)

The user's idea: a buddy whose kind has an official day of its own celebrates it. Agreed with the user on 2026-12-14; built as 9.11.0.

**Which days.**
- Only days that are in WIOF's Environment Calendar and were started by the UN, a treaty body or a named conservation group. Each day names its founder and links to their page.
- 25 days, linked by hand to 84 species: `scripts/data/buddy-days.json`, which also lists the sources checked.
- Left out:
  - pet days (International Cat Day, International Dog Day);
  - a protest day (Japan Dolphin Day);
  - days with no known founder (World Penguin Day, World Snake Day, World Hippo Day, Monkey Day, Zebra Day, the Wolf and Jellyfish days);
  - US national days (Save the Eagles Day, National Panda Day).
- No species gets a day by name alone. These are excluded: the Bee-eater, Tiger Salamander, Tiger Shark, Lion-tailed Macaque, Golden Lion Tamarin, Rhinoceros Hornbill, Sloth Bear, the sea dolphins and the Bonobo.

**Every buddy has a day.** Species without one celebrate World Wildlife Day (3 March, UN).

**Dates.** Days on a weekday rule are worked out each year: World Pangolin Day, World Otter Day, Manatee Appreciation Day, Vulture Awareness Day, Red Panda Day, World Lemur Day and World Numbat Day. The Environment Calendar keeps one fixed date for these and may need updating each year; for example, it has World Pangolin Day on 19 February, but in 2027 it is 20 February.

**What the member sees.**
- The buddy opens with "Today is … , my special day!", and says "My special day is in N days" in the week before.
- The buddy page shows its special day and who started it.
- **Buddy's Day stamp:** a normal travel stamp, as agreed with the user. Earned by visiting WIOF on the day. The server's `recordUserVisit` records the visit, using the member's own calendar day (`users.buddyDays`), so a visit can't be claimed from the browser. When it is earned, the pop-up says "You were here for your buddy's day."

## 13. Welcome back, stories and the calendar (9.12.0, 2026-12-14)

The user asked for three quick items before launch (2, 3 and 6 of the improvement list), and for the buddy to welcome members back each visit, like a language-app mascot.

- **Welcome back.** The buddy's first line on the first home visit of the day greets by name and time of day and says how long since it last saw the member (kept in localStorage per device, per member). It hops once (none with reduced motion). No extra pop-up: the site already has the subscribe panel, the reveal and the sign-in welcome.
- **Stories about its kind.** Matching is on the species' full common or scientific name as a whole word, plural allowed; a broader match ("tiger" for a Bengal Tiger) is left out so the buddy never claims a story is about its kind when it isn't. Blogs any age; news from the last 30 days. Opened stories are remembered per device.
- **Calendar.** The buddy's day is marked on the member's calendar. Envcal occasions can carry `moves: { weekday, nth }`; seven animal days get it from the checked rules in `scripts/data/buddy-days.json`.
- **Passport.** The identity page's "WIOF Buddy" line and "Use my buddy" photo were checked on staging.

## 14. Buddy stories (9.13.0, 2026-12-14)

The user asked to build the V2 research task now (§4 step 7, decision 4). Design:

- **Four questions**, each answered in the member's own words (30–600 characters) with a source link: where it lives, what it eats, its biggest threat, one thing people can do.
- **Private draft → WIOF review → public copy.** `buddy_stories/{uid}` is the member's own (read by them and admins). Publishing writes `buddy_story_public/{slug}` (no uid; a hash links it to its writer so deleting an account removes only their copy). Both are written only by Cloud Functions (`saveBuddyStory`, `reviewBuddyStory`), which check every field.
- **Under-18 members (decision 5).** The DPDP check: under India's DPDP Rules, 2025, a child is anyone under 18, and verifiable parental consent (Rule 10) is due to come into force around 13 May 2027. Until the site has a consent flow, a story is published as "a WIOF member" unless the member says they are 18 or older; then only their first name is shown. The form also asks them to leave out anything personal, and WIOF checks every story before publishing. Site-wide parental consent before May 2027 is a separate TODO item.
- **Stamp:** Buddy Story (catalogue 10), from `users.buddyStory.publishedAt`, written only by the server.
- **Where it shows:** the buddy's page; a "Story" mark and earlier place in the element family strip; companion nudges. A "Buddy of the week" on home or in the email is left for later.

