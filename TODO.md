# WIOF Frontend — TODO List

> Track planned features, improvements, and technical debt here.
> Format: **[Priority]** Description — *context / notes*
> Finished work is recorded in CHANGELOG.md and the git history, not here.

---

## ⭐ Top Priority

- **[TOP]** Email 9.18.0, free basic version *(built 2026-12-18 on `feat/email-basic`, pushed, not deployed)*
  - Waiting on you:
    - Turn on 2-Step Verification for worldisonefamily1@gmail.com.
    - Create an app password at myaccount.google.com/apppasswords.
    - Store it as the secret for each project: `npx firebase functions:secrets:set MAIL_PASSWORD --project wiof-staging`, then the same with `--project wiof-production`.
  - Then Claude:
    - deploys to staging (`-Backend`);
    - sends a test of each email from Admin → Site Settings → Emails;
    - merges to master and deploys to prod, with your approval.
  - Guide: docs/EMAIL.md
- **[TOP]** Android app on Google Play *(9.16.0: the app is built and signed, and the website side is on prod since 2026-12-17)*
  - The Play Console steps are yours: the developer account, the store listing (text and pictures in docs/play-store/), the content rating, the data-safety form, then upload and submit.
  - Back up the Android signing key (`wiof-android-keys`) somewhere safe off this computer first.
- **[NEXT]** WIOF Buddy: help visitors find members' stories *(agreed 2026-12-18; do after email ships)*
  - On the `/buddy` introduction page, add "Stories by members" (published stories, newest first) and the Air, Water and Earth family strips.
  - Published stories stay public; no page listing every species.
  - Buddy is still **off** on prod. Turn it on in Site Settings on 1 Jan 2027, or earlier if you decide.

---

## 🔴 WIOF Fixes (Next Sprint)

### Bugs / Open Questions
- Arent the public user activities recorded for admin users, do we need to let them use different public account for their general application use purpose?? what do you suggest, let admin  users use public account also or better they create separate account for that purpose.

### Admin Dashboard
- **[LOW]** Registered users list — option to block/disable a user (the list itself is done; blocking was deferred)

### Pending Improvements
- **[MED]** Environment Calendar — remove external padding, make calendar dates area bigger
- **[LOW]** AQI temperature — values come directly from monitoring stations via WAQI API (correct as reported)
- **[LOW]** Admin Manage Polls — add optional "view voter emails" detail view for guest votes (not needed now)

### Responsiveness & Mobile
- **[HIGH]** Widget responsiveness — ensure all 5 widgets display properly on mobile (proper padding, no overflow)
- **[HIGH]** Card width and gaps should be consistent in responsive mode across all pages

---

## 🔵 Widget Improvements

### Water Widget
- **[HIGH]** Dynamic Facts System with Admin Panel + AI verification
  - Currently: 5 hardcoded facts with manual citations (World Bank, WHO, NITI Aayog, CGWB)
  - Goal: Move facts into Firestore collection (e.g. `WaterFacts`)
  - Admin panel: Add/edit/publish facts with a `sourceText` + `sourceUrl` field
  - AI enhancement idea: Use an AI API (e.g. OpenAI) to suggest facts, auto-generate citations,
    and flag unverifiable claims before an admin publishes them
  - Same pattern can apply to other element widgets (Air facts, Earth facts, etc.)
  - Reference: `src/app/components/water-widget/water-widget.component.ts` → `waterFacts[]`

- **[MED]** data.gov.in CWC Reservoir Storage integration
  - API key stored in `environment.data_gov_api_key`
  - The specific CWC reservoir dataset (`resource/7210814`) has no active API — only downloadable CSV
  - Action needed: Check data.gov.in periodically for API activation, or find alternate
    dataset with working API endpoint
  - When available: Show "National reservoir storage: X% of capacity" as a live stat card

---

## ⚠️ Reliability

- **[HIGH]** Cache the YouTube playlists server-side — *found 2026-10-31: the YouTube Data API daily quota ran out (`quotaExceeded`), so Videos sections were empty on prod and staging until the reset at midnight Pacific*
  - Today every visitor's browser calls the YouTube Data API directly (`youtube-video.service.ts`: element pages, the Videos pages via `getAllPlaylistVideos()`), all on one key with the default 10,000 units/day. Traffic growth (or heavy testing) exhausts it.
  - Fix: a scheduled Cloud Function fetches each playlist every few hours into Firestore (or a public JSON in Storage/Hosting); the app reads that cache and never calls YouTube itself. Also removes the API key from the client bundle.
  - **Built 2026-11-22 on feat/planet-passport-design (staging):** `youtubePlaylist` (functions/youtube-cache.js) serves `/api/youtube-playlist?id=…` through Hosting. It asks YouTube at most once an hour per playlist, keeps the copy in `youtube_cache/{playlistId}`, serves the last copy if YouTube fails, and serves only the 5 element playlists. The app asks it first and falls back to YouTube directly.
  - **To switch it on (per project):** add `YOUTUBE_API_KEY=…` to `functions/.env.wiof-staging` / `.env.wiof-production`, then deploy functions. Better: a new server key restricted to the YouTube Data API (no referrer restriction). With the current browser key, the function sends the site address as Referer (`YOUTUBE_REFERER` overrides it). Until then it answers 503 and the app behaves as before.
  - **On on staging 2026-11-22:** key set, functions deployed; all 5 playlists served (11/11/19/6/8 videos), one YouTube fetch each into `youtube_cache`. Prod: add the key to `.env.wiof-production` at the prod functions deploy. Hosting's `**` `Cache-Control: no-cache` replaces the function's header, so the CDN doesn't cache it: every page view reaches the function (one Firestore read). Left that way on purpose: a hosting header would also cache a 503.
  - Still open: the key stays in the client bundle for the fallback and for single-video lookups (`getYoutubeVideo`). Remove it once the cache has run on prod for a while.
  - Until then: request a quota increase in Google Cloud Console if it recurs.

---

## 🔒 Security (Deferred)

- **[HIGH]** DPDP: verifiable parental consent for under-18 members before ~13 May 2027 *(found 2026-12-14 while building buddy stories)*
  - India's DPDP Rules, 2025: a child is anyone under 18; Rule 10 (verifiable parental consent before processing a child's personal data) is due in force about 18 months after notification (13 Nov 2025), so around 13 May 2027. Check the Gazette for the exact date.
  - Applies site-wide (accounts, activity, Passport, buddy), not only to published stories. Needs an age question at sign-up and a parent-consent flow (e.g. DigiLocker-based, as the Rules describe), plus a privacy-policy update. Get legal advice before building.
  - Until then, buddy stories publish no name for anyone who hasn't said they are 18 or older (docs/SPECIES_PROPOSAL.md §14).

- **[MED]** Turn on Firebase App Check (reCAPTCHA) — *deferred 2026-10-24; enable when there's spam/abuse, unusual Firestore usage spikes, or traffic big enough to attract bots*
  - Already wired in the code (v6.2.0) and switched off: needs a reCAPTCHA site key in `appCheckSiteKey` (environment files) and `ENFORCE_APP_CHECK=true` in `functions/.env.<project>`, plus Firestore/Storage enforcement in the App Check console.
  - Protects against scripts using the public Firebase config directly: spam feedback, poll-vote stuffing, flooding `subscribe`/callables, and bulk reads that run up the bill. Firestore rules stay the real data protection.
  - Cost: 10k reCAPTCHA checks/month free, then $8 flat up to 100k, then $0.001 per check. At 10k visitors/day with the default 1-hour token that's ~$200+/month, more than Firestore itself, so use a longer token TTL (1–7 days) to stay near the $8 tier.
  - Rollout: staging first → prod in monitor-only mode (watch the App Check metrics for legitimate requests that would fail) → enforce.

---

## 🟡 Design Polish (Next Up)

- **[HIGH]** AQI Widget — internal tab switcher and ion-toolbar buttons need modern treatment
- **[MED]** Take Action Content — fixed heights, iframe cards, hover font-size jump

---

## 🟢 Future Features

- **[MED]** ClimatEnlighten — slide teaser on past workshop cards *(added 2026-12-13)*
  - Show 3–4 slides from each past workshop inside its own card, as a glimpse of what a session looks like
  - Past workshop cards are currently smaller and quieter than upcoming ones (`climate-enlighten.component.html` ~line 86, `.css` ~line 339); make them the same size as upcoming cards so the slides can be viewed right there
  - Needs: a slide-image upload on Admin → Workshops (a few images per workshop, compressed like posters), a small in-card slider, and permission from the presenter to show the slides

- **[HIGH]** ClimatEnlighten — register and pay by UPI on our own site *(added 2026-12-13)*
  - Today "Register" sends people to the EcoFlyp event page. Goal: the whole registration happens on worldisonefamily.com. Keep it simple, modelled on EcoFlyp's flow.
  - Form: full name, email, phone, number of people attending (cap, e.g. 20; the amount is fixed once the UPI app opens)
  - Step 1 — pay: a "Pay ₹X via UPI" button (a `upi://pay?pa=…&pn=…&am=…&tn=…` link that opens the phone's UPI app), "Show QR" for desktop, and the UPI ID with a Copy button. The UPI ID, payee name and price are set per workshop in Admin → Workshops.
  - Step 2 — confirm: the member enters the UPI reference / UTR number, then "I've paid — Register". Also a "Can't pay by UPI? Register anyway and we'll reach out" option.
  - Money goes straight to ClimatEnlighten's UPI. WIOF never holds or processes it (no payment gateway). Say so on the form, as EcoFlyp does.
  - Admin: a registrations list per workshop. The admin checks each UTR against the bank statement and marks it Confirmed or Rejected; then the participant gets a confirmation email.
  - Needs: a registrations collection with tight rules (a person sees only their own; admins see all), a privacy-policy update (we'd be collecting phone numbers), duplicate-UTR checks, and a review before launch, since money is involved (roadmap Phase 4: "financial/legal review if money is involved")

- **[MED]** ClimatEnlighten — certificates for workshop participants *(added 2026-12-13)*
  - Admin marks who attended (from the confirmed registrations), and each attendee can download a certificate (PDF or image) with name, workshop title, date and a certificate ID
  - A public "verify certificate" link/page for the ID, so employers or colleges can check it
  - Builds on the UPI registration above (needs a list of confirmed participants); could also award a Passport stamp

- **[MED]** Mobile application for worldisonefamily *(added 2026-12-13)*
  - Ties into the plan in `docs/ANGULAR_UPGRADE_PLAN.md`: installable PWA first, or Ionic/Capacitor for the app stores (still to decide)
  - Mind the strict CSP in `firebase.json` and that there is no service worker today

- **[MED]** Blog image gallery/carousel inside blog posts
  - Inline images in the blog body are done (editor uploads them to Storage); a gallery/carousel block is the remaining idea

- **[HIGH]** Home page design refresh
  - Make it more attractive and engaging
  - Better hero section with animation/video background
  - Card layouts with better visual hierarchy
  - Consider: Testimonials, impact counters, featured content carousel

- **[HIGH]** Take Action — Gamification & User Engagement
  - **Concept:** Users take eco-challenges and track their impact
  - **Challenge examples:**
    - Plant 30 trees in a year
    - Water 1 plant every day
    - Turn off fan/light when leaving room
    - Use public transport once a week
    - Reduce single-use plastic for 30 days
  - **Features:**
    - Challenge cards with join button
    - Progress tracker (daily/weekly check-ins)
    - Impact calculator ("You saved X kg CO2, X litres water")
    - Leaderboard (community motivation)
    - Badges/achievements for completing challenges
    - Streak counter (consecutive days)
  - **Technical:**
    - Firebase Auth (users need accounts)
    - Firestore: Challenges, UserProgress, Achievements
    - Push notifications for reminders (FCM)
  - **Mini-games ideas:**
    - Waste sorting game (drag to correct bin)
    - Carbon footprint quiz
    - "Spot the pollution" image game
    - Water conservation trivia
  - **Phases:**
    - Phase 1: Challenge cards + join + daily check-in
    - Phase 2: Impact calculator + badges
    - Phase 3: Leaderboard + games

- **[MED]** AI-powered "Did You Know?" facts for all element widgets
  - Each element widget (Air, Earth, Fire, Spirit) gets a verified fact strip
  - Single Firestore collection per element, managed from admin panel
  - AI suggests facts → admin verifies → publishes with source URL

- **[LOW]** "Load more" pagination for Blogs & Videos list pages
  - Current: both list pages load and render everything in one go. Blogs: one query per element
    on the small `blog_summaries` docs (since v6.3.0, with stored cover URLs, so no per-card
    Storage lookups). Videos: full playlist via `getAllPlaylistVideos()` (pages through YouTube
    50 at a time, capped at 500). Fine at current sizes (Oct 2026 playlists: Air 11, Water 11,
    Earth 20, Energy 7, Spirit 8 videos).
  - Trigger: revisit once any element passes ~50–100 blogs or videos
  - Approach: keep loading the full list into memory (so the client-side search still covers
    everything), but render the first ~24 and reveal more with a "Load more" button.
    Unrendered cards don't load their image.
  - Not needed: real Firestore cursor paging (`limit` + `startAfter`) only matters in the
    thousands, and it would push search server-side (Firestore has no text search → Algolia etc.)
  - Reference: `src/app/pages/blogs/blogs.page.ts`, `src/app/pages/videos/videos.page.ts`,
    `src/app/services/youtube-video.service.ts`

- **[LOW]** Embed WRIS map inline (iframe) on water-item click
  - Check if indiawris.gov.in allows iframe embedding (X-Frame-Options)
  - If allowed: clicking a tile opens the map inline with close/expand button

---

## 📋 Known Limitations (Acceptable)

- API keys are in client bundle — standard for frontend-only apps without backend
  - USDA key has built-in rate limiting
  - Open-Meteo needs no key
  - Firebase keys are protected by Security Rules
- Food pH category dropdown lacks full keyboard navigation (arrow keys, Escape)
  - Acceptable for V1, can add @angular/cdk overlay later
- 292 food pH items remain "Approximate" — no bulk Indian food pH database exists
  - All pass category validation, honestly labeled in UI
