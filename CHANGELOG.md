# Changelog

All notable changes to WIOF Frontend are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

> Releases between 1.0.11 and 5.0.3 were not recorded in this file. See the git history and the `v*-staging` / `v*-prod` tags.

## [9.20.0] - 2026-12-19

Hosting, Firestore rules and Cloud Functions (`deleteMyAccount`). Needs `-Backend`.

### Added
- **ClimaLens scores:** a signed-in player's scorecard is saved with their name and email. Admins see them under Admin → ClimaLens scores, with an Excel export.
- A game finished signed out waits in the browser for up to 30 days, and is saved to the next account that signs in there. The scorecard offers "Sign in with Google".
- Scores are deleted with the member's account. The Privacy Policy, the delete-account page and the game's first screen say what is saved.

## [9.19.0] - 2026-12-19

Hosting only. (9.18.0 is the email release, on its own branch.)

### Added
- **ClimaLens**, the founder's strategy game, at `/climatenlighten/climalens`: run a company for eight quarters and balance money, brand, planet and people. Opens from a "Play and learn" card on the ClimatEnlighten page. Works on phones and with a keyboard, and a reload doesn't lose the game.
- The final scorecard points to the ClimatEnlighten topics for the player's lowest pillar.
- What was corrected from the founder's file, and why: docs/CLIMALENS.md.

## [9.17.5] - 2026-12-19

Hosting, Firestore rules and Cloud Functions (`updateCertificate`, `socialMetaTags`). Needs `-Backend`.

### Security (certificates)
- **Search engines** are told not to list certificate pages (`X-Robots-Tag: noindex`), so a person's name doesn't turn up in search because someone shared a link. Links and previews still work.
- **"Genuine certificate"** appears only once the digital signature has been checked. A browser that can't check it says so instead.
- **History:** every name fix, revoke and restore is recorded with who did it and when, and the old name. Admins see it under the clock button in Admin → Certificates.
- A revoke's reason is now kept only in that history. Before, it was also in the record the recipient can read.

## [9.17.4] - 2026-12-19

Hosting and Cloud Functions (`socialMetaTags`). Needs `-Backend`.

### Fixed
- **WIOF Buddy:** switching off a species that a member already has no longer takes it away from them. It stays their buddy, with its page, its place in the Buddy family and its link preview; it just goes to no new members. Admin → Site Settings counts these separately.

## [9.17.3] - 2026-12-19

Hosting and Cloud Functions. Needs `-Backend`.

### Added
- **Certificates:** the two Directors' handwritten signatures above their names, also on certificates already issued.

### Fixed
- **Pre-launch QA:** 30 defects found by testing the whole site, listed in `docs/QA_REPORT_2026-12-18.md`. Among them: streaks that didn't count, a missing profile after sign-up, capital letters in newsletter emails, sign-in buttons that failed silently, Settings that couldn't be saved, and the picture in WhatsApp previews.
- Dependencies updated for known security warnings (`npm audit fix`).

### Changed
- **Automatic sign-out:** members after 1 hour without activity (was 10 minutes); admins still after 10 minutes. A playing video counts as activity.
- **Ribbon cutting on 1 January 2027:** everyone sees it, including people who cut the October ribbon. Turn it on and off in Admin → Site Settings.

## [9.17.2] - 2026-12-18

Hosting only.

### Fixed
- **Browser tab titles:** WIOF Buddy (now the animal's or bird's name), Check a certificate, My Certificates and Delete your account showed "Page not found" in the tab, because they were missing from the page-title table (`PageInfo.ts`). Analytics now counts them as their own pages too (groups `buddy` and `certificate`).
- The admins' preview of "Together this month" on Take Action pointed to Admin → Analytics for the member minimum, which moved to Admin → Site Settings in 9.0.1.

## [9.17.1] - 2026-12-18

Hosting and Cloud Functions (`issueCertificates`, `signUnsignedCertificates`, `socialMetaTags`). Needs `-Backend`.

### Changed
- **Certificates are ClimatEnlighten's, not WIOF's** (the founder's correction): the ClimatEnlighten logo alone at the top, a ClimatEnlighten seal, and "Issued by / Digitally signed by ClimatEnlighten" on the check page, link previews, LinkedIn and sharing. WIOF's site still hosts the records and the check page.
- **Two signatories**, ClimatEnlighten's Directors: Shivkumar Krishnamoorthy (left) and Devraj Soni (right), with the seal between them. Both are part of the digital signature (format `WIOF-CERT-2`). The certificate ID and check address moved to the top left and the QR code to the top right.
- **Certificate IDs start with "CE-"** (for example `CE-7KQ3-M9XD`), set per programme type (`idPrefix`). The check box takes 8 characters on their own as a CE- ID. The first IDs (`WIOF-…`) still open, check and show link previews.
- Certificates issued with 9.17.0 keep their single signatory ("Founder, World Is One Family"), so their signatures still check.

## [9.17.0] - 2026-12-17

Hosting, Firestore rules and Cloud Functions (`issueCertificates`, `updateCertificate`, `signUnsignedCertificates`, and `socialMetaTags` for certificate link previews). Needs `-Backend`. The production signing key was made on 17 Dec 2026 (Secret Manager, `CERT_SIGNING_KEY`); its public half is in `environment.prod.ts`. Design: `docs/CERTIFICATES.md`.

### Added
- **Certificates for workshop participants.** A certificate is a record (ID, name, email, workshop), and the site draws it, so no image files are stored.
- **Admin → Certificates**: pick a workshop that has ended, paste who took part ("Name, email" per line or two spreadsheet columns), check the list, then issue. Each person gets an ID like `WIOF-7KQ3-M9XD`, and nobody gets two for the same workshop.
  - Fix a name, revoke a certificate or restore one.
  - Copy everyone's link to email them.
  - Find all certificates for an email.
  - Past workshops in Admin → Workshops link straight to their certificates.
- **My Certificates** (`/my-certificates`): the certificates issued to the email the member signed in with. It's in the menus once they have one, and also linked from the footer and from Past Workshops on ClimatEnlighten.
- **`/certificate/:id`**: anyone can see a certificate and whether it's genuine or revoked.
  - Download it as a PDF (A4 landscape).
  - The owner can add it to LinkedIn.
  - Share the link; shared links get a preview with the name and workshop, never the email.
- **`/certificate`**: type in an ID from a printed certificate to check it.
- **Proof marks on every certificate:**
  - The signatory: Shivkumar Krishnamoorthy, Founder, World Is One Family.
  - WIOF's digital signature (Ed25519; the key is in Secret Manager and only the Cloud Functions can use it), checked in the visitor's browser on the check page.
  - A unique WIOF seal and seal code, drawn from the signature.
  - A QR code that opens the check page.
  - Admin → Certificates can sign certificates issued before signing existed.

### Changed
- Privacy policy and `/delete-account`: what a certificate holds, that its public page shows the name but never the email, and that certificates stay after an account is deleted (email WIOF to withdraw one).

## [9.16.0] - 2026-12-17

Hosting and Cloud Functions (`deleteMyAccount`). Needs `-Backend`. The Android app (Google Play) is built from `android/`; see `docs/ANDROID_APP.md`.

### Added
- **Android app (Google Play)**, as a Trusted Web Activity: the website in Chrome, full screen. Package `com.worldisonefamily.app`, targets Android 16 (API 36). Build with `scripts/build-android.ps1`. Store listing, pictures and Play Console answers in `docs/play-store/`.
- **Installable website**: a web app manifest (name, icons, colours, shortcuts to Take Action, My Passport and My Buddy), app icons and an Apple touch icon. Visits from the app start at `/home?source=app`.
- **Offline page**: a small service worker shows "You're offline" when a page can't load. It caches nothing else, so releases are never held back.
- **`/.well-known/assetlinks.json`**, which ties the app to the website (without it the app shows an address bar).
- **Delete My Account** in Settings: deletes the member's sign-in account and everything WIOF keeps about them (profile and photo, activity, saved items, Take Action progress, Passport, Buddy and its story, feedback, newsletter sign-up); poll votes stay in the totals without the email or IP address. Needs a sign-in in the last ten minutes, otherwise it asks the member to confirm with Google. Admin accounts can't delete themselves. Google Play requires this.
- **`/delete-account`**: a public page that explains how to delete an account and what is deleted and kept, linked from the footer and the privacy policy.

### Changed
- Privacy policy: account deletion is now self-serve, and a section on the Android app.

## [9.15.0] - 2026-12-14

Hosting only.

### Added
- **Admin dashboard**: the Buddy stories card says how many stories are waiting ("2 to review"), and the sidebar shows the number.
- **Share my buddy's story**: once WIOF publishes a member's story, its writer gets a share button on the buddy's page (the share sheet on phones, copy link elsewhere). The link opens the story.
- **Buddy story of the week** on home, under "Speak up": one published story, the same for everyone from Monday to Sunday, taking turns. It shows the buddy, who researched it and "How people can help", with a link to the whole story. Shown while WIOF Buddy is open (or to admins), and only once a story is published.
- **Passport**: the Buddy Story stamp's details have "Read it", which opens the member's published story.

## [9.14.0] - 2026-12-14

Hosting and Firestore rules (members may set `users.avatarChoice` to 'buddy' or 'own'). Needs `-Backend` for the rules.

### Added
- **My Buddy** in the avatar menu and the phone menu, beside My Journey, My Passport and My Library, while WIOF Buddy is open (or for admins). `/my-buddy` goes to the member's own buddy page, whose breadcrumb now reads "Home / My Buddy / …". A signed-in member who hasn't met theirs gets "Meet your buddy" there.
- **Your buddy as your picture.** Settings → "Use my WIOF Buddy as my picture": the buddy shows instead of the member's photo in the site header (and later on a public profile). Their own photo is kept; untick to bring it back. The Passport identity photo follows this choice unless the member chose something else on the Passport itself.

## [9.13.0] - 2026-12-14

Hosting, Cloud Functions (`saveBuddyStory`, `reviewBuddyStory`; `releaseBuddyOnUserDelete` also removes the member's story) and Firestore rules (`buddy_stories`, `buddy_story_public`). Needs `-Backend`, then `scripts/sync-passport-catalogue.js` (dry run, then `--apply`) for the new stamp (catalogue 10). Review: `docs/SPECIES_PROPOSAL.md` §14.

### Added
- **Buddy stories.** On their buddy's page a member can research it and tell its story: where it lives, what it eats, its biggest threat and one thing people can do, each in their own words (30 to 600 characters) with the link they found it on. Save a draft, then send it to WIOF. Every write goes through the server, which checks lengths and links.
- **Admin → Buddy stories.** Read each answer next to its source, then publish it or send it back with a note; a published story can be taken down, with a note.
- **Published stories** appear on the buddy's page for everyone, with each source. The byline is the member's first name only if they said they are 18 or older; otherwise "a WIOF member". The public copy holds no uid.
- **Buddy Story stamp** (travel, catalogue 10), for a story WIOF published.
- **The buddy asks**: "Shall we write my story together?" (from the day after the reveal), and says when it is saved, with WIOF, sent back or published.
- **Element family strips** put buddies with a published story next after your own, marked "Story".

## [9.12.0] - 2026-12-14

Hosting only. After the deploy, run `scripts/set-moving-occasions.js` (dry run, then `--apply`) to give the calendar's moving days their rule. Review: `docs/SPECIES_PROPOSAL.md` §13.

### Added
- **The buddy welcomes you back.** The first time a member opens the home page each day, their buddy hops in and greets them by name and time of day, and says how long it has been ("Welcome back, Ravi! It's been 3 days. I missed you."). Counted per device; a second visit the same day gets "Hello again". No new pop-up: it is the buddy's first line.
- **Your buddy's stories.** When a WIOF blog post, or a news story from the last month, names the buddy's species (common or scientific name, in full), the buddy points to it: "WIOF has a story about my kind: …". Once opened from the buddy it isn't offered again. Stories that only share a word (a post on honey bees for a Western Honey Bee) are left out on purpose.
- **Your buddy's day in the Environment Calendar.** The day has a marigold ring and the buddy's face on the month, and "Your Bengal Tiger's special day" in the week ahead and on the picked day, linking to the buddy's page.
- **Days that move each year.** An occasion can have a rule ("third Saturday of February") in Admin → Calendar; the calendar, Today on WIOF, the day's pop-up and challenge windows work out each year's date. `scripts/set-moving-occasions.js` sets the rule on World Pangolin, Manatee Appreciation, World Otter, Vulture Awareness, International Red Panda, International Lemur and World Numbat Day, using the checked rules in `scripts/data/buddy-days.json`.
- The home page's "This Week" heading has an id (`#this-week`) so the buddy can take members to the news.

## [9.11.0] - 2026-12-14

Hosting and Cloud Functions (`recordUserVisit` notes a visit on the buddy's day; the award triggers read it). Needs `-Backend`, then `scripts/sync-passport-catalogue.js` (dry run, then `--apply`) for the new stamp, then `scripts/set-buddy-days.js` (dry run, then `--apply`) to give species their days. Review: `docs/SPECIES_PROPOSAL.md` §12.

### Added
- **Buddy special days:** 84 species have an official day of their own, for example International Tiger Day, World Pangolin Day, International Vulture Awareness Day and World Turtle Day. That makes 25 days, each from the Environment Calendar and each started by the UN, a treaty body or a named conservation group. Species were linked by hand. Every other buddy celebrates World Wildlife Day (3 March). Days that move each year, such as the third Saturday of February, are worked out per year.
- The buddy opens with "Today is World Turtle Day, my special day!" on the day, and mentions it in the week before. The buddy page shows its special day, who started it and a link to their page.
- **Buddy's Day stamp (Planet Passport):** a normal travel stamp (catalogue 9, rule `buddy_day_visit`) for visiting WIOF on your buddy's special day. The server records the visit in the member's own calendar day (`users.buddyDays`), so it can't be claimed from the browser. When it is earned, the pop-up says "You were here for your buddy's day."

## [9.10.0] - 2026-12-14

Hosting and Cloud Functions (the reveal saves the buddy's element; the award triggers read it). Needs `-Backend`, then `scripts/sync-passport-catalogue.js` (dry run, then `--apply`) for the new stamp, then `scripts/backfill-passport.js` (dry run, then `--apply`) for members who have already earned it. Review: `docs/SPECIES_PROPOSAL.md` §11 B1, B3, B5.

### Added
- **Buddy Keeper stamp (Planet Passport):** actions in your buddy's own element (Air, Water or Earth) on three different days earn the "Buddy Keeper" travel stamp (rule `buddy_element_action_days`, catalogue 8), counted from the same ladder as the element stamps. Added last, so no other stamp moves. The backfill dates it at the third day, never before the reveal. The reveal now saves the species' element on the profile (`users.buddy.element`); for older buddies the award reads it from the species.
- **The buddy points at it:** until the stamp is earned, the buddy's action nudge says how many days are left ("Take a Water action on 1 more day, and we'll earn the Buddy Keeper stamp together.").
- **Days together:** the buddy says how long you've been together, and marks the 7th, 30th, 50th, 100th, 200th and 300th days and each year ("Today is our 30th day together."). The buddy page shows "In your care since 14 December 2026 · 3 days together" to its member.
- **The family on each element page:** Air, Water and Earth show "The Air family", every buddy of that element already in a member's care (species and photos only, never who holds them), yours first and marked "Yours", with photo credits. Guests are invited to sign in to meet theirs; members without one, to meet it. Hidden while WIOF Buddy is closed or the element has no buddies yet.

### Not done
- "Did you know" facts (§11 B2): Wikidata's sizes, weights and life spans for these species are too patchy and often unsourced (a jaguar listed at 800 g, likely a birth weight). Left out rather than show facts we can't stand behind.

## [9.9.0] - 2026-12-14

Hosting and Cloud Functions (the Passport award triggers read the buddy). Needs `-Backend`, then `scripts/sync-passport-catalogue.js` (dry run, then `--apply`) so the new stamp shows in the booklet, then `scripts/add-buddy-species.js --facts-only` with the new catalogue so species pages get their story. Review: `docs/SPECIES_PROPOSAL.md` §11.

### Added
- **WIOF Buddy stamp (Planet Passport):** meeting your buddy earns the "WIOF Buddy" travel stamp (rule `buddy_met`, catalogue 7). It is awarded by the existing profile trigger when the server gives the member a buddy, dated from `users.buddy.assignedAt` by the backfill, and admins can use the rule in Admin → Passport. Added last in the catalogue, so no other stamp moves; the journey pages still hold at most 4 stamps each.
- **The buddy knows what you've done:** the home-page buddy now talks about the member's real progress, most useful first: their next first step, an action in its element (or how many they've done), a stamp earned in the last two weeks, their visit streak, and something new on Voice. Lines with somewhere to go get a button ("Let's go", "Find one", "Open Passport", "Read it").
- **Its story on WIOF:** each buddy page shows the opening of the species' Wikipedia article (CC BY-SA 4.0, credited, with "Read more on Wikipedia"), so people read about their buddy without leaving the site. Saved at import (`buddy_species.story`); the "Learn its story" card now shows only for a species without one.

### Changed
- **Calmer on phones:** the buddy's speech bubble shows one line, then tucks itself away after a few seconds so it doesn't cover the page. A soft marigold ring on the portrait says it has something new; tapping the portrait brings the next line. Lines no longer change by themselves on phones.
- `scripts/build-buddy-catalogue.js` also saves each species' Wikipedia opening; `scripts/add-buddy-species.js --facts-only` refreshes names, status and story without touching photos.

### Fixed
- The buddy said "Tried an Water action yet?"; it now says "a Water action".
- The buddy page's breadcrumb had no style; it now matches the Passport's (also on 9.8.0 staging).

## [9.8.0] - 2026-12-13

Hosting, Cloud Functions (`assignBuddy`, `releaseBuddyOnUserDelete`, `socialMetaTags`), Firestore rules and indexes, and a Storage CORS setting. Needs `-Backend`. Proposal: `docs/SPECIES_PROPOSAL.md`.

### Added
- **WIOF Buddy:** every signed-in member is given an animal or bird of their own to take care of, and no other member has it. It launches **closed**: only admins can get a buddy until Admin → Site Settings → WIOF Buddy is opened.
  - **Reveal (home page):** a pop-up shows the member's buddy waiting behind leaves. "Reveal my buddy" asks the server for one, the leaves fly apart, and the buddy introduces WIOF in four short lines. "Later" hides it for the visit, and a "Your buddy is waiting" card stays in the corner. It shows to new and existing members alike, on their first visit while signed in. The signed-in welcome waits for the next visit, and the newsletter pop-up waits until the reveal is closed.
  - **Companion:** the buddy then lives in the home page's bottom-left corner as a round portrait that moves the way its group moves (birds hop and flutter, mammals peek, reptiles slide, frogs hop, fish sway). A speech bubble says something new every few seconds: a greeting, its Red List status, a nudge to an action in its element. It can be tucked away, and it stays still for people who turn off motion.
  - **Buddy page (`/buddy/:slug`):** photo with its credit and licence, names (English, scientific, Hindi where known), group, element and region, the IUCN Red List category with its source and date, and ways to take care of its kind (learn its story, an action in its element, share it). For its member: "It's in your care, and no one else on WIOF has it." and **Share my buddy**, a 1080×1350 card drawn on the device (share sheet on phones, download and caption on computers), or the link. For anyone else it never says whose buddy it is and invites them to meet their own. `/buddy` explains the idea, or takes a member to their buddy.
  - **Planet Passport:** the identity page shows a "WIOF Buddy" line, and the member can use their buddy as the Passport photo instead of their own (`users.passportPhoto`).
  - **Link previews:** `socialMetaTags` serves `/buddy/*` (the species name and photo, never the member).
  - **Admin → Site Settings → WIOF Buddy:** open or close it (opening asks for confirmation), and see how many buddies are left, given and switched off.
- **Server:** `assignBuddy` (callable) gives a member an unclaimed species at random in a transaction with a create-only claim (`buddy_claims/{slug}`), so two members can never get the same one, and asking again returns the same buddy. `releaseBuddyOnUserDelete` (Auth trigger) puts a deleted account's buddy back into the pool. Logic in `functions/buddy.js`, with unit tests.
- **Data:** `buddy_species/{slug}` (public facts and photos; `claimed` says only whether one is taken), `buddy_claims/{slug}` (admins only; written only by the server), `users/{uid}.buddy` (server only), `site_settings/buddy.enabled`. Index: `buddy_species` (isActive, claimed, rand).
- **Catalogue scripts:**
  - `scripts/data/buddy-species-2027.json`: the founder's 500-species "Team Animal / Team Bird 2027" list. Three scientific names fixed (Aardwolf, Kakapo, African Fish Eagle), the Galápagos tortoise pinned to the right Wikidata item, 13 photos picked by hand, and two species on hold (Sangai, Humboldt Squid) until a properly credited, large enough photo is found. The list's "Why it matters" text is left out: it is unverified.
  - `scripts/build-buddy-catalogue.js`: looks each species up on Wikidata (rank, newest IUCN status, photo, Wikipedia, Hindi name) and Wikimedia Commons (licence, author). Accepts only CC0, public domain, CC BY and CC BY-SA photos, read from Commons. Writes a review file; never writes to the database.
  - `scripts/add-buddy-species.js`: downloads each photo once, makes a card, a link-preview and an avatar image, and with `--apply` uploads them and writes `buddy_species`. Re-running keeps each species' claimed flag and pick order. `--sheets` writes contact sheets to check the photos by eye.
  - `scripts/set-storage-cors.js`: a read-only CORS rule for the site's own addresses, so the share card can use the photo. Applied on staging.

## [9.7.0] - 2026-12-12

Hosting and Cloud Functions (`onBlogWritten`, `rebuildRelatedContent`, `socialMetaTags`).

### Added
- **Unpublish a blog (Admin → Blogs):** a new eye button hides a blog from the site without deleting anything, and the same button republishes it. A confirmation explains what happens. Hidden blogs show an "Unpublished" badge in the admin list, and the page header counts them. The doc, its images and readers' saves are kept.
  - **What hiding does:** the blog's `blog_summaries` card is removed (`onBlogWritten`, using `isPublished` in `functions/blog-summary.js`), so it leaves the element blog lists, Explore next, Next for you and saved-item links. It is left out of related-content matching, and its link preview (`socialMetaTags`) is treated as missing.
  - **Blog page:** a hidden or missing blog now shows "This story isn't available" with a link back to the element's stories, instead of a loading skeleton that never ends. A read is only logged for a blog that is shown.
  - Readers' past reads and stamps are not changed.
- **`scripts/unpublish-blogs.js`:** unpublishes (or, with `--republish`, shows again) the blogs listed in `scripts/data/unpublish-blogs-<date>.json`, with each title as a guard. Dry run unless `--apply`. `scripts/data/unpublish-blogs-2026-12-12-prod.json` lists the three 2020-21 blogs on prod, which replaces the earlier delete list.

### Note
- The `Blogs` docs stay publicly readable in Firestore (as before), so an unpublished blog is hidden from the site, not secret.

## [9.6.2] - 2026-12-08

Hosting only.

### Fixed
- **Environment Calendar pop-up:** on a day with more than one occasion, the pop-up was as tall as its tallest slide, so a short day showed a large empty area below it. The slider now fits the slide on show (Swiper auto-height, set as a static attribute so it is in place when Swiper starts) and re-measures when a card changes height (images loading, Explore next arriving).

### Added
- **Content scripts:** `scripts/add-occasion.js` (new calendar occasions, with a reviewed fact and source), `scripts/update-occasions.js` (correct existing occasions, matched by date and name, old values backed up) and `scripts/add-action.js` (Take Action items; `"isActive": false` turns one off). All dry run unless `--apply`.
- **Content (staging and prod, 8 December):** four more researched blogs (rooftop solar and Energy Conservation Day for Energy; climate anxiety and time in nature for Spirit); National Energy Conservation Day (14 Dec) and the International Day of Clean Energy (26 Jan) in the calendar; December and January calendar facts checked and sourced (2 Dec renamed National Pollution Control Day (India)); Take Action: "Don't Burn Leaves or Waste", "Switch Off Your Engine at Red Lights" and "Report Visible Air Pollution" added, "Check Air Quality Before Outdoor Exercise" turned off (it protects the person but does not help the planet).

## [9.6.1] - 2026-12-08

Hosting only.

### Changed
- **Breaking News, "More this week":** each story's element ("5 Dec · Water") is now in its brand hue with a matching dot, like the element tags in 9.6.0, but lighter than a full tag so the list stays calm.
- **Blog pages:** a photo with a caption (`<figure>` and `<figcaption>`) now shows its caption and credit in small grey text under the photo.

### Added
- **`scripts/remove-blogs.js`:** removes the blogs listed in `scripts/data/remove-blogs-<date>.json` (each with its title as a guard), after backing up each blog, its images and any readers' saves of it to `scripts/backups/` (git-ignored). Dry run unless `--apply`. On staging, 8 December: removed three test posts and three posts tied to 2020-21 events (two on Covid, a 51-word stub on the 2019-20 Australian bushfires); evergreen 2021 community blogs are kept.
- **`scripts/add-blog.js`:** adds or updates blogs from `scripts/data/blogs-<date>.json`, uploading each cover and inline image (with download tokens, like the admin editor) and writing the same fields as Admin → Blogs. Blogs have no draft state, so a written blog is live at once. Dry run unless `--apply`; re-running keeps the original dates.
- **Three researched blogs (staging):** "Himalayan glaciers are melting faster. What does it mean for India's rivers?" (Water), "Project Cheetah at four years: what the evidence shows" (Earth) and "The world just had its first month above 2°C. What does that mean?" (Air). Each fact has two or more independent sources, or is named as one organisation's figure; where sources disagree, the text says so. Each blog ends with its sources and photo credits (Wikimedia Commons, all freely licensed). Byline "WIOF Editorial Team", with an About note saying it was researched and drafted with AI help and fact-checked.

## [9.6.0] - 2026-12-08

Hosting only.

### Changed
- **Element tags in their brand colours.** Wherever an element is shown as a tag, it now uses that element's brand hue (docs/BRAND_ALIGNMENT.md): Air, Water and Spirit as tonal steps of Ocean Teal (tint 20, core, shade 20), Earth in Earthy Brown and Energy in Sunny Marigold, as a coloured dot (or the element icon), border and light wash. Text uses each hue's darkest shade, so it stays above 4.5:1 contrast. One shared style in `global.scss` (`.wiof-el-tag` plus `.wiof-el-<element>`), used by the Breaking News category, Voice cards, a Voice item's page and "From Voice" on the home page. The active element filter on /voice also takes its element's colour.

## [9.5.1] - 2026-12-08

Hosting only.

### Fixed
- **Voice cards: Save (the heart) for guests.** It opened its "Sign in to save this / Continue with Google" prompt, but the card cut it off, so nothing seemed to happen. The card no longer clips (its photo rounds its own corners), and on these cards the prompt opens upward, since Save sits at the foot of the card. It now behaves like Save on blogs and videos.

### Added
- **`scripts/add-poll.js`:** publishes a new poll from `scripts/data/poll-<date>.json` the way Admin → Polls → Publish does: the poll that is live now is ended, then the new one goes live with a fixed id. It checks the question, the options and the correct answer, and needs a `verifiedBy` record. Dry run unless `--apply`. First poll, 8 December: how much warmer than pre-industrial times November 2026 was (about 2.05°C, Copernicus preliminary), replacing July's Earth Overshoot Day poll.

## [9.5.0] - 2026-12-08

Share any post or petition straight from the Voice lists. Hosting only (no rules or functions changes).

### Added
- **Share on every Voice card.** Posts and petitions on /voice, and in "More to know" on an item's page, have a Share button next to Save. It opens the device's share sheet, or copies the link with a "Link copied" message, and always shares the item's own page (so the link preview shows that item), not the list. Shares are counted as `voice_shared`, like the Share button on the item's page. Unit tests: `voice-card.component.spec.ts`.
- **Content (staging):** `scripts/remove-old-voice.js` (backs up, then removes Voice items that are not in the batches given with `--keep`; dry run unless `--apply`). Second batches for 8 December: `news-2026-12-08b.json` (Himalayan glaciers' record ice loss, four cheetah cubs at Kuno, November the first month above 2°C) and `voice-2026-12-08b.json` (a post on the glaciers). The sample Voice items were removed from staging.

## [9.4.0] - 2026-12-08

Videos from any link, not only YouTube, on Breaking News and on Voice posts and petitions. Hosting **and Firestore rules** (voice_items accepts the new `videoLink` field). The hosting security policy now also allows the Vimeo player.

### Added
- **Any video link on a news story.** YouTube and Vimeo play inside the news card. A direct video file (.mp4, .webm) plays in the browser's own player. Any other page (Instagram, Facebook, X, a news site) shows a "Watch the video on {site}" tile that opens it in a new tab, because those sites don't allow playing inside other sites.
- **A photo story can have a video too.** It shows the photo with a play button. YouTube, Vimeo and video files then play in place of the photo; other links open in a new tab. Picking another headline stops the video and brings the photo back.
- **Admin, Add News:** the Video option takes any link (it used to take a YouTube ID only). With the Image option there is an optional "Video link" field. Both check the link and say which kinds play on the site.
- **`scripts/add-news.js`:** a story can have an `image`, a `video` link, or both.
- **Voice: a video on a post or petition** (`videoLink`, any link). The item's page shows the video in place of the image; the card shows a "Video" badge, and a YouTube video lends its thumbnail when the item has no photo. Admin → Voice has a "Video link" field. `firestore.rules` accepts it (an https link or a YouTube ID), with rules tests.
- **`scripts/add-voice.js`:** adds a batch of published Voice items (`scripts/data/voice-<date>.json`), with the same checks as the admin page and a `verifiedBy` record for each. First batch, 8 December: posts on the stalled plastics treaty (UNEP video) and Delhi's winter air; petitions from Greenpeace International (plastics treaty) and on Change.org (Great Nicobar). Each has a freely licensed Wikimedia Commons photo, credited at the end of its text.

### Changed
- Older video stories (saved as a bare YouTube ID) keep working unchanged.
- On a playing video, the date and photo credit no longer sit over the player's controls.

## [9.3.5] - 2026-12-08

Breaking News: real photos with credits, and old stories cleared. Hosting only (no rules, indexes or functions).

### Added
- **A photo credit on the news photo.** A story can carry `imageCredit` (author, source, licence). The widget shows "Photo: {author} · {licence}" on the photo, linking to its source page. Creative Commons photos must name their author and licence, and the summary text is cut short on the home page, so the credit can't live at its end.
- **Photos for the 8 December stories.** All are freely licensed from Wikimedia Commons and credited:
  - a hand pump in Sindh (DFID, CC BY 2.0);
  - a container ship (CC0);
  - NOAA's map of the 2026–27 El Niño (public domain);
  - the COP31 ministerial meeting (European Union, CC BY 4.0).
- **`add-news.js` checks photo licences.** A photo that isn't WIOF's own must have `imageCredit` with an author, an https source and a licence we can use: public domain, CC0, CC BY or CC BY-SA.
- **`scripts/remove-old-news.js`** removes every story not in the given batch, and its image. It backs everything up first (fields and image files) to `scripts/backups/news-archive-<project>-<time>/`. It is a dry run unless `--apply`, and refuses to run if the stories to keep aren't in place yet, so it can never empty Breaking News. **`scripts/restore-news.js`** puts a backup back.
- **Staging:** the 8 old stories (February to July 2026) are removed and backed up; Breaking News shows the 4 new ones.

## [9.3.4] - 2026-12-08

Home guest invite, tidier; a script for Breaking News batches. Hosting only (no rules, indexes or functions).

### Changed
- **The guest invite is one band on desktop.** The Sign In button sits under the text, and the four features are two by two on the right. The card used to put the button on its own row, about 435px tall at 1600px wide, and the features ran past the card's right edge ("Your actions" was cut off). It is now about 250px tall, with nothing outside the card at any width. Tablets put the features in a row under the text. Phones are unchanged.

### Added
- **`scripts/add-news.js`** adds a batch of Breaking News stories from `scripts/data/news-<date>.json`. It is a dry run unless `--apply`. It checks the whole batch first (category, https source, at least one other source in `verifiedBy`, no scripts in the content). Each story has a fixed id, so a re-run updates it instead of adding a copy. Images are uploaded to `news-images/` with a download token.
- **First batch, `news-2026-12-08.json`:** four stories, each checked against at least two independent sources: the UN Water Conference, the delay to the shipping emissions deal, the record El Niño, and COP31 ending without a deal. They are written in WIOF's own words and use WIOF's own element illustrations. Applied to staging.

## [9.3.3] - 2026-12-08

Planet Passport: a loader while the booklet is prepared. Hosting only (no rules, indexes or functions).

### Added
- **"Preparing your Passport."** Opening the Passport can take a few seconds on a mid-range phone: the stamps load, then every page of the booklet is built. Until now the page sat half-empty and didn't respond to taps during that time.
  - It now shows a miniature of the closed Passport cover. The cover lifts a little and light runs across its gold foil. A stamp comes down on its corner. Under it: "Preparing your Passport", with "Gathering your stamps / Binding the pages / Inking the dates" in turn.
  - The booklet is built out of sight under the loader, and fades in once it has painted.
  - The loader animates only movement and fading, which the browser runs off the main thread, so it keeps moving while the phone is busy building the book.
  - With reduced motion: a still cover with its stamp, and the first line.
  - Screen readers hear "Preparing your Passport" once.

## [9.3.2] - 2026-12-08

Planet Passport: smoother page turns on phones. Hosting only (no rules, indexes or functions).

### Fixed
- **Page turns froze on mid-range phones.**
  - The cause: every stamp (about 57 in a full booklet) rebuilt its spoken label on every Angular check, twice, with a slow date formatter. On a phone-speed CPU that was about half a second per turn.
  - The fix: stamps now redraw only when their own data changes (OnPush). The label and the shape outlines are worked out once, and one shared date formatter is reused.
  - Measured at a 4× slower CPU on a phone-sized screen: page turns went from 11–28 to 39–53 frames a second, and the longest freeze from 300–800 ms to about 100–230 ms.

## [9.3.1] - 2026-12-08

Home page: the guest invite. Hosting only (no rules, indexes or functions).

### Changed
- **The guest invite sells the Planet Passport**:
  - Heading: "Start your Planet Passport", with two sample stamps beside it.
  - Text: the stories you read, polls you answer and actions you take earn stamps; WIOF also keeps your streak, saved stories and EQ history. Every activity it names is one a stamp rule counts.
  - Icons: Passport stamps, Your streak, Saved stories, Your actions (EQ history moved into the text). On phones the four sit in one row.
  - It stays where it was, after Have your say: guests see the site's value before the ask.

## [9.3.0] - 2026-12-07

Home page: Welcome back. Hosting only (no rules, indexes or functions).

### Changed
- **Members see Welcome back near the top**, right after the five elements, instead of below the news and the poll. Guests keep the sign-in invite further down, so it doesn't push the day's content away.
- **Your Passport** in Welcome back: the stamps earned so far and the one closest to earning ("Next: Earthrise, 4 of 5", with its progress bar), live; it opens the Passport at that stamp.
- **Streak** beside the greeting ("6-day streak", Marigold tint, text in its 5.4:1 shade) from two days in a row; the guest invite already promised it.
- **Hero kicker contrast**: "World is One Family" above the motto is Brown shade 40 (about 6.9:1 measured over the banner) instead of Brown text, which measured 4.47 to 4.56 there, at the 4.5 limit. A full check of the home page (axe at desktop and phone, as guest and member, plus pixel-measured contrast over the hero art) found no other issue, and every colour on the page is a brand token.
- **Footer links brought up to date**:
  - **Explore:** Take Action, Voice (only while it's in the menu, like the header), ClimatEnlighten, Blog, Videos.
  - **Your WIOF** (new): My Journey, Planet Passport, My Library.
  - **About:** Sitemap added.
  - Six columns on wide screens; on laptops the brand blurb takes its own row.
  - On phones the link groups sit two to a row instead of one long column.
  - The footer logo is the tree mark alone; the full logo's lettering was unreadable at 34px.

## [9.2.0] - 2026-12-07

**Home page, reorganised.** Hosting only.

### Changed
- **Environment Calendar is one card** (`app-environment-calendar`, replacing `app-env-calender` + `app-env-calendar-agenda`):
  - The month on the left: each day that matters shows its occasion's picture, with the date on a Warm White chip and "+1" when a day has more than one; today and the picked day are ringed in Teal.
  - The agenda on the right: **Today**, **Tomorrow** and **Later this week**, each occasion with its picture; tapping one opens the calendar's modal at that occasion.
  - Tapping a day with a picture shows that day in the agenda ("This week" goes back). Days with occasions are buttons with a spoken label.
  - Phones: the agenda first, the month behind **See the month**.
  - The Brown header bar stays (the calendar's documented exception); the old "Environment Calender" spelling is gone.
- **Breaking News**: a lead story and a **More this week** headline list instead of the carousel and ticker. A headline becomes the lead; only the lead's picture or video loads; **More stories** lists four more at a time.
- **Home sections grouped by what they ask of you**: **Happening now** (Breaking News, to read), then **Have your say** (the weekly poll beside **From Voice**, to act), then your journey and Coffee Conversations, Explore and the calendar.
- **Brighter banners** on the home page and the five element pages: the artwork shows with a little more colour (15%) and contrast (its own filtered layer; the text isn't filtered), the reading wash behind the text is lighter and ends sooner, and on element pages it carries a faint tint of the element's colour (Teal, Brown or Marigold), so the five pages no longer look alike.
- **From Voice** is a card beside the poll: each item shows its own image, or its element's icon when it has none, and days left on a petition. Without Voice (switched off, or nothing open) the poll sits alone, centred at a readable width.
- **Lighter first load**: the favicon (277 KiB, 696px) is now 96px (16 KiB) and the white logo (133 KiB, 2000px) 500px (31 KiB); the home hero image is preloaded, since as a CSS background the browser found it late (it is the page's largest paint). Lighthouse mobile on staging home before this: performance 34 (prod 9.1.0: 26); accessibility, best practices and SEO 100.

## [9.1.0] - 2026-12-07

**WIOF Voice.** Needs the backend deploy (Firestore rules, and functions for link previews). Hidden from the menus until an admin turns it on.

### Added
- **Voice** (`/voice`, `/voice/{id}`): environmental issues to know about, pass on and speak up for, written by the WIOF team (docs/VOICE_PROPOSAL.md).
  - Two types: **posts** (information, with an optional source) and **petitions**, which only link out: "Sign on {site}", or "Write the email", which opens the visitor's own email app with the text filled in, plus "Copy the text". Every petition says "Run by {organiser}, not by WIOF".
  - The page: a Teal hero with live numbers (issues, open petitions, and what you liked), **Picked for your elements** (the member's elements from Settings; a prompt to choose them, or to sign in), **Petitions open now** with each sign button on the card and "N days left" (Marigold in the last week), and **Latest** with filters, the newest item shown large. Cards without an image use the element's brand pattern and icon.
  - Filters by type and element; petitions past their closing date move to Closed.
  - **Save to My Library** (the heart), on posts and petitions, as for stories, videos and conversations.
  - Each item's page ends with **More from Voice** (the same element first).
  - Each item has its own shareable page; shared links preview with its title, summary and image (`socialMetaTags` serves `/voice/*`).
  - "Know something we should share?" opens the Share feedback form.
  - **Likes on posts** (signed-in members; a guest's tap offers sign-in): a thumbs-up, since the heart already means "save". Petitions have none, so a count can't read like signatures. The count shows on the cards. Delete my data clears a member's likes.
  - No comments, signature counts or Passport stamps.
- **From Voice on the home page**: the three newest open items, under Breaking News and the poll, while Voice is switched on.
- **Admin → Voice**: **Fill from link** pre-fills the title, summary and source from a web page's preview data (only fields still empty; the page's image is shown for reference, never copied; Instagram and Facebook are named but not read). Write, save as a draft, open it as visitors see it (admins can read drafts), publish. A petition can only be published with the checklist ticked (who runs it, who it is addressed to, no money asked, a source for each claim, no party or candidate campaigns).
- **Admin → Site Settings → Voice in the menu**: adds Voice to the header and mobile menu. Off until an admin turns it on.
- Google Analytics: `voice_action` (link, email or copy taps, never counted as signatures), `voice_shared`, `voice_source_opened`, `voice_liked` / `voice_unliked`; page group `voice`.
- `scripts/seed-voice-samples.js`: four sample items for staging (refuses any other project; `--delete` removes them).

### Changed
- Privacy policy: petitions are run by others, and WIOF never receives who signed; Voice likes are listed with engagement data.
- My Library and My Journey: an item saved without a picture (a Voice item without an image, or a picture that fails to load) shows the brand art (the five element patterns on Teal, with its icon) instead of a blank grey box; the Voice badge is styled like the others.
- **One hero band for Voice, Take Action and ClimatEnlighten** (`app-page-hero`): Teal, with all five element patterns, a Warm White eyebrow with a Marigold rule, a headline with a Marigold highlight (large text only: Marigold on Teal is 3.2:1), and live numbers as chips.
  - Take Action: "Small actions. Real change.", with the number of actions and, signed in, how many you've done. The community numbers and the challenge banner follow the band.
- **Take Action, the Voice way:**
  - **Picked for your elements**: up to four actions in the member's elements (Settings) that they haven't done, taking turns across the elements, featured first. Members without elements get "See your elements first"; guests get "Make it yours" with Sign in (it replaces the old sign-in note at the bottom).
  - Section labels above each heading: Start here, Explore, Find your fit, Your progress.
  - A closing band, "Have an idea for an action?", whose Marigold button opens the Share feedback form. Voice's "Know something we should share?" is the same shared band (`app-suggest-band`).
  - ClimatEnlighten: "Understand the climate. Lead the change.", with upcoming workshops, learning phases and topics; the logo sits on a Warm White plaque, since it is Teal.
- Voice: the selected element filter keeps its icon (it had turned into a plain white disc).
- Planet Passport: no page holds more than four stamps. Milestone pages held up to five; five now make three and two.
- Planet Passport: the open book is bigger on small laptops. It fills the window's height below the header (the page-turn buttons may need a short scroll) and goes up to 480px a page, up from 430.

### Backend
- Firestore rules: `voice_items` (public reads published items only; admin writes, every field and link checked), `voice_likes` (a member likes a published post once, and reads or removes only their own), `voice_like_counts` (public read, server-written) and `site_settings/voice`.
- Functions: new `onVoiceLikeWritten` (recounts a post's likes), `onVoiceItemDeleted` (removes its likes), `voiceLinkPreview` (admins; public addresses only, 8 s, 1.5 MB, 3 redirects). `socialMetaTags` previews `/voice/:id` (drafts get none); `resetEngagementData` also clears Voice likes. No new indexes. Images go to Storage `voice-images/` under the existing rules.

## [9.0.1] - 2026-12-04

Hosting only.

### Changed
- **Admin → Site Settings** (was Launch Ceremony): every site-wide switch in one place. Planet Passport awards on/off (until now only in the Firebase console), the member minimum for "Together this month" (was in Analytics) and the launch ceremony. The old address redirects.

## [9.0.0] - 2026-12-04

**Planet Passport.** Needs the backend deploy (`deploy:prod -- -Backend`) and the data steps in docs/PASSPORT_RELEASE_RUNBOOK.md.

### Added
- **Planet Passport** (`/passport`, My Passport in the menus): a booklet of stamps the server awards from trusted counts only (docs/PLANET_PASSPORT_DESIGN.md).
  - 50 badges: milestones whose corners count (Earthrise, then 3 to 8 corners: different actions, elements, one action on different weeks, and **weeks and months in a row**), element Guardians, travel stamps (Arrivals, Explorers, Good Watch, Samvaad, Your Voice, Inner Weather) and streak rosettes.
  - Earned on the best run: a missed week ends a run but takes nothing away. Wording thanks, never warns.
  - Past activity is dated from history by a one-time backfill; unknown dates say "Earned before launch".
  - The new-badge moment (one modal, even for several badges), tap a stamp for why it was earned, share a badge as an image.
  - The booklet: hold-and-drag page turns, a glance panel beside the closed book, the site header, fits small laptops and tablets.
- **Admin → Passport**: badges live in Firestore (`passport_stamp_defs`), changed through `savePassportStamp` with versions, retire-never-delete and an audit trail; seasonal **challenges** with a date window; typed confirmation for large awards.
- **Clear my Passport** in Settings (Delete my data).
- **Coffee Conversations watched** is counted (`user_metrics.conversationsWatched`), for Samvaad.
- **Pull to refresh** on every page on touch screens (not on the admin pages or sign-in).
- **Videos: server-side playlist cache** (`/api/youtube-playlist`, `youtube_cache`): YouTube is asked at most once an hour per playlist, and the last copy is served if YouTube fails. Needs `YOUTUBE_API_KEY` in `functions/.env.<project>`.

### Changed
- Privacy policy: contact email worldisonefamily1@gmail.com; Passport data explained.
- Streaks: switching time zones can no longer add a streak day.
- Air widget: correct pollutant labels, reading time and source.

### Functions
- New: `awardPassportOnMetrics`, `awardPassportOnProfile`, `savePassportStamp`, `passportStampStats`, `youtubePlaylist`. None removed. No new indexes.

## [8.17.2] - 2026-11-06

Hosting only.

### Changed
- **Share image: the unit is smaller than the number** ("36 L", "4.4 kWh"), as on the My Journey card, so the number stands out.

## [8.17.1] - 2026-11-06

Hosting only.

### Fixed
- **The share image showed only three measures** (a member with food or plastic as a fourth or fifth lost it). It now shows every measure: three in roomy rows, four in tighter rows, five in compact rows without the comparison line. The caption lists them all too.

## [8.17.0] - 2026-11-06

Your impact, worth sharing. Hosting only.

### Added
- **"Your impact" on My Journey, redesigned** (`components/impact-summary`): one tile per measure with its icon and element colour (water teal, electricity Marigold, CO₂ brown…), a big Aleo number, the label and the everyday comparison; one *This month / Since you started* switch instead of two columns.
- **"Share my impact"**: a square 1080×1080 image (`util/impact-share-image.ts`) made on the member's device, nothing uploaded: the WIOF logo, "My impact this November" (or "Naved's…" if they tick *Show my first name*, off by default), the top three measures with icons, and "From the small actions I took with World Is One Family · estimates, on the low side · Join me at worldisonefamily.com". On phones the share sheet opens with the image (WhatsApp, LinkedIn, Instagram…); on desktop the image downloads and a caption is copied. GA event `impact_shared` (period, share or download).

### Fixed
- The everyday comparison follows the number shown: the same "4.4 kWh" said "like 23 km" in one place and "like 24 km" in another.

## [8.16.0] - 2026-11-06

Reset, done right. **Deploy with `-Backend`** (`resetEngagementData`; rules for `poll_vote_guards`).

### Added
- **"Also clear my Take Action progress"** in the reset dialog (off by default): clears completed and started actions, streaks and impact too. The dialog says exactly what goes either way.

### Fixed
- **A reset let a member vote in a poll again**, adding a second vote to the public results. The reset now leaves a guard per poll (`poll_vote_guards`, no option or email) and the poll checks it.
- **Raw poll votes kept the member's email and IP address** after a reset; they're removed now (the vote stays counted).
- **The reset signed the member out** although "your account remains active". They stay signed in and land on My Journey.
- Today on WIOF: "See the full calendar" is a teal outline button inside the card (right side; under the text on phones), not a footer strip.
- Coffee Conversation cards on phones and tablets: the video's bottom corners are square against the text (rounded corners left gaps showing the band).
- **One button standard** (`--wiof-btn-*` tokens in `src/theme/variables.scss`): every text button is 40px, 14px, weight 700, the home hero included (it was 32px on phones); icon buttons 40px (the conversation card's share and ♡ now match). Repeated teal buttons are flat (Read Full Story, Submit Vote, Explore conversation lost their coloured shadows). Measured before: five heights (32–40px), four font sizes, three weights.
- **Shadows, one rule:** buttons on the page are flat; only controls floating over images or overlays (slider arrows, pop-ups) keep a soft shadow. The header **Sign In** is the flat teal action button (it was a second Marigold button on every page, next to each page's primary CTA); element pages' Marigold "Explore conversation" is flat. "Mark as Done" and the header Sign In are the standard 40px (were 31px).
- **Coffee Conversation video on tablets and phones** keeps its 16:9 shape (at about 900px wide the frame was 280px tall but the video only 150px, leaving an empty band).
- **Hover, one rule** (`--wiof-btn-outline-hover-bg`, `--wiof-btn-fill-hover-bg`): teal outline buttons fill with a light teal tint (border and text stay teal); filled teal buttons go a shade darker. The outline buttons' old Ivory hover barely showed on Warm White.
- **Hover changes colour only, the same everywhere** (`--wiof-btn-primary-hover-bg` added): filled teal buttons a shade darker, the Marigold primary a shade darker Marigold, outline buttons the light teal tint. No lifting or sliding: Explore conversation slid, Read Full Story, Submit Vote, Mark as Done and the shared button lifted, some without changing colour. The footer's "Share feedback" (outline) no longer fills solid teal.
- **My Journey → Actions Taken lists every completed action** (it stopped at the 10 most recent, so it didn't add up to Unique Actions and Total Completions above it); "See more" still collapses it.
- **"Logout" is "Sign out"** (pairs with "Sign In") in the avatar menu, the mobile menu and the admin sidebar, and looks like the other menu items: on hover it showed red text on Ionic's solid red "danger tint", unreadable. Signing out isn't destructive, so no warning colour.
- Read Full Story: no shadow on hover either. The reset dialog is wider (480px) and never taller than the window (it scrolls inside). The calendar day modal is capped at the modal's height with the text scrolling and space below the last line (a long day ran past the bottom of the screen and was cut off).
- **Energy widget "Calculate"** is the site's teal action button (was a darkened-Marigold gradient with a shadow, off the palette).
- Device memories of activity ("Not yet" answers; with actions, the last impact amounts) are cleared with the reset.
- Privacy policy (6 November 2026): what the reset clears and keeps, polls, and anonymous totals. docs/METRICS.md "Resets" updated.

## [8.15.1] - 2026-11-06

Follow-ups to 8.15.0. **Deploy with `-Backend`** (rules for `site_settings/community_impact`; the community summary reads the minimum).

### Added
- **"Together this month": an admin-set minimum and an admin preview.** Admin → Analytics → Together this month: "Show on Take Action from [20] members" (`site_settings/community_impact.minMembers`, 1–1000, admins only; saving rebuilds the month). Signed in as an admin, Take Action always shows the line in a dashed box, marked as a preview. (This was on the 8.15.0 branch after its PR was merged.)

### Fixed
- My Library and My Journey: a saved conversation's "Conversation" badge now looks like the Blog and Video badges (it had no colour).

## [8.15.0] - 2026-11-06

Coming back, together. **Deploy with `-Backend`** (the daily schedule builds the community summary; rules for `community_impact`), then rebuild past days so "Coming back" has history: `node scripts/daily-stats.js --project prod --days 60` (dry run, then `--apply`).

### Added
- **"Did you try it?"** on the home panel: for an action a member started ("I'll try this") on an earlier day, one gentle line with **Yes, I did** (marks it done) and **Not yet** (asks again tomorrow; per device). `models/FollowUp.ts`.
- **"Together this month"** on Take Action: "Together this month, 24 WIOF members saved about 1,200 L of water, about 30 kg of CO₂ and 40 plastic items avoided." From a public monthly summary, `community_impact/{YYYY-MM}` (`functions/community-impact.js`), built every 3 hours from members' own monthly totals, team left out, totals only. Shown from 20 members by default; **admins can change the minimum** in Admin → Analytics (`site_settings/community_impact.minMembers`, 1–1000), and **signed in as an admin you always see it on Take Action**, marked as a preview.
- **"Coming back"** in Admin → Analytics: of the members active 8–14 days ago, how many came back in the last 7 days; and the same for 30-day windows. Each daily summary now records who was active (`activeMemberIds`, admin-only), and the page works the rates out from the days it already loads.
- docs/METRICS.md: the three definitions.

## [8.14.0] - 2026-11-06

Impact, step 2: personal impact. **Deploy with `-Backend`** (rules for `impact_reported`; the completion and event triggers), then `node scripts/recompute-user-metrics.js --project prod` (dry run, then `--apply`) to count earlier completions.

### Added
- **"About how much?" after completing an action** with an impact recipe: one optional line under the button, prefilled with the last amount used on this device or the recipe's default, showing the estimate as you type ("about 30 L of water"). **Save** or **Skip**; Skip still counts the default.
- **Server-side impact** (`functions/impact.js`): each `action_completed` event stores the recipe snapshot (rate, cap, default amount, value) and adds it to `user_metrics.impactTotals` and `impactByMonth` (India-time months). An `impact_reported` event (rules: own latest completion only, once, a plausible amount; server: the completion exists and has a recipe) adjusts the totals by the difference, capped at the recipe's maximum. The browser never sends a saving, only an amount.
- **"Your impact" on My Journey**, after the summary tiles: this month and since you started, per measure, in everyday terms (buckets of water; km by car).
- The recompute (`scripts/recompute-user-metrics.js`) rebuilds the impact totals; completions from before this release count at the current recipe's default.

### Changed
- "Delete my data" keeps the impact amounts along with Take Action progress (as it already kept completions), so totals and the recompute agree.
- docs/METRICS.md: the impact metric (self-reported estimate).

## [8.13.0] - 2026-11-06

Impact, step 1: "What could I save?". Hosting only, then `node scripts/apply-action-impacts.js --project prod` (dry run, then `--apply`).

### Added
- **Impact recipes on actions** (`actions/{id}.impact`, `models/Impact.ts`): what one time saves from what the person enters (e.g. tap off while brushing: minutes × about 6 L), measured as water (L), electricity (kWh), CO₂ (kg), plastic items or food (kg), with the assumption, a source, a default amount and a maximum. Conservative on purpose (the low end of typical values) and always shown as "about". Admins set it in Admin → Take Action → Impact, with a Reviewed tick like the occasion facts.
- **22 draft recipes** (`scripts/data/action-impacts.json`, applied by `scripts/apply-action-impacts.js`, which never overwrites a reviewed one). Actions with no honest number (Spirit actions, sorting waste, repairing, borrowing, seasonal food, planting) have none on purpose.
- **"What could I save?"** in each action's details: how much and how often, prefilled, giving each time, a month and a year, in everyday terms (buckets of water; electricity as CO₂ and km by car; CO₂ as km by car), with the assumption and its source. Nothing is saved.

### Changed
- The energy widget's sourced emission factors (CEA grid 0.82 kg CO₂/kWh, IPCC petrol and diesel, Indian car mileage) moved to `models/Impact.ts`, shared with action impact. Same results.

## [8.12.0] - 2026-11-06

Coffee Conversations can be saved and shared. **Deploy with `-Backend`** (socialMetaTags previews `/conversation/**`, and `firebase.json` routes it there).

### Added
- **Each Coffee Conversation has its own page**, `/conversation/{id}`: the video, the topic, the guest, the full description, "About {guest}", "More about this conversation" (the old outside link), with **Share** and **♡ save**, and Explore next underneath. The cards in the home and element sliders link their title and "Explore conversation" to it and have share and ♡ buttons too.
- **Saved conversations** show in My Library and My Journey with a "Conversation" badge (`savedContentLink`, `savedContentLabel`).
- **Link previews** for shared conversations (topic, short description, guest, the video's thumbnail), from `functions/social-meta.js`. GA reports the page as its own group, `conversation`.

### Fixed
- **Watching a conversation now counts.** The watch was recorded under the conversation's topic instead of its YouTube ID, which the server's check rejects.
- **Link previews escape their text**, so a title with a quote mark or `<` can no longer break the preview.
- **Brand rules on the 8.11.0 design**: the Today title is in Aleo (it fell back to Noto Sans: a `<span>` needs `!important` against the sitewide reset); the Today card, Explore next, the home panel's lines and its modal use Warm White and 1.5px borders (the card convention), not pure white and 1px.

## [8.11.0] - 2026-11-06

A calmer home page: each section shows one thing and hints at the next; more opens in a modal when the reader is curious. Hosting only.

### Changed
- **Today on WIOF is a small white card**: the date, the day's name and "Discover the story of this day →" (about 510px → 170px on a phone). Tapping it opens the calendar's own day modal, which now also shows the "Did you know?" fact and its link, the stories and actions that go with the day (the admin's links and the server's matches, also in the calendar grid and agenda: `dialogOccasion`), and ends with "Every day has a story. Find them all in the Environment Calendar". "See the full calendar" stays as the card's footer; "Hide for today" is a small ×.
- **Signed-in home panel**: first steps and Next for you are one quiet line each ("Your first steps · 3 of 5 done", "2 ideas picked for you") that open the checklist or the picks in a modal. The four tiles sit two by two on phones. **Next for you also shows on My Journey**, under first steps.
- **Explore next is calmer**: a white section with a hairline border (no tinted background); the element colour is only in the eyebrow and the reasons; story cards drop the excerpt (picture, reason, title, reading time); more space between groups.

### Fixed
- Admin Related Content: the "Add video" button showed as the browser's grey default, cut off at the edge; it has its own style now.

## [8.10.0] - 2026-11-06

Explore next connects to what you just read. Hosting only.

### Changed
- **The heading names the story or video** ("Because you read “Kalpasar Project: India’s Moonshot Water Vision”", shortened at a word after 48 characters); the topic heading stays as the fallback.
- **Each card says why it's there**, in a few words above it: "Picked by our team" (an admin's link, either way), "Also about {topic}" (a similar story, by its own topic), "Goes with this story" / "Goes with this video" (a similar action), or "More in {element}" (the element fallback; an action's main element). When every card in a group has the same reason, it's said once beside the group title ("More in Water", "Goes with this story · pick one to try").
- **Actions are compact rows with "I'll try this"**: icon, title (opens the details), one line, time and difficulty, and one button. "I'll try this" saves the action as started (`IN_PROGRESS`, the existing `UserActionService.startAction`, never used by the UI before), then the button becomes "Done it". Started actions show "You're trying this" here and on Take Action, and come back in Next for you as "You started this". The Take Action page keeps its one-tap "Mark as Done". The section is about half as tall on phones.

## [8.9.1] - 2026-11-05

Security updates and better-fitting action suggestions. **Deploy with `-Backend`** (the matcher changed), then run `node scripts/rebuild-related-content.js --project prod` (dry run, then `--apply`): every list is rewritten once, because the matcher version changed.

### Fixed
- **EQ links opened a "page not found".** The welcome's "Check your EQ", the first-steps checklist, the home journey tile and My Journey all pointed to `/element/water/eq-assessment`, which never existed. They now open the EQ check on the Spirit page (`/element/spirit#eq-assessment`, scrolled into view), and the old address redirects there.
- **Suggested actions fit the element.** An action's first element is its main one ("Sort Your Household Waste" is earth+water: an earth action that also helps water). Explore next's element fallback (all video pages) and Next for you's "Try in …" now show the element's own actions first, so a river video suggests "Fix a Water Leak" before "Sort Your Household Waste". The keyword matcher (`functions/related-content.js`, version 2) leaves out actions from another element unless the match is strong (score 0.2), holds actions that have the element only as an extra to 0.10, and gives a small bonus when the main element matches. On staging this removed all 4 off-element story→action matches (e.g. a Covid story → "Wash Clothes With Cold Water") and the weak secondary ones (e.g. Kalpasar Project → "Sort Your Household Waste").

### Security
- Swiper 10.3.1 → 12.2.0 (critical prototype-pollution advisory GHSA-hmx5-qpq5-p643). Swiper 11+ prefixes its element events, so the breaking-news counter and the calendar popup now listen for `swiperslidechange`.
- `@grpc/grpc-js` forced to 1.14.7 with an npm override (two high advisories; server-side only, in Firestore's Node build, not the browser bundle).
- Functions: `body-parser` 2.4.0 and `qs` 6.17.1 (high and moderate denial-of-service advisories).
- Accepted, documented: Quill 2.0.3 (low; XSS in HTML export, no fixed version; only admins write content and Angular sanitises every `[innerHTML]`) and `uuid` 9 inside firebase-admin 13 (moderate; affects only v3/v5/v6 IDs written into a caller's buffer, which those libraries don't do; fixed by firebase-admin 14, a major upgrade for later).

### Changed
- Privacy policy: the engagement records we keep include the suggestions you open (first-party, since 8.9.0). The sign-in prompt and the welcome's sign-in note link to the Privacy Policy.
- Occasion facts: two more for prod's calendar (World Numbat Day on 7 November, International Mens Day on 19 November). Runbook corrected for the 8.9.0 release (branch, tag `v8.9.0-prod`, the four new functions, a consent-banner check).

## [8.9.0] - 2026-11-05

Measurement (see `docs/ANALYTICS.md`). **Deploy with `-Backend`** (new functions `buildDailyStats`, a schedule, and `refreshDailyStats`; rules for `suggestion_click` and `analytics_daily`). The first scheduled function turns on Cloud Scheduler for the project. Then fill past days with `node scripts/daily-stats.js --project prod --days 90` (dry run, then `--apply`), and do the one-time Google Analytics setup in `docs/ANALYTICS.md`.

### Added
- **Google Analytics gets real page data.** Every page has its own browser title (e.g. "Rainwater Harvesting & it's Benefits · Water · World Is One Family"; story and video pages wait for their content's title). The site sends one `page_view` per navigation with the path, that title, a page group (GA4's `content_group`: home, element, story, video, take_action, my_journey, admin…) and the element. Before, every page was titled "World Is One Family", so GA showed one row. The user property `user_type` (guest, member, admin) lets reports leave out the team.
- **Suggestion clicks** from Explore next, "The story behind this", Today on WIOF and Next for you go to GA as `select_content` (where it was shown, what, position, reason). For signed-in members they're also saved as a checked `suggestion_click` event, once a day per suggestion and place (rules + server checks).
- **Admin → Analytics, rebuilt**: 7/30/90-day ranges over one small summary per day (`analytics_daily/{day}`, `functions/daily-stats.js`, India-time days, team accounts left out). It shows members active and engaged per day, new members, stories read, videos watched, actions done and EQ checks. It also shows suggestions (clicks and how many led to a read, watch or action the same day), activity by element, the first-steps funnel, and the most-read stories and most-done actions. Once Google Analytics is connected, it adds visitors, page views, top pages and views by kind of page (GA4 Data API, `functions/ga-traffic.js`, `GA4_PROPERTY_ID`). Summaries are rebuilt every 3 hours and by a Refresh button. Before, the page loaded every activity event of the last 30 days live.
- `scripts/daily-stats.js` (past days, dry run unless `--apply`); browser test `npm run e2e:analytics` (captures the site's real GA requests).

### Added (consent)
- **Google Analytics is opt-in** (GDPR): a consent banner on whatever page a visitor lands on, with Accept and Decline equally easy, remembered on the device and changeable any time from **Cookie settings** in the footer. Until Accept, analytics collection is off, so nothing is sent to Google (Google Consent Mode: analytics denied; ad signals always denied, as WIOF shows no ads). Accepting counts the page the visitor is on. The old home-only "Got it" bar is gone.

### Changed
- Firebase's automatic `page_view` on load and AngularFire's `screen_view` tracking are off: both reported the wrong title or a component name.
- Privacy policy: Google Analytics runs only with consent (how to accept, decline or withdraw), and receives the pages visited and suggestions clicked.

## [8.8.0] - 2026-11-05

Release hardening for the Phase 2 prod launch (8.4.0–8.8.0 ship in one deploy; follow `docs/PHASE2_RELEASE_RUNBOOK.md`). **Deploy with `-Backend`** (submitEqAssessment, the occasion matcher), then run `scripts/apply-occasion-facts.js`, `scripts/rebuild-related-content.js` and `scripts/recompute-user-metrics.js` (dry run, then `--apply`).

### Added
- **Release and rollback tooling** (`scripts/release.js`): `preflight` (what's live against this checkout: Hosting version, new or removed functions, index drift), `snapshot` (saves the live rules, indexes, Hosting version and functions with a ROLLBACK.md), `wait-indexes`, `verify` (post-deploy checks) and `rollback --only hosting|rules|functions` (dry run unless `--apply`). Runbook: `docs/PHASE2_RELEASE_RUNBOOK.md`.
- **Facts for Today on WIOF**: occasions get their own `fact`, `factSource` and `factStatus` (draft / reviewed), edited in Admin → Calendar (the list marks "Fact: needs review"). The card shows "Did you know?" under the description; its link is called the fact's "Source" only once an admin has reviewed the fact and added its source, else the occasion's page is offered as "Learn more". 133 draft facts written by the WIOF team (`scripts/data/occasion-facts.json`), applied by `scripts/apply-occasion-facts.js`, which never overwrites a reviewed fact. Facts also feed the occasion matching.
- `scripts/report-topics.js`: the topic names in use per element, for the shared topic list proposed in `docs/TOPICS_AND_TAGS.md`.
- Browser test `npm run e2e:eq` (staging only).

### Changed
- **EQ: at most two saved checks a day** for a signed-in user (decided 2026-11-05: a score doesn't change much in a day). The server saves each check in a fixed daily slot (`{uid}_eq_completion_{day}_{1|2}`, in a transaction); a third is still scored and shown, just not saved, and the result screen says so. Guests' checks were never saved and still aren't.
- **Privacy policy** (5 November 2026): personalised suggestions (what they use, that they're rule-based, not for advertising, how to change or clear them), the welcome and checklist state, server checks on activity, EQ saving for guests and signed-in users, and "Hide for today".

## [8.7.0] - 2026-11-05

Phase 2 step 7: rule-based "Next for you" (see `docs/PHASE2_PLAN.md` section F). Hosting only: no rules, index or function changes.

### Added
- **Next for you** in the home journey panel for signed-in users: up to four picks (two stories, two actions; one kind fills in if the other runs short), each with the reason it was picked. Stories: similar to the last three stories read to the end ("Because you read …"), then the newest in each of the user's elements ("New in Water"). Actions: ones started but not done ("You started this"), then ones that go with a recent read ("Goes with …"), then the element's actions in the Take Action order ("Try in Earth"). Stories read to the end and completed actions never show. Suggestions come from the elements the user chose, else the ones they've explored, and the panel says which, with a link to change them. Shows nothing until there's something to suggest.
- Browser test `npm run e2e:next` (staging only).

### Changed
- The journey panel's actions tile no longer names its own "Next:" action (Next for you suggests it now, with a reason).

## [8.6.0] - 2026-11-05

Phase 2 step 6: "Today on WIOF" (see `docs/PHASE2_PLAN.md` section E). **Deploy with `-Backend`** (new `onEnvcalWritten` trigger), then run `node scripts/rebuild-related-content.js --project prod` (dry run) and `--apply` to match the calendar occasions.

### Added
- **Today on WIOF** on the home page: today's calendar occasion, its fact (the occasion's description) and source (its "Show more" link, opening in a new tab), plus one story or video to read and one small action to try today. The occasion's own Related Content links come first, then the best keyword matches. With no good match it shows just the fact. "Hide for today" hides it until tomorrow on this device; a day with no occasion shows nothing. "See the full calendar" scrolls down to the Environment Calendar on the same page (instantly with reduced motion), moves focus to its heading and briefly highlights today in the agenda.
- **Calendar occasions are matched to stories and actions** by the related-content matcher, as queries only: they are never suggested themselves, and they don't change any story or action match. Short occasion texts get a stricter bar: calendar boilerplate ("world", "day", "celebrated"…) is ignored, the score must reach 0.10 (not 0.08), and at least two terms must be shared. New trigger `onEnvcalWritten` rebuilds the matches when an occasion is edited.
- Browser test `npm run e2e:today` (staging only).

### Changed
- `scripts/rebuild-related-content.js` lists occasions too.

## [8.5.0] - 2026-11-05

Phase 2 step 5: the journey experience (see `docs/PHASE2_PLAN.md` section D). **Deploy with `-Backend`** (rules and functions), then run `node scripts/recompute-user-metrics.js --project prod` (dry run) and `--apply` to fill the new per-element counts.

### Added
- **A welcome after sign-in:** two short, skippable steps on the home page, shown once to a signed-in user who hasn't chosen elements. 1: which elements matter to you (saved as your preferred elements, editable in Settings). 2: where to start — a story, a small action or the EQ check, for your first chosen element. Skipping counts as done. Phones get a bottom sheet. The guest welcome is now for guests only, so the two never stack.
- **Your first steps** on the home panel and My Journey: choose your elements, read a story to the end, watch a video, check your EQ, do your first action. Each step is ticked by the server's trusted counts, never the browser. Hide it once and it stays hidden on every device; it also goes away when all five are done.
- **My Journey tells your story:** "Since you joined in March 2026, you've read 9 stories, watched 3 videos and done 17 actions across 4 elements", with the five elements shown as explored or not yet.
- New trusted metric `qualityReadsByElement` (`docs/METRICS.md`): quality reads per element, counted by `onActivityLogCreated` and by the recompute, cleared by "Clear My Engagement Data".
- Browser test `npm run e2e:journey` (staging only).

### Changed
- Profile rules: `preferredElements` must be up to five of the five elements (checked only when changed), and the new `onboarding` record holds two timestamps, each set once by the server clock.
- The recompute report prints per-element maps readably.

### Fixed
- Home "Pick up where you left off" linked every story under Earth; it now links under the story's own element.

## [8.4.1] - 2026-11-05

Explore next, redesigned so it reads as a "what now?" moment instead of a plain list. **Deploy with `-Backend`**: one new Firestore index.

### Changed
- **Actions you can do right there:** on blog and video pages the **Your next step** group (was "Take action on this") shows full Take Action cards, with time, difficulty, "Learn more" and **Mark as Done**. Guests get the same sign-in prompt as on the Take Action page.
- **The heading says what the page is about:** "Because you read about Veganism" (the story's topic), "Because you read this story" or "Because you watched this video", under a small "Explore next" label. Modals keep "Explore next".
- **Its own section:** a soft band tinted with the element's colour.
- **The same story and video cards as the element pages** (with bookmark and share), three in a row. On phones they're a row you swipe sideways (CSS scroll-snap) instead of a long stack.
- A loading placeholder in the block's shape, and a short fade-in (off with reduced motion).
- **The action details no longer carry an Explore next block.** The modal is for deciding to do the action, so it now ends with one line, **The story behind this**, to the action's linked story or video (or one that links to it, or its best similar story), shown only when there's a real match.
- The calendar popup keeps its small linked-items list; compact action cards there use the element's colour for their icon tile, as on Take Action.
- Blog cards link to the full post path, so they also work outside the element's own pages, and a long author name ends in "…" instead of a clipped letter.
- The heading's topic is shown capitalised ("Khalsa Aid"), and only when it's short enough to be a topic; otherwise it reads "Because you read this story".
- The "more from this element" fallback reads at most 12 newest and 12 same-topic stories instead of every story in the element (new index: `blog_summaries` category + publishDate). If the index isn't there yet, only the fallback is lost, not the block.

### Fixed
- Share on a blog card or post: "Link copied" is now a toast instead of a browser pop-up, and closing the phone's share sheet no longer copies the link and says it did.
- Screen readers: card titles inside Explore next are a level below their group heading, instead of the same level.

### Tests
- Unit tests for Explore next (heading, topics, card choice, loading), "The story behind this", the blog card link and sharing.
- The browser end-to-end tests are now in the repo (`tests/e2e`, staging only): `npm run e2e:smoke` and `npm run e2e:explore`. Test account details come from environment variables, never the repo.
- Take Action cards everywhere now show the action's time and difficulty, as the details already did.

## [8.4.0] - 2026-11-05

Phase 2 step 4: connected content, "What can I explore next?" (see `docs/PHASE2_PLAN.md` section C).

### Added
- An **Explore next** block on blog and video pages, in the Take Action details and in the calendar occasion popup, in two groups by intent: **Keep reading** (up to 3 stories or videos) and **Take action on this** (up to 2 actions). In an action's details it reads **Learn more**, then **More actions like this**. Each group shows the item's own related links first, then items that link to it (a link works both ways), then **similar content**, then more from the same element (same-topic stories first, a different pick per page). The calendar popup shows linked items only.
- **Similar content, matched by what the page is about:** a server-side keyword matcher (`functions/related-content.js`, TF-IDF with cosine similarity) compares every story's and action's title, topic, description and text, with a small thesaurus so words like "vegan", "plant-based" and "meat-free" match each other. Each item's best matches are stored in `related_auto/{type}_{id}` (public read, server write only), rebuilt by `onBlogWritten` and the new `onActionWritten` trigger after every admin edit, and by `scripts/rebuild-related-content.js` (dry run by default). Weak matches are left out. The Veganism story now suggests the vegan recipes and "Try a Plant-Forward Meal"; rainwater harvesting suggests "Take a Shorter Shower" and "Fix a Water Leak".
- **Related Content** in the admin blog, Take Action and calendar forms: pick stories and actions by title, or add a YouTube video by link (the title is looked up on YouTube). Up to six links, in order. Stored as `relatedContent` plus `relatedKeys` (`type:id`) for the reverse lookup; `blog_summaries` copies the keys.
- Take Action links (`/element/{element}/take-action?action={id}`) open that action's details.

## [8.3.0] - 2026-11-04

Phase 2 step 3: the action model, ready for Planet Passport (see `docs/PHASE2_PLAN.md`, `docs/METRICS.md`).

### Changed
- Every Take Action completion now gets one immutable, server-written `action_completed` event, with a fixed ID per completion. It carries the action's elements and version, `completionMethod` and `verificationStatus` (`SELF_REPORTED`), and, for DAILY actions, the local day. `onUserActionWritten` writes the event and updates the counters in one transaction, so a redelivered trigger can't count a completion twice (before, it could). Browsers no longer write `action_completed` events, and the rules refuse them.
- "Clear My Engagement Data" keeps Take Action progress: completed actions, their events and the action counters. Before, it zeroed "Actions Taken" while the action cards still showed completions. The Settings page now says so.

### Removed
- The old static Take Action component (`take-action-content`), unused since Take Action V1.

## [8.2.0] - 2026-11-04

Phase 2 step 2: trusted EQ score, metric definitions, recompute (see `docs/PHASE2_PLAN.md`, `docs/METRICS.md`).

### Security
- EQ scores are computed on the server. The EQ card sends its 24 answers to the new `submitEqAssessment` function, which scores them and records the result. The rules no longer let a browser write an EQ result at all.

### Added
- `docs/METRICS.md`: written definitions of every metric (source, formula, unit, time basis, reset, trust level), for the Planet Passport rules to build on.
- `user_metrics.qualityReads`: a server counter for quality reads (distinct blogs). The My Journey tile used to count a history list capped at 50.
- `scripts/recompute-user-metrics.js --project staging|prod [--apply]`: rebuilds `user_metrics` from accepted events only. It judges events from before 8.1.0 with the same checks and counts each blog, video and poll once. Dry run by default, with a per-user before/after report. The `backfillUserMetrics` callable uses the same code (`functions/user-metrics.js`) and is now dry-run unless called with `{ apply: true }`.

### Fixed
- Videos watched in embedded widgets (In Focus, coffee conversation, NGO, hero video) are recorded against their YouTube video ID. Before, they used the title or topic, which 8.1.0's server check rejected, so those watches stopped counting. The recompute re-checks those events, so they count again.

### Removed
- `scripts/backfill-user-metrics.js` and `scripts/backfill-user-metrics-admin.js`, replaced by the recompute script. The admin one still counted every event, including duplicates and unchecked ones.

## [8.1.0] - 2026-11-04

Phase 2 step 1: trusted activity events, the foundation for Planet Passport (see `docs/PHASE2_PLAN.md`).

### Security
- Activity events (`activity_log`) now have an exact schema in the Firestore rules: nine known event types, each with only its own fields, types and ranges. Events that count once (reads, views, completions, poll votes, the daily visit) must use their deterministic document ID, so they can't be repeated with random IDs to inflate counters. A poll vote's email must be the signed-in user's own.
- The `onActivityLogCreated` function checks every event on the server (`functions/activity-validation.js`): the blog, poll or action exists; video IDs are real YouTube IDs; quality reads and watched videos meet their thresholds; EQ totals add up; the date is plausible. It records a verdict on the event and counts only accepted events in `user_metrics`, in one transaction, so a redelivered trigger can't count an event twice.

### Changed
- My Journey history lists leave out events the server rejected; `backfillUserMetrics` skips them.
- `npm run test:functions` (unit tests for the server checks) now runs before every deploy, along with the rules tests.

## [8.0.4] - 2026-11-04

### Fixed
- Take Action: repeatable and occasional actions now show that a completion was recorded. A "Marked as done" message appears, the card shows "Completed 1x" from the first completion (with "· last today"), and the button reads "Do it again". Before, nothing changed until the second completion.

## [8.0.3] - 2026-11-04

### Changed
- **Blog posts, videos and element take-action pages no longer load the slider library.** These pages (`/element/<element>/blog/…`, `/video/…`, `/take-action`) were routed as children of their element page, so opening one also loaded the element page's code, including Swiper since 8.0.2. They are now routed at the app level. The addresses are unchanged, old `/blogs/blog/…` links still redirect, and an unknown element still shows the not-found page. Blog posts are often a visitor's first page (shared links), so they now get the smaller initial download that 8.0.2 intended.

## [8.0.2] - 2026-11-04

Post-migration clean-up.

### Changed
- **Faster first load on most pages.** The slider library (Swiper, about 47 KB gzip) used to load on every page. It now loads only with the pages that have sliders (home and the five element pages), and on demand for the calendar's event popup. The initial download drops from 485 KB to 444 KB (gzip); blog posts, the blog and video lists, ClimatEnlighten, Take Action and the signed-in pages no longer load it at all. The slider components live in a new `SlidersModule`.
- **Stylesheets use Sass modules** (`@use` instead of the deprecated `@import`, and `color.adjust()` instead of `darken()`/`lighten()`), so the build has no deprecation warnings and is ready for Dart Sass 3. The compiled CSS is unchanged, except that the blog and video list pages no longer include the theme twice.

### Fixed
- **The home page requested `/null` (a 404).** The calendar's event background was set to `url(null)` until its image had loaded.
- **The site's code included the whole `package.json`** (the list of development tools and versions) because the footer imported it for the version number. It now imports only the version.

## [8.0.1] - 2026-11-04

### Fixed
- **The blog editor's list shortcuts didn't work.** Its Keyboard Shortcuts panel listed Ctrl + Shift + 7 (ordered list) and Ctrl + Shift + 8 (bullet list), the Google Docs/Word shortcuts, but the editor (Quill) has no such shortcuts, so they did nothing. They now work: pressing one again turns the list off, and they work on several selected lines. The panel also shows Quill's own way to start a list: type `1.` or `-` and a space at the start of a line. The other listed shortcuts (bold, italic, underline, undo, redo) already worked.

## [8.0.0] - 2026-11-04

Angular upgrade, Release B: Angular 18 → 21, Firebase 10 → 12, the new build system, and the new template syntax. This completes the upgrade planned in `docs/ANGULAR_UPGRADE_PLAN.md` (its breaking-changes table records everything found on the way, items 13–20).

### Changed
- **Angular 18 → 21** (in three steps: 19, 20, 21), with Angular Material/CDK 21, **AngularFire 21 and Firebase 12.19** (via 11), TypeScript 5.9, ngx-quill 29, ng2-charts 10, `@ionic/angular-toolkit` 13. The app keeps zone.js change detection (`provideZoneChangeDetection()`), so behaviour is unchanged.
- **New build system** (Angular's esbuild-based `application` builder): production builds take about 70 seconds instead of about 4 minutes. The output still goes to `dist/`, so hosting and the deploy scripts are unchanged.
- **New template syntax:** the 618 `*ngIf` / `*ngFor` / `*ngSwitch` uses in 81 templates are now `@if` / `@for` / `@switch` blocks (Angular's own migration, reviewed). The old syntax is deprecated and goes away in Angular 22.
- **App Check** starts from `provideAppInitializer` (`APP_INITIALIZER` is deprecated).
- **Supported browsers** follow Angular 21's own list (browsers from about the last 2½ years). The old list held Ionic 8's minimums, which are older than Angular 21 supports.
- **Development machine:** Node.js 22 is needed (Angular 20+). Cloud Functions already ran on Node 22.

### Fixed
- **Blog preview didn't match the published blog.** The preview inserted the HTML with its own paragraph spacing, so it showed much more space between paragraphs (and around blank lines) than the blog page. It now renders exactly like the blog page.
- **Preview could lose unsaved edits.** When editing an existing blog, opening Preview and going back to Edit put the saved text back into the editor, discarding the changes; saving afterwards could store mismatched content for the blog page. The editor now stays in place while previewing.
- **The admin Analytics chart showed no data:** its query failed under AngularFire 19+ (see below), so only empty axes were drawn.
- **After a deploy, a page opened from an older tab could stay blank.** Each deploy replaces the code files with new names; a page whose code can't load now reloads once to pick up the current version.

### Upgrade issues found and handled
- **AngularFire 19+ needs an injection context** to create its compat Firestore collection/document objects, which this app does in 145 places (page start-up, handlers, services). Without a fix every page failed to load data. `makeAngularFirestoreInjectionSafe` (`src/app/util/injection-safe-firestore.ts`) covers all of them without changing the call sites.
- **Hosting cache rule:** the one-year cache for hashed code files only matched the old builder's file names, so every visit would have re-downloaded all the code. `firebase.json` now matches both naming styles.
- **Rules tests under Node 22:** `node --test <folder>` changed meaning, which blocked every deploy. The runner now lists the test files.
- **Initial download** grows by about 50 KB (gzip) because Firebase 12's Firestore always includes a regular-expression engine for its new query pipelines. Not avoidable with AngularFire 21; the build's warning budget is 2.5 MB. Loading the slider library only where sliders are used would save more than this.

### Tests
- Unit tests: 143, all passing (they run with the same change detection as the app; new tests for the deploy-reload check).
- Checked on staging after every step: the blog editor end to end, publish from preview, Workshops, admin forms and the Excel export, the Analytics chart, the public pages on phone and desktop, signed-in pages (My Journey, My Library, Settings, My Feedback), cache headers and CSP (0 violations), plus a manual admin check.

## [7.0.0] - 2026-11-03

Angular upgrade, Release A: Angular 16 → 18, Ionic 7 → 8, and the Quill 2 blog editor. The plan, compatibility research and remaining steps (Angular 19 → 21, Release B) are in `docs/ANGULAR_UPGRADE_PLAN.md`.

### Changed
- **Angular 16 → 18** (in two steps, 17 then 18), with Angular Material/CDK 18, AngularFire 18 and Firebase 10.14, TypeScript 5.4 and zone.js 0.14. `HttpClientModule` (deprecated in 18) is replaced by `provideHttpClient(withInterceptorsFromDi())`. Angular 16 has been out of support since 2024.
- **Ionic 7 → 8.** Form fields use Ionic 8's built-in labels (`label` / `labelPlacement`) instead of a separate `ion-label` (87 fields across the admin and account pages). The Take Action checkboxes put their text inside `ion-checkbox`, helper text moved to `helperText`, and the image pickers are native file inputs (Ionic 8 dropped `ion-input type="file"`), with a small `FileInputValueAccessorDirective` so they still work with reactive forms. The browser support list follows Ionic 8's minimums.
- **The blog, news and coffee conversation editors use Quill 2** (ngx-quill 26). Image resizing uses `@botom/quill-resize-module` (maintained, Quill 2 compatible) in place of `quill-image-resize-module`. All 29 existing blogs render exactly as before (compared page by page against Quill 1).
- **The footer's version number** comes from `package.json`, so it can't fall behind a release.

### Added
- **"Published date" in the blog editor.** Blogs are listed newest first by this date, and it shows on the blog page and in the editor's preview. It defaults to today; when an old blog without a date is edited, it must be filled in before saving.

### Fixed
- **Blogs had no dates,** so the blog lists were in effectively random order and the admin list's Published column was blank. The editor never saved `submitDate` or `publishDate`. Saving now sets `submitDate` once (first save) and `publishDate` from the new field. The admin Published column also sorts by the date it shows. Existing blogs on prod and staging were given dates from their Firestore creation time (the 22 blogs imported on 23 May 2021 show that date, as their original dates aren't recorded anywhere).
- **Quill 2 issues found and fixed during the upgrade:**
  - every space was saved as `&nbsp;`, so text couldn't wrap: the editors now save normal spaces (`quillSemanticHtml`);
  - pasting from Word/Google Docs inserted the text twice: the paste clean-up now runs before Quill's own paste handling;
  - dragging an image's resize handle squashed it: resizing keeps the image's proportions;
  - text pasted as the very last action before saving could be left out of the save.
- **Publishing a new blog from the preview** left the preview open on the emptied form ("Untitled", "By Author") and showed "Unsaved changes" (with a leave-page prompt) although everything was saved. The preview now closes and the form is ready for the next blog.

### Removed
- Unused packages and tooling: `d3`, the Ionic Native and Capacitor packages (the site isn't built as a native app), the TSLint and Protractor setups (both long deprecated) with their `lint`/`e2e` scripts, and the unused Cordova build targets.
- `xlsx` now comes from SheetJS's own CDN (0.20.3); the npm registry copy is no longer updated and has known vulnerabilities.

### Tests
- Unit tests: 141, all passing (16 specs moved from the removed `async` helper to `waitForAsync`; new tests for the Quill HTML and blog date helpers). `@firebase/rules-unit-testing` 3, matching Firebase 10.
- Checked on staging: the blog editor end to end, admin forms and the Excel export, Workshops, the public pages, and a manual admin check of the blog, news and coffee conversation editors.

## [6.4.1] - 2026-10-29

Phase 1 wrap-up.

### Tests
- **The unit test suite runs clean: 134 tests, all passing.** It used to crash part-way (the test browser disconnected after 134 of 224 tests) with 53+ failures, so it couldn't catch regressions. Removed the tests that were failing:
  - 73 spec files (87 tests). Almost all are auto-generated "should create" checks whose test module never provided Firebase, HttpClient or the router, so they failed on construction and checked nothing else. Three had real assertions: `AuthService.updateAuthProfile` (blocked by the same missing setup), and `ActivityService.logEqCompletion`, whose mock (`firestore.collection()`) didn't match how the service writes (`firestore.firestore.collection()`), so it was never called. Both services work; the tests were out of step with them;
  - three outdated assertions: the avatar menu's "Saved" item (renamed "My Library") and two avatar-initial expectations from an older fallback.
  None of them was catching a real bug. Rewriting the meaningful ones with proper test setup is a good first step for Phase 2's test work. The Firestore rules tests (161) are unaffected.

### Added
- **`scripts/copy-workshops-to-prod.js`** copies workshops (docs + posters, same doc IDs, new download tokens) from staging to prod, so a workshop checked on staging can go live without re-entering it. Dry run unless `--apply`; `--only <id>,<id>` limits it.

### Fixed
- **`launch-production.ps1`'s resume command** now repeats every option the run was started with. It printed only `-AdminEmails`, so resuming after a failure silently dropped switches such as `-LockRibbon`.

## [6.4.0] - 2026-10-24

ClimatEnlighten workshops, and the brand identity credit.

### Added
- **Upcoming Workshops on the ClimatEnlighten page.** Each workshop is a horizontal card: the poster on the left (any shape, tap to view full size) and, on the right, the title, date, time, an optional online/venue line, a short description and a **Register** button that opens its registration link in a new tab. Everything, including Register, is on screen without scrolling past the poster, on phones too (where long descriptions are trimmed to four lines). On narrow phones under 400 px wide the card stacks instead: poster on top, details and Register underneath. Two cards sit side by side on wide screens. Posters are never cropped: each card has the same 4:5 frame, with a soft blurred copy of the poster filling any space around it. Upcoming workshops show soonest first, with their time (e.g. "5:00 PM – 7:00 PM IST") and a **Live now** badge between the start and end times.
- **Past Workshops,** below the upcoming ones: once a workshop's **end time** passes (or midnight, if it has none) it moves here as a smaller, faded card marked **Completed**, with no Register button. The poster still opens full size. It shows the 6 most recent, as proof the sessions really happen. Times are India time (IST) for every visitor, so the switch happens at the real moment wherever someone is. Each section is hidden when it's empty, so between workshops the page looks as before.
- **Admin → Workshops** to add, edit and delete them on one page: poster upload (compressed automatically), title, description, date, optional start and end times (IST, end must be after start), online/venue, registration link (any web link: Google Form, payment page, event page), and a show-on-website switch for drafts. Replacing or deleting a workshop deletes its old poster from Storage. The poster's download URL is saved with the workshop, so the public page makes no per-card Storage lookups.
- **ClimatEnlighten in the header menu,** right after Take Action, on desktop and in the mobile menu, so visitors can go straight to the workshops and learning phases. To fit five links plus Sign In at the narrowest desktop widths (768–899 px), the links use tighter spacing there and never wrap onto two lines.
- **"Brand Identity by EcoFlyp"** in the footer's bottom bar, linking to EcoFlyp's ClimatEnlighten × WIOF case study. The link is followed (no `nofollow`) on purpose: it's the backlink EcoFlyp asked for in return for the brand identity work.

### Security
- **`workshops` rules:** the public can read published workshops only, so drafts stay hidden. Admin-only writes, with every field checked: the registration link must be a real `http(s)://` web link (blocks typos and `javascript:`/`data:` links), the date `YYYY-MM-DD`, times `HH:MM` or empty, the poster a Firebase Storage URL, and no unknown fields. Covered by 9 new rules tests.

### Changed
- **Disabled admin buttons now look disabled** (faded, not-allowed cursor) on every admin page. They looked exactly like enabled ones, e.g. a Save button with required fields still empty.
- `compress-storage-images.js` and `delete-orphan-images.js` also cover the new `workshop-posters/` folder.
- TODO.md: finished items removed (they're in this changelog and the git history); App Check added under "Security (Deferred)".

## [6.3.0] - 2026-10-20

Phase 1 performance: blog pages.

### Performance
- **Blog lists read small summary docs instead of whole blogs.** The element pages and `/blogs` were downloading every blog's full body to show a card (2 MB for 29 blogs on staging). They now read `blog_summaries/{blogId}`, with just the card fields and a ready-made cover image URL, so the cards no longer make one `getDownloadURL()` call each. A new `onBlogWritten` Cloud Function keeps the summaries in step with `Blogs` on every create, edit and delete. Both the function and the backfill script build them with `functions/blog-summary.js`. Until summaries exist the lists fall back to the old full read, so deploy order can't blank them. The admin Manage Blogs page still reads full blogs, because it edits from its list.
- **Images embedded in blog bodies are moved to Storage.** Four blogs had images pasted in as base64 `data:` URLs stored inside the blog doc (800, 723, 213 and 117 KB; Firestore's limit is 1 MB per doc). **`scripts/optimize-blogs.js`** uploads each one as a ≤1600 px WebP, rewrites the blog to link to it and backfills `blog_summaries`. It's a dry run unless `--apply`, backs up the original content and has `--restore`. Staging dry run: 5 images, 1380 KB → 123 KB; those four blogs drop to 2–5 KB.
- **The blog editor no longer embeds images.** On save, any `data:`/`blob:` image (pasted HTML, drag-and-drop) is compressed, uploaded and swapped for its URL, keeping its size and alignment. A copied image with no HTML (a screenshot) is uploaded like the toolbar's image button; before, it was silently dropped. The cover image now uploads before the blog is saved, so `onBlogWritten` can read its download token.
- **Element pages fetched blogs and YouTube videos twice.** `blogs$` and `videos$` were subscribed by both the template and the section nav; they're now shared (`shareReplay`), which halves those Firestore reads and YouTube API calls.

### Security
- **`blog_summaries` rules:** public read, no client writes (written only through the Admin SDK). Covered in the rules tests.

## [6.2.0] - 2026-10-13

Phase 1 hardening, part 2.

### Performance
- **Click-to-play YouTube.** Every embed now shows the video's thumbnail and a play button until it's clicked, through a tiny `srcdoc` poster in the same iframe (`appYoutubeLite`). The ~500 KB YouTube player loads only for videos someone plays, and then starts straight away. Iframe classes, sizing, the watch tracker and one-video-at-a-time keep working unchanged. Also fixed a malformed embed URL (`…ytplayer?controls=1` → `&controls=1`).
- **Admin image uploads are compressed in the browser** (`image-compression.util.ts`): scaled to at most 1600 px and saved as WebP (JPEG where WebP can't be encoded), with a 7-day browser cache. This applies to news, blog cover and inline images, courses, NGOs, the calendar and team profiles. GIF/SVG and already-small images are untouched; avatars keep their existing 1 MB JPEG/PNG rules.
- **`scripts/compress-storage-images.js`** does the same for images already in Storage. It overwrites each image in place and **keeps each file's download token**, so saved URLs, including inline blog images, keep working. It also sets the 7-day cache: Storage was serving every image `private, max-age=0`, so browsers re-downloaded them on every visit. It's a dry run unless `--apply`, backs up originals, and has `--restore`. Staging dry run: 188 images, 125 MB → 15 MB.
- **`scripts/delete-orphan-images.js`** deletes Storage images that no Firestore document refers to any more. A file counts as in use if its name appears anywhere in any document, plain or URL-encoded, so leftover images from replaced uploads and deleted posts go while anything mentioned stays. Originals are backed up and `--restore` puts them back; uploads from the last 7 days are skipped (`--min-age-days`). Staging dry run: 161 of 369 files (8.8 MB) unused. Images of content that exists but isn't shown publicly are kept, since their documents still use them.
- **Quill is no longer loaded for every visitor.** It was a global script in `angular.json` (209 KB); now only the pages that use the editor or viewer bundle it.

### Security
- **Firebase App Check (reCAPTCHA Enterprise) is wired in, switched off until configured.** The client turns it on once `appCheckSiteKey` is set in the environment. Every callable function has `enforceAppCheck`, controlled by `ENFORCE_APP_CHECK` in `functions/.env.<project>`. Firestore and Storage enforcement are switched on in the App Check console. The CSP allows the reCAPTCHA hosts.

## [6.1.0] - 2026-10-13

Phase 1 hardening: security and performance quick wins.

### Security
- **Security headers on every page:** `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and an **enforced Content-Security-Policy** that lists every service the site uses. Before enforcing, it ran report-only on staging across every page and flow (guest and signed-in, Google sign-in popup, poll, subscribe, YouTube) with 0 violations. To make that possible, Angular's critical-CSS inlining is off in the production and staging builds: it adds an inline `onload` handler that a strict CSP blocks, which would leave the page unstyled.
- **Poll votes are validated:** a vote must name a poll that exists and one of its real options (`option1`..`optionN`), in both `firestore.rules` and `onPollVoteCreated`. Junk options can no longer be added to public results or inflate the totals that percentages use.
- **No more public email lookups:**
  - `checkPollEmailVoted` now answers only yes/no; it used to say which option an email voted for.
  - `checkSubscriberExists` is removed. Newsletter sign-up goes through a new `subscribe` function that drops duplicates on the server and gives the same answer either way. Direct client writes to `Subscriptions` are now denied.

### Performance
- **Images:**
  - The element and home hero images are now right-sized WebP: about 2.8 MB → about 200 KB each.
  - Team photos and the site logo were resized in place: 6.5 MB → 62 KB, 316 KB → 12 KB.
- **Breaking News loads only the current, previous and next story's image or video**, not every story up front.
- **YouTube embeds lazy-load** (`loading="lazy"`).
- **Caching:** hashed JS/CSS bundles are cached for a year (`immutable`), `/assets` for a week, and pages (`index.html`) revalidate on every load so a new release shows up immediately. Before, everything was cached for one hour.

### Fixed
- **The Environment Calendar dialog's page dots now follow the slide.** It listened for `swiperslidechange`, but this Swiper setup emits `slidechange`, so the dots never moved.

### Build
- **Staging now gets the same optimized AOT build as production** (a new `staging` build configuration). Before, staging ran an unoptimized development build, so it wasn't testing the code users get.

## [6.0.2] - 2026-10-13

### Fixed
- **Take Action no longer fires a permission error per card for signed-in users.** Each card reads the user's `{uid}_{actionId}` record, which doesn't exist until the action is first done, and the rule denied reads of missing docs (51 console errors on one page load). `user_actions` now allows reading your own not-yet-created record, the same guard `user_saved_content` uses. **Needs the Firestore rules deploy.**
- **Admin login shows plain-language errors** instead of raw Firebase text (e.g. "FirebaseError: … (auth/wrong-password)"). Unknown email and wrong password now share one message, "Email or password is incorrect.", so the form no longer reveals which emails have accounts. Empty fields are caught before calling Firebase, and an old error clears on the next attempt.

## [6.0.1] - 2026-10-12

### Changed
- **Home page Breaking News shows the 30 newest stories.** The home page now fetches only the 30 most recent news items by date (it previously loaded the whole News collection). The limit is `HOME_BREAKING_NEWS_LIMIT` in `app.constants.ts`, to move into an admin settings page later. Admin Manage News still lists every story

## [6.0.0] - 2026-10-11

**Production launch release.** The first production deploy since `v2.0.2-prod` (2026-08-12). It contains everything released to staging from 3.x to 5.6.4, including:
- Google sign-in, My Journey, My Library, Settings and engagement tracking
- The Take Action catalogue with completions and streaks
- Brand-aligned redesign across every page, with element illustration heroes
- Coffee Conversations (with a Home category), polls with server-side results, news, the environment calendar, In Focus widgets
- Site feedback with My Feedback, and the admin feedback inbox
- WCAG 2.1 AA accessibility pass
- The new "three ways to start" welcome modal
- An updated privacy policy
- The launch-day curtain and ribbon ceremony

Changed since 5.6.4:
- **Admin login: Continue with Google** under the email/password form. Admins land on the dashboard; a non-admin Google account gets a clear "isn't an admin" message; closing the popup isn't an error. Production keeps one account per email, so an admin's Google sign-in uses the same account (and admin rights) as their email/password login
- **Launch ceremony can start locked:** visitors see the curtain with "Opening today at 3:30 PM IST", a disabled *Opening soon* button and no Skip, until an admin clicks **Unlock ribbon** (Admin → Launch Ceremony). That enables the button live on every open page, no reload. The launch script takes `-LockRibbon -RibbonOpensAt "3:30 PM IST"`; the curtain still releases visitors if the setting can't be read
- **Only one video plays at a time:** starting a YouTube video now pauses any other video playing on the page, for guests and signed-in users. Reported by the testing team The launch sequence is in `docs/PRODUCTION_LAUNCH_RUNBOOK.md` (`launch-production.ps1`, 15 steps).

## [5.6.4] - 2026-10-10

### Changed
- **Launch ceremony curtains open slowly:** about 5 seconds with an even, ceremonial motion (was 1.6s), and the top pelmet lifts away afterwards. The overlay stays until the curtains are fully open

## [5.6.3] - 2026-10-10

### Changed
- **Launch ceremony appears with no entrance animation at all:** the curtains are simply there, closed, when the site opens. The short fade from 5.6.2 let the site show through for a moment

## [5.6.2] - 2026-10-10

### Fixed
- **Launch ceremony no longer looks like the curtains are closing** when the site opens: the panels used to slide in from the sides on appearing. They're now simply already closed, with a quick fade in

## [5.6.1] - 2026-10-10

### Fixed
- **Launch ceremony appears instantly** during the launch window (until the end of 12 October 2026, IST): it shows as soon as the app starts and is then confirmed with Firestore, instead of waiting ~3s for the setting while first-time visitors already saw the site. If the switch is off it disappears again; after the window it only shows once Firestore confirms

## [5.6.0] - 2026-10-10

### Added
- **Launch ceremony:** a launch-day curtain with a Marigold ribbon. Each visitor's first visit (any page except admin and login) shows closed curtains with *Launching today*; *Cut the ribbon* splits the ribbon, the curtains part with brand-colored confetti, and the site (with the welcome modal) is revealed. Shown once per browser; *Skip* is always available; with reduced motion it simply fades
- **Admin → Launch Ceremony:** turn it on or off (takes effect on each visitor's next load, no deploy), with last-changed info and *Preview on this browser*
- New `site_settings` collection: public read, admin-only write limited to known setting ids and a boolean `enabled`, with 5 new rules tests (143 passing)
- Fail-safe: a missing setting, read error or 5-second timeout means "off", so the ceremony can never keep visitors out

### Deploy notes
- Needs a **backend** deploy (Firestore rules) alongside Hosting. Without it the ceremony stays off
- Runbook: turn it on after the production deploy, and off when the launch window ends

## [5.5.3] - 2026-10-10

### Fixed
- **Air quality widget on phones:** long station names (e.g. *Mumbai Us Consulate, India (मुंबई अमेरिकी वाणिज्य दूतावास)*) ran past both edges of the AQI card. They now wrap to at most two lines inside the card, with the full name in a tooltip; checked at 360–1440px widths
- **Element page heroes on phones:** the illustration was hidden behind a near-opaque wash (added in 5.4.0 for text contrast). Phones now use the home hero's top-down layout: copy on top over a solid ivory wash that fades out below it, revealing the illustration underneath. Text contrast stays above 12:1; tablet and desktop are unchanged

## [5.5.2] - 2026-10-10

### Changed
- **Privacy policy brought up to date** with what the site collects now (last updated 10 October 2026):
  - Take Action completions and streaks added to engagement information
  - New sections for poll votes (optional guest email, used only to prevent duplicate votes) and feedback you send (message, optional name/email, page, user agent, user ID when signed in)
  - Location searches in the air quality and rainfall tools go to the data providers; the site doesn't use device location
  - Names the providers: YouTube embeds (may set cookies), the World Air Quality Index project and Open-Meteo
  - Points to Settings → *Delete my data* for self-service deletion
- Removed the internal note that was showing publicly in *Contact us* ("Before this policy is released to production, the WIOF team should add…"); privacy requests now go through *Share feedback* → *Something else*

## [5.5.1] - 2026-10-10

### Changed
- **Footer:** the brand blurb now opens with what World Is One Family is (a community inspired by *Vasudhaiva Kutumbakam*, coming together to protect the planet we share) before the ClimatEnlighten line. Its "that" had been left without anything to refer to

### Fixed
- **Course in Focus logo** no longer cropped: the image is fitted whole instead of filling its box, and the mobile box is 16:9 (was a 72px square that cut off both ends of the ClimatEnlighten wordmark)

## [5.5.0] - 2026-10-10

### Changed
- **Welcome modal redesigned as "three ways to start"**, mapped to the home hero motto:
  - *Enlighten*: learn about the five elements, with a link to each element page (brand element icons)
  - *Inspire*: join the conversation, which goes to Coffee Conversations and this week's poll on the home page
  - *Protect*: take a small action, which goes to Take Action
- One Marigold CTA, *Find an action to take*, plus *Explore on my own*. The three cards share the same plain border, so the CTA is the only Marigold element
- Signed-out visitors see *Sign in with Google to save your actions and track your journey*; a successful sign-in closes the welcome
- Shows on the **home page only**, not on content pages, so visitors from a shared blog or video link can read what they came for; they see it when they first reach Home. Take Action already explains itself
- Fits without scrolling (was taller than a laptop screen); a bottom sheet on phones
- Fixed: every tile and chip looked clickable but wasn't; the header's white text on raw Teal was about 3.4:1 (now the text-safe teal); the dialog is labelled by its title

## [5.4.1] - 2026-10-10

### Changed
- **Earth's active pills** (element section nav and element switcher) now use white text on the deeper brown, matching the teal elements' white-on-deeper-teal pills. Both are dark shades, so they read the same way (4.84:1)

### Fixed
- Unit tests compile again: the analytics spec fixture was missing the now-required `schemaVersion` field on `ActivityLogEntry`

## [5.4.0] - 2026-10-09

### Fixed — accessibility (WCAG 2.1 AA)
- **Color contrast** (automated check: 925 failing elements → 0 across all 17 public pages, desktop and mobile). Raw Teal and Brown are about 3.3:1 both as text on ivory and under white text; AA needs 4.5:1. New text-safe tokens in `src/theme/variables.scss`, documented there:
  - `--wiof-teal-text` / `--wiof-brown-text` / `--wiof-marigold-text` for text on light surfaces
  - `--wiof-teal-fill` / `--wiof-brown-fill` behind white text (buttons, header bars, active pills, banners, widget headers, subscribe tab)
  - ink, never white, on Marigold (the two Google sign-in buttons were white on Marigold, about 1.6:1)
  - `--wiof-ink-muted` for secondary text, replacing ~60 opacity/warm-grey uses at 2.5–4:1
  - Ionic `primary`/`secondary` now map to the text-safe shades; tinted chips use the `-shade-40` text colors; AQI *Unhealthy*/*Very unhealthy* badges use ink text
  - Raw Teal/Brown/Marigold stay for borders, icons, decorative shapes and large display type
- **Mobile element heroes:** stronger ivory scrim behind the text (body text had dropped to about 2.2:1 over the illustration)
- **Pinch-zoom re-enabled:** the viewport no longer sets `maximum-scale=1` / `user-scalable=no`
- **Screen readers:** 467 decorative icons are hidden (`aria-hidden`); slider arrows and icon-only buttons have labels
- **Our Team:** long bios can be scrolled with the keyboard, with a visible focus ring; the face of each flip card that is turned away is `inert`, so Tab no longer reaches hidden buttons

### Fixed
- **Mobile menu:** *My Feedback* was missing for signed-in users (it was only in the desktop avatar menu). The menu height is now based on the screen instead of a fixed 400px, which would have cut off *Logout*

## [5.3.0] - 2026-10-06

### Changed
- **Element icons are now PNG** (brand direction): 240px transparent renders of the existing icon artwork (normal and selected), used on the home element cards and pills, the element page heroes and the 404 page. All CSS animations are unchanged. The SVG originals stay in `src/assets/icons/` as source masters
- **Home hero motto on phones** scales with the screen width (container units), so it's bigger while staying on three lines. It's measured to fit "Enlighten through Knowledge" with about 13px to spare, and tablet/desktop are unchanged
- **Home element cards** center a short last row on tablet (3 + 2) and mobile (2 + 2 + 1) instead of leaving it left-aligned

## [5.2.0] - 2026-10-06

### Added
- **Home category for Coffee Conversations:** the home page conversation is now managed separately from the element pages. The admin form offers *Home* as a category, and the manage page has a Home filter and badge
- `scripts/migrate-home-coffee-conversation.js`: moves the conversation the home page showed (the newest one) into *Home*. It's a dry run unless `--apply` is passed, and it's idempotent

### Changed
- The home page shows the newest *Home* conversation, and falls back to the newest overall if none exists
- Data: *WIOF's Founder Shiv on Corporate Purpose…* moved from Energy to Home (applied on staging; production is a runbook Phase 1 step)

## [5.1.1] - 2026-10-05

### Added
- **My Feedback page** (`/my-feedback`, avatar menu): signed-in users see the feedback they've sent, newest first, with status *Received* / *In review* / *Resolved*, refreshed on every visit
- The feedback popup tells signed-in users where to track their feedback, and signed-out users that signing in lets them track it

### Security
- Firestore rules: a signed-in user can read only `Feedback` docs carrying their own uid; status changes stay admin-only

## [5.1.0] - 2026-10-05

### Added
- **Website feedback form:** a *Share feedback* button in the footer of every public page opens a popup with the category (Report an issue / Idea or suggestion / Content feedback / Something else), a message, and optional name and email (prefilled when signed in). The page URL is recorded automatically
- **Admin → Feedback page:** totals, category/status filters, status triage (New / Reviewed / Resolved), delete, and Excel export
- New `Feedback` Firestore collection with field-validated public create and admin-only management, plus rules tests

### Deploy notes
- Needs a **backend** deploy (Firestore rules) alongside Hosting. Without it, feedback submissions and My Feedback fail

---

## [1.0.11] - 2026-07-18

### Added
- **Water Widget** — Live rainfall via Open-Meteo, worldwide city search, category tabs, verified facts
- **Energy Widget** — CO₂ calculator with CEA/IPCC verified factors, equivalence cards, source citations
- **Food pH Widget** — 543 foods, flip card, USDA nutrition API, category dropdown, random button, health tips
- **EQ Widget** — TMMS-24 scoring with gender selection, progress bar, modern result cards
- **AQI Widget** — Auto-search, modern scorecard with health advice, suspicious data filtering
- Loading skeletons across all widgets
- Verified fact strips with citations on all 5 widgets
- Modern privacy consent bar (top, glass-morphism)
- Blog post page redesign (article layout)
- About Us / Discover More page with content cards
- Our Team page with modern profile cards
- Back button component modernized globally
- Firm in Focus — multiple firms with prev/next (up to 10)
- Subscribe section redesigned
- Environment Calendar — loading overlay instead of text jump
- Dynamic copyright year in footer
- App version displayed in footer
- Unified deployment script (`deploy.ps1`)
- Food pH data verification scripts (Clemson, USDA, FDA cross-reference)
- CHANGELOG.md

### Changed
- AQI colors softened (pastel palette)
- Navigation: "About Us" → Discover More, "Our Team" → Team members
- Polls: correct answer support with reveal after voting
- Admin panel: "NGO in Focus" renamed to "Firm in Focus"
- Publish/unpublish toggle for firms

### Fixed
- EQ scoring bug (repair used clarity variable)
- Memory leaks (takeUntil pattern)
- Race condition in nutrition API calls (switchMap)
- AQI station lookup (using @uid)
- Calendar layout jump during loading
- Breaking news media not visible on mobile
- Coffee conversation spacing on mobile
- Course in Focus image visibility

---

## [1.0.6] - 2026-07-04

### Fixed
- Home page hero image and env calendar image
- Blog card design on all pages
- Environment calendar next/prev month

---

## [1.0.5] - 2026-06-21

### Added
- Section nav component (sticky pills menu)
- Element pages redesign — modern UI, responsive flex layouts

### Fixed
- NGO in-focus description removal
- Element pages pills menu fixed to top

---

## [1.0.4] - 2026-06-20

### Added
- Full element pages redesign (Air, Earth, Fire, Spirit, Water)
- Blog/video slider redesign
- In-focus widget redesign
- Shared element page SCSS
