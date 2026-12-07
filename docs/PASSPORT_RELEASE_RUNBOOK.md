# Release runbook: 9.0.0, Planet Passport (8.17.2 → 9.0.0)

Production runs **v8.17.2-prod**. This release ships Planet Passport, Admin → Passport, pull to refresh, the video playlist cache and the privacy contact email (CHANGELOG 9.0.0). It changes Hosting, Cloud Functions, Firestore rules and `firebase.json`, with **no new indexes**, then runs three one-time data scripts and turns the awards on.

Every script that writes is a **dry run unless `--apply`**: run it without, read the output, then add `--apply`. All of this was run on staging first (docs/PLANET_PASSPORT_V1_RUNBOOK.md has the details of each step).

**Before you start:**
- About 45 minutes, at a quiet time.
- The prod key at `scripts/service-account.prod.json`. Logged in to the Firebase CLI as a prod owner.
- `functions/.env.wiof-production` has the line `YOUTUBE_API_KEY=...`. Without it the site works as before (videos straight from YouTube), and verify reports the cache as failing.

## 1. Merge and check out

1. Merge the PR from `feat/planet-passport-design` into `master`.
2. `git checkout master`, then `git pull`.
3. `git status`: clean, apart from `functions/.env.wiof-production` if you added the key there without committing it.

## 2. Preflight and snapshot (read-only, about 2 minutes)

```powershell
node scripts/release.js preflight --project prod
node scripts/release.js snapshot --project prod
```

Preflight should show:
- Last prod tag `v8.17.2-prod`.
- **NEW** functions: `awardPassportOnMetrics`, `awardPassportOnProfile`, `savePassportStamp`, `passportStampStats`, `youtubePlaylist`. No REMOVED functions.
- No new indexes, and no **DRIFT**. If it lists drift, stop and send me the output. Never deploy with `--force`.

Keep the snapshot folder path (`scripts/backups/prod-release-<time>`): rollback needs it.

## 3. Deploy (10–15 minutes)

```powershell
npm.cmd run deploy:prod -- -Backend
```

Use `npm.cmd`, not `npm`, so `-Backend` reaches the script. Type `yes` when asked. It runs the tests, deploys functions and indexes, then rules, then Hosting, and tags `v9.0.0-prod`. If function discovery times out, set `$env:FUNCTIONS_DISCOVERY_TIMEOUT=60` and run it again.

**The awards stay off** after the deploy: `site_settings/passport` doesn't exist on prod yet, and missing means off. Members can open their Passport, but nothing is awarded until step 7.

## 4. Badges into Firestore

```powershell
node scripts/sync-passport-catalogue.js --project prod
node scripts/sync-passport-catalogue.js --project prod --apply
```

The dry run should list **50 badges to add** and nothing to change. Prod's badges have never been edited in Admin → Passport, so the sync is the right tool here. From now on, change badges in Admin → Passport, not with the sync.

## 5. Recompute members' counts

```powershell
node scripts/recompute-user-metrics.js --project prod
node scripts/recompute-user-metrics.js --project prod --apply
```

This builds the Passport ladder (different days, weeks, weeks and months in a row), element visits and Coffee Conversations watched from members' history. It never awards stamps. Expect changes in `ladder`, `elementVisits` and `conversationsWatched` only. Anything else changing: stop and send me the output.

## 6. Backfill stamps from history

```powershell
node scripts/backfill-passport.js --project prod
node scripts/backfill-passport.js --project prod --apply
```

The dry run lists, per member, the stamps they already earned and the date each was earned (or "before launch" where history can't tell). **Note the run ID** it prints: `--undo <runId>` removes exactly that run. A second dry run afterwards should say **Stamps to add: 0**. Backfilled stamps never pop up as new badges.

## 7. Switch the awards on

Admin → **Site Settings** → Planet Passport awards → **Turn on** (from 9.0.1). Before 9.0.1: Firebase console → Firestore → `site_settings` → add document `passport` with the field `awardsEnabled` (boolean) `true`. It takes effect within a minute. From then on, the server awards stamps as members act.

## 8. Verify (read-only, about 1 minute)

```powershell
node scripts/release.js verify --project prod --snapshot scripts/backups/prod-release-<time>
```

All checks should pass, including the Passport ones:
- `/passport` loads;
- every badge is in `passport_stamp_defs` (50 active);
- the ladder is recomputed with weeks and months in a row;
- awards are switched on;
- the video playlist cache answers.

## 9. Manual check (about 10 minutes)

- Signed out: `/passport` asks you to sign in. Videos on an element page play. Privacy policy shows the contact email.
- Signed in (your own account): the Passport opens with your stamps and real dates. Turn a page by dragging it. Tap a stamp to see why it was earned. Share one as an image.
- Take an action you haven't done today: within a minute, any new stamp appears with the new-badge moment.
- Admin → Passport: the badge map shows 50 badges and how many members have each.
- On a phone: pull down from the top of any page to refresh.

## Rollback

Hosting alone is usually enough: the old site works with the new rules and functions.

```powershell
# Dry runs first (they print the exact commands), then add --apply
node scripts/release.js rollback --project prod --snapshot scripts/backups/prod-release-<time> --only hosting
node scripts/release.js rollback --project prod --snapshot scripts/backups/prod-release-<time> --only rules
node scripts/release.js rollback --project prod --snapshot scripts/backups/prod-release-<time> --only functions
```

The functions rollback deletes the 5 functions this release added and redeploys `v8.17.2-prod`'s.

**Passport only:**
- To stop awarding without a rollback, turn the awards off in Admin → Site Settings.
- `node scripts/backfill-passport.js --project prod --undo <runId>` (dry run, then `--apply`) removes the backfilled stamps.

**Data needs no rollback.** This release only adds data: the Passport collections, new `user_metrics` fields and `youtube_cache`. The old app ignores all of it.

After any rollback, run `node scripts/release.js preflight --project prod` and tell me what happened before trying again.
