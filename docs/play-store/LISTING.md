# WIOF on Google Play: store listing and Play Console answers

Everything to paste into Play Console for **World Is One Family** (package `com.worldisonefamily.app`).
Pictures are in this folder. Items marked **CHECK** need a WIOF decision or a look before submitting.

## Main store listing

**App name** (30 max): `World Is One Family`

**Short description** (80 max):

> Learn, act and grow with a community that cares for the planet.

**Full description** (4000 max):

> World Is One Family (WIOF) is a community inspired by Vasudhaiva Kutumbakam, the ancient Indian idea that the whole world is one family. WIOF helps you understand the planet we share and do something about it, one small step at a time.
>
> EXPLORE THE FIVE ELEMENTS
> Air, Water, Earth, Energy and Spirit. Each element has its own stories, videos and ideas for what you can do, so you can start with whatever matters most to you.
>
> TAKE ACTION
> Pick small, practical actions you can do today, like switching off unused lights or carrying your own bottle. Mark them done, build a streak and see an estimate of your impact grow over time.
>
> YOUR PLANET PASSPORT
> Earn stamps as you read, watch, act and come back. Your Passport is a record of your journey with WIOF.
>
> YOUR WIOF BUDDY
> Every member is given an animal or bird of their own, chosen at random, and no one else on WIOF has it. Learn its story, celebrate its special day, and research and write its story for WIOF to publish.
>
> DAYS THAT MATTER
> The Environment Calendar marks the days that matter for the planet, with a short fact about each and ways to take part.
>
> HAVE YOUR SAY
> Vote in the weekly poll, read voices from the WIOF community, and watch Coffee Conversations with people working for change.
>
> CLIMATENLIGHTEN WORKSHOPS
> Find WIOF's climate education workshops for schools, colleges and organisations.
>
> No ads, and we never sell your data. Browse as a guest, or sign in with Google to save your progress.

**CHECK:** The Buddy paragraph describes a feature that opens to members on 1 January 2027. Publish the listing after that date, or remove the paragraph until then.

**App icon:** `play-icon-512.png` (512 × 512).
**Feature graphic:** `feature-graphic-1024x500.png`.
**Phone screenshots** (1080 × 1920), in this order:
`phone-01-home.png`, `phone-02-elements.png`, `phone-03-take-action.png`, `phone-04-water.png`, `phone-05-buddy.png`, `phone-06-calendar.png`.

**CHECK:** The icon and feature graphic were made from the largest WIOF logo in the website (192 px), enlarged, so they are a little soft. If WIOF has the original logo file (SVG, or PNG of 1024 px or more), send it and they can be remade sharply.

**App category:** Education. **Tags:** Education, Lifestyle.
**Contact email:** worldisonefamily1@gmail.com (shown publicly on the listing; confirmed by the user on 18 Dec 2026 as the public privacy contact).
**Website:** https://worldisonefamily.com
**Privacy policy:** https://worldisonefamily.com/privacy-policy

## App content (Policy → App content)

**Privacy policy:** https://worldisonefamily.com/privacy-policy

**Ads:** No, the app does not contain ads.

**App access:** Some features need sign-in. Choose "All or some functionality is restricted" and add:
> Anyone can sign in with any Google account using "Sign in" at the top of the app. No special credentials are needed.

**Content rating** (IARC questionnaire):
- Category: Reference, News, or Educational.
- Violence, sexuality, language, controlled substances, gambling: No to all.
- Does the app let users interact or exchange content? **Yes**: members can send a story about their buddy and site feedback; WIOF checks every story before it is published, and members cannot message each other.
- Does it share the user's location with other users? No. Digital purchases? No.

**Target audience and content:** Ages **13–15, 16–17 and 18 and over**. Not under 13 (that would bring in Google Play's Families policy, and India's DPDP rules on children's data, whose parental-consent rules apply from May 2027). **CHECK** with the founder that WIOF does not want to reach under-13s through the app.

**News app:** No. (WIOF has a news section, but it is not a news app.)
**Government app:** No. **Financial features:** None. **Health:** None.

### Data safety

**Does your app collect or share any of the required user data types?** Yes.
**Is all of the user data collected by your app encrypted in transit?** Yes (HTTPS only).
**Do you provide a way for users to request that their data is deleted?** Yes:
`https://worldisonefamily.com/delete-account` (this page is also the "Delete account URL" Play asks for).

Data is **not shared**: Google Firebase and Google Analytics act as WIOF's service providers, which Play does not count as sharing.

| Data type | Collected | Optional? | Why |
|---|---|---|---|
| Personal info → Name | Yes | Optional (only when signing in or subscribing) | Account management, App functionality, Developer communications (newsletter) |
| Personal info → Email address | Yes | Optional | Account management, App functionality, Developer communications |
| Personal info → User IDs | Yes | Optional | Account management, App functionality |
| Photos and videos → Photos | Yes | Optional (only if a member uploads a profile photo) | App functionality |
| App activity → App interactions | Yes | Optional (signed-in members) | App functionality, Personalisation, Analytics |
| App activity → Other user-generated content | Yes | Optional (buddy stories, feedback, poll votes) | App functionality |
| Device or other IDs | Yes | Optional (Google Analytics, only if the visitor accepts cookies) | Analytics |
| Location → Approximate location | Yes | Optional | Analytics (Google Analytics works out a city from the IP address, only with consent); Fraud prevention (poll votes keep the IP address so a vote can't be repeated) |

Not collected: precise location, contacts, financial info, health, messages, audio, files, calendar, web browsing outside WIOF, crash logs.

**CHECK** before submitting: this table follows what the website stores today (Firestore collections, Storage, Google Analytics with consent, poll votes with IP). If WIOF adds anything (for example push notifications), update it.

## Account deletion (required)

- **In the app:** Settings → Delete My Account. It deletes the account and the member's data (see `functions/account-deletion.js` for the exact list).
- **On the web, without the app:** https://worldisonefamily.com/delete-account explains the steps and offers email as a fallback.
