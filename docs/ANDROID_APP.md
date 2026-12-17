# The WIOF Android app

WIOF on Google Play is a **Trusted Web Activity** (TWA): a small Android app that opens
https://worldisonefamily.com in Google Chrome, full screen, with no address bar. It is the
same website, so:

- every website release reaches the app at once; there is no app update to publish;
- Google sign-in, App Check, the Passport, Buddy and everything else work exactly as in Chrome;
- the app needs a new build only when its name, icon, colours, shortcuts or package settings change.

Package name: **`com.worldisonefamily.app`** (permanent once published).
Built with Google's Bubblewrap; the Android project is in `android/` and targets Android 16 (API 36),
which Play requires for new apps.

## What the website provides for the app

| File | Served at | Purpose |
|---|---|---|
| `src/app-root/manifest.webmanifest` | `/manifest.webmanifest` | Name, icons, colours, start page (`/home?source=app`, so analytics can tell app visits apart), shortcuts |
| `src/app-root/sw.js` | `/sw.js` | Shows `/offline.html` when there is no connection. Caches nothing else, so releases are never held back |
| `src/app-root/offline.html`, `offline.js` | `/offline.html` | The offline page |
| `src/app-root/assetlinks.json` | `/.well-known/assetlinks.json` (rewrite in `firebase.json`) | Proves the app and the site belong together. Without it, the app shows Chrome's address bar |
| `src/assets/app-icons/` | `/assets/app-icons/` | Icons (any, maskable, Apple touch) |

Account deletion, which Play requires, is in Settings (**Delete My Account**, server side in
`functions/account-deletion.js`, callable `deleteMyAccount`) and explained publicly at `/delete-account`.

## Build machine setup (done once on this PC)

- Bubblewrap CLI: `C:\Users\nmaul\wiof-app-tools` (`npm install @bubblewrap/cli`).
- JDK 17 and the Android SDK (build-tools 36.1.0, platform 36): `C:\Users\nmaul\.bubblewrap`, set in `C:\Users\nmaul\.bubblewrap\config.json`.
- **Upload key:** `C:\Users\nmaul\wiof-android-keys\wiof-upload.jks`, alias `wiof-upload`, password in `PASSWORD.txt` beside it.
  **Back this folder up somewhere safe, outside git.** If it is lost, Play can reset the upload key, but that takes days.
- Emulator for testing: AVD `wiof-test` (Android 15 with Chrome).

## Build

```powershell
.\scripts\build-android.ps1               # builds android\app-release-bundle.aab and app-release-signed.apk
.\scripts\build-android.ps1 -NextVersion  # for an update: asks for the new version name, raises the version code
```

Upload `android\app-release-bundle.aab` to Play. Install `app-release-signed.apk` on a phone or emulator to try it.

## First release on Google Play, in order

1. **Website first.** Deploy the website release that adds the manifest, offline page, `assetlinks.json` and account deletion
   (prod deploy with `-Backend`, for the `deleteMyAccount` function). Check that
   https://worldisonefamily.com/.well-known/assetlinks.json and https://worldisonefamily.com/manifest.webmanifest load.
2. **Play Console account.** At https://play.google.com/console, pay the one-time US$25 fee and verify identity.
   - A **personal** account (created after 13 Nov 2023) must run a **closed test with at least 12 testers for 14 days in a row**
     before it can publish to everyone. The founder and members can be those testers.
   - An **organisation** account (needs a D-U-N-S number for WIOF, free but can take up to 30 days) skips that rule
     and shows WIOF as the developer. Recommended if WIOF is a registered organisation.
3. **Create the app**: name "World Is One Family", default language English (India), App (not game), Free.
4. **App signing:** accept Play App Signing (Google keeps the signing key; ours is the upload key).
   Then copy the **App signing key certificate SHA-256** from *Test and release → App integrity* and add it to
   `src/app-root/assetlinks.json` next to the upload key's fingerprint, and deploy the website again.
   Without this, the app downloaded from Play shows an address bar.
5. **Store listing, App content and Data safety:** paste from `docs/play-store/LISTING.md`.
6. **Closed testing** (or internal testing for a first look): upload `app-release-bundle.aab`, add the testers' Gmail
   addresses, share the opt-in link. For a personal account, keep 12+ testers opted in for 14 days.
7. **Production:** apply for production access (personal account) or promote the release. Google's review usually takes a few days.

## Updating the app later

Most changes need nothing: they are website changes. Rebuild only when the app itself changes:
- change `android/twa-manifest.json` (or the web manifest, then `bubblewrap update`);
- `.\scripts\build-android.ps1 -NextVersion`;
- upload the new `.aab` to Play.

Each year Play raises the required Android version (target API). When it does, update Bubblewrap
(`npm install @bubblewrap/cli@latest` in `wiof-app-tools`), run `bubblewrap update` in `android/`, and rebuild.

## Later (not in version 1)

- **Push notifications** ("your buddy's day is tomorrow"): web push through Firebase Cloud Messaging works in a TWA
  with notification delegation (`enableNotifications` in `twa-manifest.json`). Needs a design, a consent prompt and an
  update to the Data safety form.
- iPhone: Apple has no equivalent of a TWA. Members can use Safari's "Add to Home Screen", which the manifest and
  Apple touch icon already support.
