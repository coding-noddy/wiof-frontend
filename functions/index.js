/**
 * WIOF Cloud Functions
 * ====================
 * Serves dynamic Open Graph meta tags for social media crawlers.
 * When WhatsApp/Twitter/Facebook/LinkedIn crawl a blog URL, they get
 * the blog's actual title, description, and hero image instead of
 * the default WIOF meta tags.
 */

// firebase-functions v5+ points the default export at the v2 API, which
// doesn't have .region().https.onCall/.firestore.document() — every trigger
// in this file uses that v1-style API, so import it explicitly to keep them
// working after the upgrade (see functions/package.json).
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const { BLOG_SUMMARIES, buildBlogSummary, isPublished } = require('./blog-summary');
const { EQ_DAILY_LIMIT, VALIDATOR_VERSION, eqCalendarDay, eqSlotIds, scoreEqResponses, validateActivityEvent } = require('./activity-validation');
const { elementOfBlog, makeContentLookups, recomputeUserMetrics } = require('./user-metrics');
const { completionEventId, impactIncrement, impactSnapshot, monthKey, reportedValue } = require('./impact');
const { rebuildRelatedContent } = require('./related-content');
const { ladderAfter, progressFor } = require('./passport');
const { awardStamps, shouldEvaluateMetricsWrite, shouldEvaluateProfileWrite } = require('./passport-awards');
const { visitTimezones } = require('./visit-timezone');
const { auditSnapshot, cleanInput, loadDefinitions, planChange, resetDefinitionsCache } = require('./passport-definitions');
const { recordChallengeEvent } = require('./passport-challenges');
const { assignBuddy, releaseBuddy, buddyMeta, PoolEmptyError } = require('./buddy');
const { saveStory, reviewStory, deleteStoriesOf, StoryError } = require('./buddy-stories');
const { buddyDayVisitUpdate } = require('./buddy-days');
const { AccountDeletionError, signedInRecently, deleteAccountData } = require('./account-deletion');
const { CertificateError, issueCertificates, signUnsigned, updateCertificate } = require('./certificates');
const { makeSigner } = require('./certificate-signing');
const { makeMailer, siteUrl } = require('./emails');
const emailFlows = require('./email-flows');
const { EMAIL_TYPES, makeSettingsLoader } = require('./email-settings');

/**
 * Email (docs/EMAIL.md). Which emails go, and through which service, are
 * admin settings (site_settings/email; Admin → Site Settings → Emails). The
 * service's password is the MAIL_PASSWORD secret in Secret Manager, given
 * only to the functions that send. Without it, sending fails and is
 * recorded; nothing else breaks.
 */
const MAIL_SECRETS = ['MAIL_PASSWORD'];
let emailSettings = null;
const loadEmailSettings = () => (emailSettings ||= makeSettingsLoader(db))();
const mailers = new Map();
/** A sender for the current settings (one per distinct settings, so a change in Site Settings takes effect within a minute). */
async function currentMailer() {
  const settings = await loadEmailSettings();
  const key = JSON.stringify({ provider: settings.provider, smtp: settings.smtp, fromAddress: settings.fromAddress, replyTo: settings.replyTo });
  if (!mailers.has(key)) mailers.set(key, makeMailer({ settings, password: (process.env.MAIL_PASSWORD || '').trim() }));
  return { settings, send: mailers.get(key) };
}
/** The sender if emails of this type are switched on, else null. */
async function mailerFor(type) {
  const m = await currentMailer();
  return m.settings.types[type] ? m.send : null;
}

/**
 * WIOF's certificate signing key (Ed25519, PKCS#8 PEM) lives in Secret
 * Manager as CERT_SIGNING_KEY and is given only to the functions that sign.
 * Its public half is in src/environments (certificateKeys). Key ID 'wiof-1'.
 */
const CERT_SECRETS = { secrets: ['CERT_SIGNING_KEY'] };
let certSigner = null;
function certificateSigner() {
  if (!certSigner) {
    const pem = (process.env.CERT_SIGNING_KEY || '').trim();
    if (!pem) throw new functions.https.HttpsError('failed-precondition', 'Certificate signing is not set up yet (CERT_SIGNING_KEY).');
    // A key pasted as one line keeps its line breaks as "\n": restore them.
    certSigner = makeSigner(pem.replace(/\\n/g, '\n'), 'wiof-1');
  }
  return certSigner;
}

admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage();

// List of known social media / search crawler user agents
const CRAWLER_AGENTS = [
  'facebookexternalhit',
  'Facebot',
  'Twitterbot',
  'WhatsApp',
  'LinkedInBot',
  'Slackbot',
  'Discordbot',
  'TelegramBot',
  'Googlebot',
  'bingbot',
  'Applebot'
];

/**
 * Check if request is from a social media crawler
 */
function isCrawler(userAgent) {
  if (!userAgent) return false;
  return CRAWLER_AGENTS.some(agent => userAgent.includes(agent));
}

// Default share image for this project's own hosting site — never another
// project's (production must not point crawlers at the staging site).
const FALLBACK_IMAGE_URL = `https://${process.env.GCLOUD_PROJECT || 'wiof-production'}.web.app/assets/banners/home_banner.jpg`;

/**
 * Get the download URL for a blog image from Firebase Storage
 * Uses the public download URL format (requires Storage rules to allow public read)
 */
async function getImageUrl(imageName) {
  try {
    const bucket = storage.bucket();
    const file = bucket.file(`blog-images/${imageName}`);
    
    // Check if file exists
    const [exists] = await file.exists();
    if (!exists) {
      return FALLBACK_IMAGE_URL;
    }

    // Use the public Firebase Storage URL format (no signed URL needed)
    const bucketName = bucket.name;
    const encodedPath = encodeURIComponent(`blog-images/${imageName}`);
    return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodedPath}?alt=media`;
  } catch (e) {
    console.error('Image URL error:', e.message);
    return FALLBACK_IMAGE_URL;
  }
}

/**
 * Look up blog by slug or ID
 */
async function getBlog(blogParam) {
  // Try slug first
  const slugQuery = await db.collection('Blogs')
    .where('slug', '==', blogParam)
    .limit(1)
    .get();

  // An unpublished blog gets the same preview as a missing one.
  if (!slugQuery.empty) {
    return isPublished(slugQuery.docs[0].data()) ? slugQuery.docs[0].data() : null;
  }

  // Fallback: try as document ID
  const docRef = await db.collection('Blogs').doc(blogParam).get();
  if (docRef.exists) {
    return isPublished(docRef.data()) ? docRef.data() : null;
  }

  return null;
}

const { ALLOWED_PLAYLISTS, cachedPlaylist } = require('./youtube-cache');
const { metaHtml, conversationMeta, voiceMeta, certificateMeta } = require('./social-meta');

/** A story's preview (escaped: see social-meta.js). */
function generateMetaHtml(blog, imageUrl, originalUrl) {
  return metaHtml({ title: blog.title, description: blog.shortDescription, author: blog.author, imageUrl, url: originalUrl });
}

/**
 * Main Cloud Function — handles blog URL requests from crawlers
 * 
 * Region strategy:
 * firebase-tools sets GCLOUD_PROJECT to the active project id at deploy time,
 * so we pick the region per-project: asia-south1 for staging (matches its
 * Firestore location), us-central1 (default) for production.
 */
const REGION = process.env.GCLOUD_PROJECT === 'wiof-staging' ? 'asia-south1' : 'us-central1';

// socialMetaTags is the exception: firebase.json's Hosting rewrite is shared
// by both projects and names a single function region, so this one function
// lives in the same region everywhere. Keep in sync with firebase.json.
const SOCIAL_META_TAGS_REGION = 'us-central1';

// App Check on every callable. Off until ENFORCE_APP_CHECK=true is set for the
// project (functions/.env.<projectId>): turn it on only after the App Check
// console shows real traffic arriving with valid tokens, or every visitor
// whose browser can't get a token (old cached page, blocked reCAPTCHA) loses
// polls, sign-up and sign-in sync.
const APP_CHECK = { enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true' };

/**
 * Structured error logging for Cloud Functions — Foundation Hardening Plan
 * v4 §11 ("operational analytics": function failures, failed writes, auth
 * errors). Firebase already ships uncaught exceptions to Cloud Logging, but
 * a consistent JSON shape makes them actually findable there: Cloud Console
 * → Logging → filter `jsonPayload.fn="<functionName>"`, or `severity>=ERROR`
 * scoped to this project, to see every failure across every function in one
 * place instead of hunting through unstructured stack traces one at a time.
 */
function logFunctionError(functionName, uid, error) {
  // Defaults to enabled — only an explicit "false" in functions/.env turns
  // it off, so a missing/misconfigured .env doesn't silently go dark.
  if (process.env.LOGGING_ENABLED === 'false') {
    return;
  }
  console.error(JSON.stringify({
    fn: functionName,
    uid: uid || null,
    message: error && error.message,
    stack: error && error.stack
  }));
}

/**
 * Wraps a callable handler with the structured logging above. An
 * HttpsError the handler throws on purpose (unauthenticated,
 * permission-denied, etc.) passes straight through unchanged — those are
 * expected outcomes, not operational failures. Anything else is an
 * unexpected failure: logged once here with full detail, then replaced
 * with a generic client-facing message so internals never leak out.
 */
function withErrorLogging(functionName, handler) {
  return async (data, context) => {
    try {
      return await handler(data, context);
    } catch (error) {
      if (error instanceof functions.https.HttpsError) {
        throw error;
      }
      logFunctionError(functionName, context && context.auth && context.auth.uid, error);
      throw new functions.https.HttpsError('internal', 'Something went wrong. Please try again.');
    }
  };
}

/**
 * Same idea for Firestore trigger handlers, which can't report failure to
 * any caller — logs with the same structured shape, then swallows (a
 * trigger returning a rejected promise just gets silently retried/dropped
 * by the platform with a much less useful log entry otherwise).
 */
function withTriggerErrorLogging(functionName, handler) {
  return async (snap, context) => {
    try {
      return await handler(snap, context);
    } catch (error) {
      logFunctionError(functionName, null, error);
      return null;
    }
  };
}

/**
 * User profile system-managed fields
 * ===================================
 * loginCount, lastLogin, daysVisited, currentStreak, longestStreak and
 * savedBlogsCount are engagement counters, not user preferences — a client
 * that could set them directly could forge its own streak/login history.
 * These four functions are the only path that may write them; firestore.rules
 * denies `create` on `users/{uid}` entirely and excludes these fields from
 * the allowed `update` key set, so the Admin SDK writes below (which bypass
 * rules) are the only way any of these fields change.
 */

/** Mirrors user-profile.service.ts's toCalendarDay() — kept in sync manually since this runs in a separate Node runtime. */
function toCalendarDay(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  return `${year}-${month}-${day}`;
}

/** Mirrors user-profile.service.ts's diffCalendarDays(). */
function diffCalendarDays(today, lastDay) {
  const todayDate = new Date(today + 'T00:00:00Z');
  const lastDate = new Date(lastDay + 'T00:00:00Z');
  return Math.round((todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Creates the caller's own `users/{uid}` profile document from their verified
 * ID token claims (not client-supplied data) if it doesn't already exist.
 * Idempotent: a second call for an existing profile is a safe no-op.
 */
exports.createUserProfile = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('createUserProfile', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }

    const uid = context.auth.uid;
    const token = context.auth.token || {};
    const userRef = db.collection('users').doc(uid);

    const existing = await userRef.get();
    if (existing.exists) {
      return { created: false };
    }

    await userRef.set({
      uid,
      displayName: String(token.name || '').substring(0, 100),
      email: token.email || '',
      photoURL: token.picture || '',
      role: 'public',
      joinedDate: admin.firestore.FieldValue.serverTimestamp(),
      preferredElements: [],
      lastLogin: admin.firestore.FieldValue.serverTimestamp(),
      loginCount: 1,
      daysVisited: 1,
      currentStreak: 1,
      longestStreak: 1,
      savedBlogsCount: 0
    });

    return { created: true };
  }));

/**
 * Increments loginCount and refreshes lastLogin for a returning user signing
 * in. No-ops (throws not-found) if the profile doesn't exist yet — callers
 * are expected to have already confirmed it does via createUserProfile.
 */
exports.recordLoginMetrics = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('recordLoginMetrics', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }

    await db.collection('users').doc(context.auth.uid).update({
      loginCount: admin.firestore.FieldValue.increment(1),
      lastLogin: admin.firestore.FieldValue.serverTimestamp()
    });

    return { ok: true };
  }));

/**
 * Records a visit with the same streak semantics user-profile.service.ts's
 * recordVisit() used to apply client-side: same calendar day -> lastLogin
 * only; consecutive day -> extend streak; gap -> reset to 1. Calendar-day
 * boundaries use the caller-supplied IANA timezone (their browser's local
 * zone) since the server has no other way to know it — a caller nudging
 * this by a few hours can only shift which day a visit counts toward, not
 * forge arbitrary counter values, which is the actual property being
 * protected here.
 */
exports.recordUserVisit = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('recordUserVisit', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }

    const supplied = (data && data.timezone) ? String(data.timezone) : 'UTC';
    const userRef = db.collection('users').doc(context.auth.uid);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists) {
        return;
      }

      const profile = snap.data();
      const now = new Date();
      const lastLoginDate = profile.lastLogin && profile.lastLogin.toDate
        ? profile.lastLogin.toDate()
        : new Date(profile.lastLogin || 0);

      // The stored zone decides the day; a new zone is adopted only on a new
      // day, so switching zones can't add a streak day (visit-timezone.js).
      const zones = visitTimezones(profile.visitTimezone, supplied);
      const today = toCalendarDay(now, zones.countIn);
      const lastDay = toCalendarDay(lastLoginDate, zones.countIn);

      const update = { lastLogin: admin.firestore.FieldValue.serverTimestamp() };
      update.visitTimezone = today !== lastDay ? zones.storeIfNewDay : zones.storeIfSameDay;

      if (today !== lastDay) {
        const daysDiff = diffCalendarDays(today, lastDay);
        // Computed as a plain number (not FieldValue.increment) because
        // longestStreak needs the actual resulting value to compare against —
        // safe here since we already hold `profile` from this same transaction's
        // read, so there's no lost-update race to guard against.
        const newStreak = daysDiff === 1 ? (profile.currentStreak || 0) + 1 : 1;
        update.daysVisited = admin.firestore.FieldValue.increment(1);
        update.currentStreak = newStreak;
        update.longestStreak = Math.max(profile.longestStreak || 0, newStreak);
      }

      // WIOF Buddy special day (buddy-days.js): a visit on the buddy's day, once a day, in the member's own day.
      const buddySlug = profile.buddy && profile.buddy.slug;
      if (buddySlug && (!profile.buddyDays || profile.buddyDays.last !== today)) {
        const species = await tx.get(db.collection('buddy_species').doc(String(buddySlug)));
        Object.assign(update, buddyDayVisitUpdate(profile, species.exists ? species.data() : null, today, admin.firestore.FieldValue) || {});
      }

      tx.update(userRef, update);
    });

    return { ok: true };
  }));

/**
 * Deletes every document matching `collection.where('userId','==',uid)` in
 * batches of 400, looping until none remain. Safe to call on an already-empty
 * result set (returns 0) — this is what makes the caller idempotent: a retry
 * after a partial failure just deletes whatever's left.
 */
async function deleteAllOwnedBy(collectionName, uid) {
  let totalDeleted = 0;
  let hasMore = true;

  while (hasMore) {
    const snapshot = await db.collection(collectionName)
      .where('userId', '==', uid)
      .limit(400)
      .get();

    if (snapshot.empty) {
      break;
    }

    const batch = db.batch();
    snapshot.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();

    totalDeleted += snapshot.size;
    hasMore = snapshot.size === 400;
  }

  return totalDeleted;
}

/**
 * Deletes a user's activity_log events except action_completed (Take Action
 * progress survives a reset). Reads the user's events once and deletes in
 * batches of 400; safe to retry, like deleteAllOwnedBy.
 */
/** Deletes the given docs, 400 to a batch. */
async function deleteDocs(docs) {
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    docs.slice(i, i + 400).forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
  return docs.length;
}

/**
 * The member's own activity: deletes it, except Take Action progress
 * (completions and their impact amounts) unless `includeActions`. For each
 * poll they voted in, first leaves a small guard (poll_vote_guards, "this
 * account voted on this poll", no option or email), so the poll still knows
 * after the reset and a second vote can't be added to the public results.
 */
async function resetActivity(uid, includeActions) {
  const snapshot = await db.collection('activity_log').where('userId', '==', uid).get();
  const kept = includeActions ? new Set() : new Set(['action_completed', 'impact_reported']);
  const pollIds = [...new Set(snapshot.docs
    .filter((doc) => doc.get('activityType') === 'poll_vote')
    .map((doc) => String(doc.get('contentId') || ''))
    .filter(Boolean))];
  for (let i = 0; i < pollIds.length; i += 400) {
    const batch = db.batch();
    pollIds.slice(i, i + 400).forEach((pollId) => batch.set(db.collection(POLL_VOTE_GUARDS).doc(`${uid}_${pollId}`), {
      userId: uid, pollId, createdAt: admin.firestore.FieldValue.serverTimestamp()
    }));
    await batch.commit();
  }
  return deleteDocs(snapshot.docs.filter((doc) => !kept.has(doc.get('activityType'))));
}

/** Removes the email and IP address from the member's raw poll votes; the vote itself stays counted. */
async function anonymiseVotes(email) {
  const address = String(email || '').trim().toLowerCase();
  if (!address) return 0;
  const snapshot = await db.collection('Polls').where('email', '==', address).get();
  const del = admin.firestore.FieldValue.delete();
  for (let i = 0; i < snapshot.docs.length; i += 400) {
    const batch = db.batch();
    snapshot.docs.slice(i, i + 400).forEach((doc) => batch.update(doc.ref, { email: del, ip4: del, ip6: del }));
    await batch.commit();
  }
  return snapshot.size;
}

/**
 * "Clear My Engagement Data" — the trusted, idempotent version of what used
 * to be three separate sequential client-side calls (delete activity_log,
 * delete user_saved_content, reset users/{uid} counters), each independently
 * interruptible by a network failure or a closed tab, after which the UI
 * could claim "nothing was changed" when that wasn't always true.
 *
 * This still isn't a single Firestore transaction (deleting a large
 * activity_log history can exceed the 500-write transaction/batch limit,
 * a Firestore constraint no server-side design escapes), but it runs to
 * completion server-side once invoked — not interruptible by the client
 * going away — and is safe to retry: deleting an already-empty result set
 * and re-zeroing already-zero counters are both no-ops, so calling this
 * twice converges to the same clean state.
 *
 * Also zeroes the reading/watching/poll/EQ fields of user_metrics/{uid}
 * directly: onActivityLogCreated only fires on document *create*, never on
 * delete, so without this the dashboard summary would keep showing
 * pre-reset counts after the raw activity_log entries behind them are gone.
 *
 * Take Action progress is kept by default (docs/METRICS.md "Resets"):
 * user_actions, its action_completed and impact_reported events and the
 * action and impact counters are not touched, so the counters always agree
 * with the action cards and a recompute can't undo the reset. With
 * { includeActions: true } (8.16.0, a checkbox in Settings) they are cleared
 * too. Either way, poll votes leave a guard so the member can't vote twice,
 * and their raw votes lose the email and IP address (8.16.0).
 */
exports.resetEngagementData = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 120, ...APP_CHECK })
  .https.onCall(withErrorLogging('resetEngagementData', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }

    const uid = context.auth.uid;
    // "Also clear my Take Action progress" (8.16.0): off unless the member ticks it.
    const includeActions = !!(data && data.includeActions === true);
    // "Also clear my Passport" (Passport v1, D2): off unless ticked; earned stamps are kept otherwise.
    const includePassport = !!(data && data.includePassport === true);

    const deletedActivityCount = await resetActivity(uid, includeActions);
    let deletedStampCount = 0;
    if (includePassport) {
      deletedStampCount = await deleteAllOwnedBy('passport_stamps', uid);
      await db.collection('passport_holders').doc(uid).delete();
    }
    const deletedSavedContentCount = await deleteAllOwnedBy('user_saved_content', uid);
    // Voice likes (9.1.0): each delete recounts that post's likes (onVoiceLikeWritten).
    const deletedVoiceLikeCount = await deleteAllOwnedBy('voice_likes', uid);
    const anonymisedVoteCount = await anonymiseVotes(context.auth.token && context.auth.token.email);
    let deletedActionCount = 0;
    if (includeActions) {
      deletedActionCount = await deleteAllOwnedBy('user_actions', uid);
      await deleteAllOwnedBy('user_action_completions', uid);
    }

    await db.collection('users').doc(uid).update({
      loginCount: 0,
      daysVisited: 0,
      currentStreak: 0,
      longestStreak: 0,
      savedBlogsCount: 0,
      lastLogin: admin.firestore.FieldValue.serverTimestamp()
    });

    // merge: keeps the Take Action counters (see above).
    await db.collection('user_metrics').doc(uid).set({
      blogsRead: 0,
      qualityReads: 0,
      videosWatched: 0,
      videosCompleted: 0,
      conversationsWatched: 0,
      pollsVoted: 0,
      lastEqScore: null,
      lastEqDate: null,
      lastBlogReadDate: null,
      // delete(), not {}: a merge set would keep the old per-element keys.
      qualityReadsByElement: admin.firestore.FieldValue.delete(),
      // Element visits (Passport Arrival stamps): their events are deleted above.
      elementVisits: admin.firestore.FieldValue.delete(),
      // Take Action progress and impact, only when the member chose to clear it.
      ...(includeActions ? {
        totalActionsCompleted: 0,
        uniqueActionsCompleted: 0,
        actionsByElement: admin.firestore.FieldValue.delete(),
        // The Passport ladder and per-action counts are derived from the completions cleared here.
        ladder: admin.firestore.FieldValue.delete(),
        actionCompletions: admin.firestore.FieldValue.delete(),
        lastActionAt: null,
        impactTotals: admin.firestore.FieldValue.delete(),
        impactByMonth: admin.firestore.FieldValue.delete()
      } : {}),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return { ok: true, includeActions, includePassport, deletedActivityCount, deletedSavedContentCount, deletedVoiceLikeCount, deletedActionCount, deletedStampCount, anonymisedVoteCount };
  }));

/**
 * One-time admin-triggered migration: moves existing `user_saved_content`
 * documents from their old random auto-generated IDs onto the new
 * deterministic `{userId}_{contentId}` scheme (see SavedContentService.docId
 * in saved-content.service.ts). Safe to run more than once — a doc already
 * on the new ID, or with no userId/contentId, is left alone. Admin-gated via
 * the `admins` collection, checked here with the Admin SDK (which bypasses
 * firestore.rules — this collection has no admin-read rule at all, so this
 * function is the only way to enumerate every user's saved content).
 */
exports.migrateSavedContentIds = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 120, ...APP_CHECK })
  .https.onCall(withErrorLogging('migrateSavedContentIds', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }
    const adminDoc = await db.collection('admins').doc(context.auth.uid).get();
    if (!adminDoc.exists) {
      throw new functions.https.HttpsError('permission-denied', 'Admin privileges required.');
    }

    const snapshot = await db.collection('user_saved_content').get();
    let migrated = 0;
    let skipped = 0;

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const userId = data.userId;
      const contentId = data.contentId;

      if (!userId || !contentId) {
        skipped++;
        continue;
      }

      const newId = `${userId}_${contentId}`;
      if (doc.id === newId) {
        skipped++;
        continue;
      }

      const newRef = db.collection('user_saved_content').doc(newId);
      const newDoc = await newRef.get();
      if (!newDoc.exists) {
        await newRef.set(data);
      }
      await doc.ref.delete();
      migrated++;
    }

    return { migrated, skipped };
  }));

/** The user_metrics change one accepted event makes, or null if it feeds no tally. */
async function metricsUpdateFor(entry) {
  const update = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
  switch (entry.activityType) {
    case 'blog_read':
      update.blogsRead = admin.firestore.FieldValue.increment(1);
      update.lastBlogReadDate = entry.timestamp;
      break;
    case 'blog_read_complete': {
      update.qualityReads = admin.firestore.FieldValue.increment(1);
      // Per element, for My Journey's "elements explored" (docs/METRICS.md).
      // A nested map, as for actionsByElement below: set() with merge reads a
      // dotted key as one literal field name.
      const element = elementOfBlog(await activityLookups.getBlog(entry.contentId));
      if (element) {
        update.qualityReadsByElement = { [element]: admin.firestore.FieldValue.increment(1) };
      }
      break;
    }
    case 'video_view':
      update.videosWatched = admin.firestore.FieldValue.increment(1);
      break;
    case 'video_watch_complete':
      update.videosCompleted = admin.firestore.FieldValue.increment(1);
      // A Coffee Conversation's video, wherever it was watched (Passport conversation stamps).
      if (await activityLookups.isConversationVideo(entry.contentId)) {
        update.conversationsWatched = admin.firestore.FieldValue.increment(1);
      }
      break;
    case 'poll_vote':
      update.pollsVoted = admin.firestore.FieldValue.increment(1);
      break;
    case 'element_visit':
      // Planet Passport Arrival stamps: set, not incremented (one event per element).
      update.elementVisits = { [entry.element]: 1 };
      break;
    case 'eq_completion':
      update.lastEqScore = entry.score !== undefined ? entry.score : null;
      update.lastEqDate = entry.timestamp;
      break;
    case 'impact_reported': {
      // The difference from the default the completion already counted.
      const completion = await activityLookups.getActivity(completionEventId(entry));
      const snapshot = completion && completion.impact;
      if (!snapshot) return null;
      const delta = reportedValue(snapshot, entry.amount) - snapshot.value;
      const increment = impactIncrement(snapshot.measure, delta, monthKey(completion.timestamp), admin.firestore.FieldValue);
      return increment ? { ...update, ...increment } : null;
    }
    default:
      return null; // daily_visit, widget_usage, action_completed don't feed a dashboard tally
  }
  return update;
}

/** Content lookups for validateActivityEvent (activity-validation.js). */
const activityLookups = makeContentLookups(db);

/**
 * Validates each new activity_log event and maintains `user_metrics/{uid}`,
 * a materialized summary of the accepted events, so My Journey's dashboard
 * tallies read one small document instead of scanning a user's entire
 * activity history on every page load (Foundation Hardening Plan v4 §8,
 * §12.1). Derived data only: if it's ever wrong, it is recomputable from
 * activity_log via backfillUserMetrics below; raw events stay the source of
 * truth.
 *
 * Every event gets a `validation` verdict ({status: accepted|rejected,
 * reason, validatorVersion, checkedAt}); only accepted events are counted
 * (Phase 2 step 1, docs/PHASE2_PLAN.md G1/G2). Rejected events are kept as
 * evidence, never deleted. Repeats of a count-once event can't reach this
 * function: firestore.rules pins those events to a deterministic doc ID and
 * denies a second create there.
 *
 * The verdict and the metrics update commit in one transaction that first
 * checks the event has no verdict yet, so a redelivered trigger (Cloud
 * Functions delivers at least once) can never count an event twice.
 */
exports.onActivityLogCreated = functions
  .region(REGION)
  .firestore.document('activity_log/{docId}')
  .onCreate(withTriggerErrorLogging('onActivityLogCreated', async (snap) => {
    const entry = snap.data() || {};
    if (entry.validation) {
      return null; // written by the server with its verdict (onUserActionWritten, submitEqAssessment)
    }
    const verdict = await validateActivityEvent(snap.id, entry, activityLookups);
    if (verdict.status === 'rejected') {
      console.warn(JSON.stringify({
        fn: 'onActivityLogCreated', rejected: verdict.reason, docId: snap.id, activityType: entry.activityType || null
      }));
    }
    const update = verdict.status === 'accepted' && entry.userId ? await metricsUpdateFor(entry) : null;

    await db.runTransaction(async (tx) => {
      const current = await tx.get(snap.ref);
      // Gone (engagement reset) or already validated (trigger redelivery).
      if (!current.exists || current.get('validation')) {
        return;
      }
      tx.update(snap.ref, {
        validation: {
          status: verdict.status,
          reason: verdict.reason,
          validatorVersion: VALIDATOR_VERSION,
          checkedAt: admin.firestore.FieldValue.serverTimestamp()
        }
      });
      if (update) {
        tx.set(db.collection('user_metrics').doc(entry.userId), update, { merge: true });
      }
    });
    // Passport challenges: a story read to the end inside an open challenge's window.
    if (verdict.status === 'accepted' && entry.userId && entry.activityType === 'blog_read_complete' && (await passportAwardsEnabled())) {
      const blog = await activityLookups.getBlog(entry.contentId);
      await recordChallengeEvent(db, entry.userId, {
        kind: 'story', id: blog && blog.id ? blog.id : entry.contentId, element: elementOfBlog(blog),
        timestamp: entry.timestamp || admin.firestore.Timestamp.now()
      }, { defs: await loadDefinitions(db), FieldValue: admin.firestore.FieldValue });
    }
    return null;
  }));

const KNOWN_ELEMENTS = new Set(['air', 'water', 'earth', 'energy', 'spirit']);
/** "This account voted on this poll", kept through a reset (8.16.0). */
const POLL_VOTE_GUARDS = 'poll_vote_guards';

/**
 * Maintains the Take Action counters on `user_metrics/{uid}`
 * (totalActionsCompleted, uniqueActionsCompleted, actionsByElement,
 * lastActionAt) from `user_actions` writes — the client never increments
 * these directly (user_metrics is write:false for clients; see
 * onActivityLogCreated above for why this is the established pattern here).
 *
 * user_actions is an evolving doc (unlike activity_log's write-once events),
 * so this is an onWrite trigger keyed off completionCount rather than an
 * onCreate: a "completion event" is any write where completionCount
 * increased — covers both a first-ever completion (create or IN_PROGRESS ->
 * COMPLETE update) and a repeat completion. Each write credits exactly one
 * completion (firestore.rules only allow completionCount to step by +1).
 *
 * Each completion also gets one immutable, server-written `action_completed`
 * event in activity_log (Phase 2 step 3): the per-completion ledger Planet
 * Passport rules read, alongside reads and watches. Its ID is fixed per
 * completion ({uid}_action_completed_{actionId}_{n}, n = completionCount),
 * and the event and the counters commit in one transaction that does
 * nothing if the event already exists, so a redelivered trigger can't count
 * a completion twice. Clients can't write action_completed (firestore.rules).
 */
exports.onUserActionWritten = functions
  .region(REGION)
  .firestore.document('user_actions/{docId}')
  .onWrite(withTriggerErrorLogging('onUserActionWritten', async (change) => {
    if (!change.after.exists) {
      return null; // no client delete path exists; nothing to reconcile
    }

    const after = change.after.data() || {};
    const before = change.before.exists ? change.before.data() : null;
    const uid = after.userId;
    if (!uid) {
      return null;
    }

    const beforeCount = (before && before.completionCount) || 0;
    const afterCount = after.completionCount || 0;
    if (afterCount <= beforeCount) {
      return null; // not a new completion (e.g. just an IN_PROGRESS start)
    }
    // firestore.rules only let a client write +1 per completion; capping
    // here too means a rules regression (or a hand-edited doc) can never
    // credit more than one completion per write.
    const delta = 1;

    const update = {
      totalActionsCompleted: admin.firestore.FieldValue.increment(delta),
      lastActionAt: admin.firestore.FieldValue.serverTimestamp(),
      // Completions per action, for Passport "a specific action done N times" badges.
      actionCompletions: { [after.actionId]: admin.firestore.FieldValue.increment(delta) }
    };

    // Unique count only grows on an action's very first completion, not on
    // DAILY repeats of an action already completed before.
    if (beforeCount === 0) {
      update.uniqueActionsCompleted = admin.firestore.FieldValue.increment(1);
    }

    // A nested map, not `actionsByElement.${element}` keys: set() with merge
    // treats a dotted key as one literal field name, not a path (only
    // update() reads dots as paths), and the app reads the nested map.
    const elements = Array.isArray(after.elementIdsSnapshot) ? after.elementIdsSnapshot : [];
    const byElement = {};
    new Set(elements).forEach((element) => {
      if (KNOWN_ELEMENTS.has(element)) {
        byElement[element] = admin.firestore.FieldValue.increment(delta);
      }
    });
    if (Object.keys(byElement).length > 0) {
      update.actionsByElement = byElement;
    }

    // Personal impact (8.14.0): the recipe at this moment, at its default
    // amount; "About how much?" may replace the amount (impact_reported).
    const snapshot = impactSnapshot(await activityLookups.getAction(after.actionId));
    const impactUpdate = snapshot
      ? impactIncrement(snapshot.measure, snapshot.value, monthKey(after.lastCompletedAt), admin.firestore.FieldValue)
      : null;
    if (impactUpdate) Object.assign(update, impactUpdate);

    const event = {
      userId: uid,
      activityType: 'action_completed',
      schemaVersion: 1,
      contentId: after.actionId,
      completionNumber: afterCount,
      elementIds: [...new Set(elements)].filter((element) => KNOWN_ELEMENTS.has(element)),
      actionVersion: after.actionVersion || 1,
      completionMethod: after.completionMethod || 'SELF_REPORTED',
      // Nothing confirms a self-reported completion; a future verified
      // method (photo, partner check) would set VERIFIED here.
      verificationStatus: 'SELF_REPORTED',
      ...(snapshot ? { impact: snapshot } : {}),
      timestamp: after.lastCompletedAt || admin.firestore.FieldValue.serverTimestamp(),
      validation: {
        status: 'accepted',
        reason: null,
        validatorVersion: VALIDATOR_VERSION,
        checkedAt: admin.firestore.FieldValue.serverTimestamp(),
        source: 'server'
      }
    };
    // The user's local day is only known for DAILY actions (the day their
    // completion guard claimed); other completions are dated by timestamp.
    if (after.lastCompletionDay) {
      event.calendarDay = after.lastCompletionDay;
    }

    const eventRef = db.collection('activity_log').doc(`${uid}_action_completed_${after.actionId}_${afterCount}`);
    const metricsRef = db.collection('user_metrics').doc(uid);
    const recorded = await db.runTransaction(async (tx) => {
      if ((await tx.get(eventRef)).exists) {
        return false; // trigger redelivered: this completion is already recorded and counted
      }
      // Planet Passport ladder (functions/passport.js): days with an action,
      // days per element and weeks per action, from this completion's server
      // time. Read in the same transaction, so two completions can't lose a day.
      const metricsSnap = await tx.get(metricsRef);
      update.ladder = ladderAfter(metricsSnap.exists ? metricsSnap.get('ladder') : null, {
        actionId: after.actionId,
        elements: event.elementIds,
        timestamp: after.lastCompletedAt || admin.firestore.Timestamp.now()
      });
      tx.create(eventRef, event);
      tx.set(metricsRef, update, { merge: true });
      return true;
    });
    // Passport challenges: a completion inside an open challenge's window counts there too.
    if (recorded && (await passportAwardsEnabled())) {
      await recordChallengeEvent(db, uid, {
        kind: 'action', id: after.actionId, elements: event.elementIds, completionNumber: afterCount,
        timestamp: after.lastCompletedAt || admin.firestore.Timestamp.now()
      }, { defs: await loadDefinitions(db), FieldValue: admin.firestore.FieldValue });
    }
    return null;
  }));

/**
 * Planet Passport v1 (docs/PLANET_PASSPORT_V1_PROPOSAL.md): the server
 * awards stamps when a member's trusted state changes. Off until an admin
 * sets site_settings/passport.awardsEnabled (rollout: deploy, recompute,
 * backfill, then switch on). Read at most once a minute per instance.
 */
let passportFlag = { value: false, readAt: 0 };
async function passportAwardsEnabled() {
  if (Date.now() - passportFlag.readAt > 60 * 1000) {
    const snap = await db.collection('site_settings').doc('passport').get();
    passportFlag = { value: snap.exists && snap.get('awardsEnabled') === true, readAt: Date.now() };
  }
  return passportFlag.value;
}

async function awardPassport(fn, uid) {
  if (!(await passportAwardsEnabled())) return null;
  const catalogue = await loadDefinitions(db);
  const result = await awardStamps(db, uid, { FieldValue: admin.firestore.FieldValue, catalogue });
  if (result.awarded.length || result.issued) {
    console.log(JSON.stringify({ fn, uid, awarded: result.awarded, issued: result.issued }));
  }
  return null;
}

/** Throws unless the caller is signed in and in the admins collection. */
async function requireAdmin(context) {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
  const adminDoc = await db.collection('admins').doc(context.auth.uid).get();
  if (!adminDoc.exists) throw new functions.https.HttpsError('permission-denied', 'Admin privileges required.');
}

/**
 * Admin → Passport (docs/PLANET_PASSPORT_ADMIN_PROPOSAL.md): the only way a
 * stamp definition changes. Admin-checked, validated and versioned
 * (passport-definitions.js planChange), written with its audit record in
 * one transaction. data: { action: save|publish|retire|reactivate|delete, id, def? }.
 */
exports.savePassportStamp = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('savePassportStamp', async (data, context) => {
    await requireAdmin(context);
    const action = String((data && data.action) || '');
    const id = String((data && data.id) || (data && data.def && data.def.id) || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(id)) throw new functions.https.HttpsError('invalid-argument', 'A badge ID is 2–40 lowercase letters, numbers or dashes.');
    const ref = db.collection('passport_stamp_defs').doc(id);
    // A new badge goes after the others in the badge map.
    const last = await db.collection('passport_stamp_defs').orderBy('order', 'desc').limit(1).get();
    const nextOrder = last.empty ? 1 : (Number(last.docs[0].get('order')) || 0) + 1;

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? { ...snap.data(), id } : null;
      if (action === 'save' && !existing && data.def && data.def.id && data.def.id !== id) {
        throw new functions.https.HttpsError('invalid-argument', 'The badge ID does not match.');
      }
      const input = action === 'save' ? { ...(data.def || {}), id, order: existing ? existing.order : nextOrder } : null;
      const plan = planChange(existing, input, action);
      if (!plan.ok) throw new functions.https.HttpsError('failed-precondition', plan.error);
      const stamp = admin.firestore.FieldValue.serverTimestamp();
      if (plan.deleted) {
        tx.delete(ref);
      } else {
        tx.set(ref, { ...plan.def, updatedAt: stamp, updatedBy: context.auth.uid });
      }
      tx.set(db.collection('passport_stamp_audit').doc(), {
        stampId: id, action, versionBumped: plan.versionBumped, by: context.auth.uid,
        byEmail: (context.auth.token && context.auth.token.email) || null, at: stamp,
        before: auditSnapshot(existing), after: auditSnapshot(plan.def)
      });
      return { ok: true, id, status: plan.def ? plan.def.status : 'deleted', version: plan.def ? plan.def.version : null, versionBumped: plan.versionBumped };
    });
    resetDefinitionsCache(); // this instance sees the change at once; others within a minute
    return result;
  }));

/**
 * Admin → Passport: how many members have earned each badge, and, for a
 * badge being edited, how many already meet its rule ("would earn it now").
 * Counts only, never names. data: { def? }.
 */
exports.passportStampStats = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 120, ...APP_CHECK })
  .https.onCall(withErrorLogging('passportStampStats', async (data, context) => {
    await requireAdmin(context);
    const defsSnap = await db.collection('passport_stamp_defs').get();
    const earned = {};
    await Promise.all(defsSnap.docs.map(async (d) => {
      const agg = await db.collection('passport_stamps').where('stampId', '==', d.id).count().get();
      earned[d.id] = agg.data().count;
    }));
    let wouldEarn = null;
    const def = data && data.def;
    if (def && def.rule && def.family !== 'challenge') {
      const clean = cleanInput(def);
      const [metricsSnap, usersSnap] = await Promise.all([db.collection('user_metrics').limit(20000).get(), db.collection('users').limit(20000).get()]);
      const profiles = new Map(usersSnap.docs.map((u) => [u.id, u.data()]));
      wouldEarn = metricsSnap.docs.filter((m) => {
        const p = profiles.get(m.id) || {};
        return progressFor(clean.rule, { metrics: m.data(), profile: { longestStreak: p.longestStreak || 0, preferredElements: p.preferredElements || [], hasBuddy: !!(p.buddy && p.buddy.slug), buddyElement: (p.buddy && p.buddy.element) || null, buddyDaysVisited: (p.buddyDays && p.buddyDays.count) || 0, hasBuddyStory: !!(p.buddyStory && p.buddyStory.publishedAt) } }) >= clean.rule.target;
      }).length;
    }
    return { earned, wouldEarn };
  }));

/** user_metrics changed (a read, a video, an action, a visit…). Skips the metrics recompute's own writes (R2). */
exports.awardPassportOnMetrics = functions
  .region(REGION)
  .firestore.document('user_metrics/{uid}')
  .onWrite(withTriggerErrorLogging('awardPassportOnMetrics', async (change, context) => {
    const before = change.before.exists ? change.before.data() : null;
    const after = change.after.exists ? change.after.data() : null;
    if (!shouldEvaluateMetricsWrite(before, after)) return null;
    return awardPassport('awardPassportOnMetrics', context.params.uid);
  }));

/** The profile's streak or chosen elements changed (Seven Sunrises, Thirty Dawns, Earthrise). */
exports.awardPassportOnProfile = functions
  .region(REGION)
  .firestore.document('users/{uid}')
  .onWrite(withTriggerErrorLogging('awardPassportOnProfile', async (change, context) => {
    const before = change.before.exists ? change.before.data() : null;
    const after = change.after.exists ? change.after.data() : null;
    if (!shouldEvaluateProfileWrite(before, after)) return null;
    return awardPassport('awardPassportOnProfile', context.params.uid);
  }));

/**
 * Keeps blog_summaries/{blogId} in step with Blogs/{blogId}, so blog lists
 * read a small card doc instead of the whole blog body (see
 * blog-summary.js). The admin editor uploads the cover image before saving
 * the blog, so the image's download token exists by the time this runs.
 */
// ─── WIOF Buddy (docs/SPECIES_PROPOSAL.md) ───────────────────────────────
// A member taps Reveal: they get an animal or bird of their own, unique on
// WIOF (functions/buddy.js). Until site_settings/buddy.enabled is on, only
// admins can get one, so the team can try it on prod before launch.

exports.assignBuddy = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('assignBuddy', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in to meet your WIOF Buddy.');
    }
    const uid = context.auth.uid;
    const settings = await db.collection('site_settings').doc('buddy').get();
    if (!(settings.exists && settings.data().enabled === true)) {
      const adminDoc = await db.collection('admins').doc(uid).get();
      if (!adminDoc.exists) {
        throw new functions.https.HttpsError('failed-precondition', 'WIOF Buddy is not open yet.');
      }
    }
    try {
      return await assignBuddy(db, uid, { FieldValue: admin.firestore.FieldValue });
    } catch (error) {
      if (error instanceof PoolEmptyError) {
        console.error(JSON.stringify({ fn: 'assignBuddy', alert: 'buddy pool empty', uid }));
        throw new functions.https.HttpsError('resource-exhausted', 'New buddies are on their way. Please try again soon.');
      }
      if (error && error.message === 'profile-missing') {
        throw new functions.https.HttpsError('failed-precondition', 'Your profile is still being set up. Please try again in a moment.');
      }
      throw error;
    }
  }));

/** An account is deleted (any way: Firebase console today, a self-serve button later): its buddy goes back into the pool. */
exports.releaseBuddyOnUserDelete = functions
  .region(REGION)
  .auth.user()
  .onDelete(async (user) => {
    try {
      const freed = await releaseBuddy(db, user.uid);
      const storyDeleted = await deleteStoriesOf(db, user.uid);
      if (freed || storyDeleted) console.log(JSON.stringify({ fn: 'releaseBuddyOnUserDelete', uid: user.uid, freed, storyDeleted }));
    } catch (error) {
      logFunctionError('releaseBuddyOnUserDelete', user.uid, error);
      throw error;
    }
  });

/**
 * "Delete my account" (functions/account-deletion.js): the member's data,
 * then their sign-in account. Needs a sign-in in the last ten minutes, so a
 * phone left signed in can't be used to delete someone's account.
 */
exports.deleteMyAccount = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 300, ...APP_CHECK })
  .https.onCall(withErrorLogging('deleteMyAccount', async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Sign in to delete your account.');
    if (!data || data.confirm !== 'DELETE') {
      throw new functions.https.HttpsError('invalid-argument', 'Type DELETE to confirm.');
    }
    if (!signedInRecently(context.auth.token && context.auth.token.auth_time)) {
      throw new functions.https.HttpsError('failed-precondition', 'recent-login');
    }
    const uid = context.auth.uid;
    const email = (context.auth.token && context.auth.token.email) || null;
    try {
      const counts = await deleteAccountData(db, uid, email, {
        FieldValue: admin.firestore.FieldValue,
        releaseBuddy,
        deleteStoriesOf,
        deleteAvatars: async (id) => {
          const bucket = storage.bucket();
          const [files] = await bucket.getFiles({ prefix: `user-avatars/${id}/` });
          await Promise.all(files.map((f) => f.delete({ ignoreNotFound: true })));
          return files.length;
        }
      });
      await admin.auth().deleteUser(uid);
      console.log(JSON.stringify({ fn: 'deleteMyAccount', uid, counts }));
      return { ok: true };
    } catch (error) {
      if (error instanceof AccountDeletionError) throw new functions.https.HttpsError(error.code, error.message);
      throw error;
    }
  }));

/** Buddy stories (functions/buddy-stories.js): a member saves or sends theirs. */
exports.saveBuddyStory = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('saveBuddyStory', async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', "Sign in to write your buddy's story.");
    try {
      return await saveStory(db, context.auth.uid, data, { FieldValue: admin.firestore.FieldValue });
    } catch (error) {
      if (error instanceof StoryError) throw new functions.https.HttpsError(error.code, error.message);
      throw error;
    }
  }));

/** Buddy stories: an admin publishes one, sends it back with a note, or unpublishes it. */
exports.reviewBuddyStory = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('reviewBuddyStory', async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Sign in first.');
    const adminDoc = await db.collection('admins').doc(context.auth.uid).get();
    if (!adminDoc.exists) throw new functions.https.HttpsError('permission-denied', 'Only WIOF admins review stories.');
    try {
      return await reviewStory(db, context.auth.uid, data, { FieldValue: admin.firestore.FieldValue });
    } catch (error) {
      if (error instanceof StoryError) throw new functions.https.HttpsError(error.code, error.message);
      throw error;
    }
  }));

/**
 * Certificates (functions/certificates.js, docs/CERTIFICATES.md): an admin
 * issues certificates for a workshop that has ended, to a list of names and
 * emails. data: { programType, programId, kind, recipients: [{ name, email }] }.
 */
exports.issueCertificates = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 300, ...APP_CHECK, secrets: [...CERT_SECRETS.secrets, ...MAIL_SECRETS] })
  .https.onCall(withErrorLogging('issueCertificates', async (data, context) => {
    await requireAdmin(context);
    const by = { uid: context.auth.uid, email: (context.auth.token && context.auth.token.email) || null };
    try {
      const result = await issueCertificates(db, by, data, { FieldValue: admin.firestore.FieldValue, sign: certificateSigner() });
      // "Email each person their certificate" (ticked by default): only the newly issued ones.
      const send = data && data.sendEmail === true ? await mailerFor('certificate') : null;
      if (data && data.sendEmail === true && !send) result.emailOff = true;
      if (send) {
        const ids = result.results.filter((r) => r.status === 'issued').map((r) => r.certId);
        const sent = await emailFlows.sendCertificateEmails(db, send, ids, { FieldValue: admin.firestore.FieldValue, site: siteUrl() });
        for (const r of result.results) if (sent[r.certId]) r.emailStatus = sent[r.certId];
        result.emailed = Object.values(sent).filter((x) => x === 'sent').length;
        result.emailFailed = Object.values(sent).filter((x) => x === 'failed').length;
      }
      console.log(JSON.stringify({ fn: 'issueCertificates', by: by.uid, programId: data && data.programId, issued: result.issued, exists: result.exists, invalid: result.invalid, emailed: result.emailed, emailFailed: result.emailFailed }));
      return result;
    } catch (error) {
      if (error instanceof CertificateError) throw new functions.https.HttpsError(error.code, error.message);
      throw error;
    }
  }));

/** Certificates: an admin fixes a name, revokes one, or restores it. data: { certId, action, name?, reason? }. */
exports.updateCertificate = functions
  .region(REGION)
  .runWith({ ...APP_CHECK, ...CERT_SECRETS })
  .https.onCall(withErrorLogging('updateCertificate', async (data, context) => {
    await requireAdmin(context);
    try {
      return await updateCertificate(db, { uid: context.auth.uid }, data, { FieldValue: admin.firestore.FieldValue, sign: certificateSigner() });
    } catch (error) {
      if (error instanceof CertificateError) throw new functions.https.HttpsError(error.code, error.message);
      throw error;
    }
  }));

/** Certificates: an admin emails one certificate (again) to its person. data: { certId }. */
exports.resendCertificateEmail = functions
  .region(REGION)
  .runWith({ ...APP_CHECK, secrets: MAIL_SECRETS })
  .https.onCall(withErrorLogging('resendCertificateEmail', async (data, context) => {
    await requireAdmin(context);
    const certId = String((data && data.certId) || '');
    if (!/^(CE|WIOF)-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(certId)) throw new functions.https.HttpsError('invalid-argument', 'Not a certificate ID.');
    const send = await mailerFor('certificate');
    if (!send) throw new functions.https.HttpsError('failed-precondition', 'Certificate emails are switched off in Admin → Site Settings → Emails.');
    const status = await emailFlows.sendCertificateEmail(db, send, certId, { FieldValue: admin.firestore.FieldValue, site: siteUrl() });
    console.log(JSON.stringify({ fn: 'resendCertificateEmail', by: context.auth.uid, certId, status }));
    if (status === 'not-found') throw new functions.https.HttpsError('not-found', 'No certificate has that ID.');
    if (status === 'revoked') throw new functions.https.HttpsError('failed-precondition', "That certificate is revoked, so it isn't emailed.");
    if (status === 'failed') throw new functions.https.HttpsError('unavailable', "The email couldn't be sent. Please try again later.");
    return { ok: true, status };
  }));

/** Certificates: an admin signs the ones issued before signing existed (Admin → Certificates). */
exports.signUnsignedCertificates = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 300, ...APP_CHECK, ...CERT_SECRETS })
  .https.onCall(withErrorLogging('signUnsignedCertificates', async (data, context) => {
    await requireAdmin(context);
    try {
      const result = await signUnsigned(db, { FieldValue: admin.firestore.FieldValue, sign: certificateSigner() });
      console.log(JSON.stringify({ fn: 'signUnsignedCertificates', by: context.auth.uid, ...result }));
      return result;
    } catch (error) {
      if (error instanceof CertificateError) throw new functions.https.HttpsError(error.code, error.message);
      throw error;
    }
  }));

exports.onBlogWritten = functions
  .region(REGION)
  .firestore.document('Blogs/{blogId}')
  .onWrite(withTriggerErrorLogging('onBlogWritten', async (change, context) => {
    const summaryRef = db.collection(BLOG_SUMMARIES).doc(context.params.blogId);
    // An unpublished blog keeps its doc but loses its card (see isPublished).
    if (change.after.exists && isPublished(change.after.data())) {
      await summaryRef.set(await buildBlogSummary(change.after.data() || {}, storage.bucket()));
    } else {
      await summaryRef.delete();
    }
    await rebuildRelatedContent(db, { FieldValue: admin.firestore.FieldValue });
    return null;
  }));

/**
 * Rebuilds the automatic related content (related_auto, see
 * related-content.js) when an admin adds, edits or deactivates an action, so
 * Explore next keeps matching stories to the current catalogue. Blog edits do
 * the same from onBlogWritten.
 */
exports.onActionWritten = functions
  .region(REGION)
  .firestore.document('actions/{actionId}')
  .onWrite(withTriggerErrorLogging('onActionWritten', async () => {
    await rebuildRelatedContent(db, { FieldValue: admin.firestore.FieldValue });
    return null;
  }));

/** Calendar occasions are matched too (Today on WIOF), so an edit rebuilds the matches. */
// ─── WIOF Voice likes (9.1.0, voice-likes.js) ────────────────────────────
const { deleteLikesOf, likedItemId, recountLikes } = require('./voice-likes');

/** A member liked or unliked a post: recount its likes for voice_like_counts. */
exports.onVoiceLikeWritten = functions
  .region(REGION)
  .firestore.document('voice_likes/{likeId}')
  .onWrite(withTriggerErrorLogging('onVoiceLikeWritten', async (change) => {
    const itemId = likedItemId(change.before.data(), change.after.data());
    if (itemId) await recountLikes(db, itemId, { FieldValue: admin.firestore.FieldValue });
    return null;
  }));

/**
 * Admin → Voice "Fill from link": a web page's title, summary, site name and
 * image (link-preview.js), to pre-fill the form. Admins only; Instagram and
 * Facebook are named but not read.
 */
const { PreviewError, linkPreview } = require('./link-preview');

exports.voiceLinkPreview = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 30, memory: '256MB', ...APP_CHECK })
  .https.onCall(withErrorLogging('voiceLinkPreview', async (data, context) => {
    await requireAdmin(context);
    try {
      return await linkPreview(data && data.url);
    } catch (error) {
      if (error instanceof PreviewError) throw new functions.https.HttpsError('invalid-argument', error.message);
      throw error;
    }
  }));

/** An admin deleted a Voice item: its likes and count go too. */
exports.onVoiceItemDeleted = functions
  .region(REGION)
  .firestore.document('voice_items/{itemId}')
  .onDelete(withTriggerErrorLogging('onVoiceItemDeleted', async (snap, context) => {
    await deleteLikesOf(db, context.params.itemId);
    return null;
  }));

exports.onEnvcalWritten = functions
  .region(REGION)
  .firestore.document('Envcal/{occasionId}')
  .onWrite(withTriggerErrorLogging('onEnvcalWritten', async () => {
    await rebuildRelatedContent(db, { FieldValue: admin.firestore.FieldValue });
    return null;
  }));

/**
 * Recomputes user_metrics for every user from the full activity_log +
 * user_actions history (Phase 2 step 2; definitions in docs/METRICS.md),
 * via user-metrics.js — the same code scripts/recompute-user-metrics.js
 * runs. Only accepted events count; events from before step 1 have no
 * verdict yet and are judged with the same server checks.
 *
 * **Dry run by default**: returns what would change (per-user before/after,
 * rejected events by reason) and writes nothing. Pass `{ apply: true }` to
 * write the recomputed metrics and the legacy events' verdicts
 * (`validation.retroactive: true`). Safe to re-run: applying twice
 * converges to the same result.
 * Admin-gated via the `admins` collection, checked with the Admin SDK.
 */
exports.backfillUserMetrics = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 300, memory: '512MB', ...APP_CHECK })
  .https.onCall(withErrorLogging('backfillUserMetrics', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }
    const adminDoc = await db.collection('admins').doc(context.auth.uid).get();
    if (!adminDoc.exists) {
      throw new functions.https.HttpsError('permission-denied', 'Admin privileges required.');
    }
    return recomputeUserMetrics(db, { apply: !!(data && data.apply === true), FieldValue: admin.firestore.FieldValue });
  }));

/**
 * Scores an EQ assessment on the server (Phase 2 step 2, docs/PHASE2_PLAN.md
 * G3): the browser sends the 24 answers, never a score, and this writes the
 * eq_completion event itself (firestore.rules no longer let a client create
 * one). onActivityLogCreated then validates and counts it like any other
 * event, so EQ shares the one event pipeline.
 * Returns the score so the result screen can show what was recorded.
 */
exports.submitEqAssessment = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('submitEqAssessment', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }
    const result = scoreEqResponses(data && data.responses);
    if (!result) {
      throw new functions.https.HttpsError('invalid-argument', 'Expected 24 answers from 1 to 5.');
    }
    // The browser's local day (as for every other event), if plausible.
    const calendarDay = eqCalendarDay(data && data.calendarDay);

    // At most EQ_DAILY_LIMIT saved checks a day: each takes the next free
    // fixed-ID slot, in a transaction so two at once can't share one.
    const refs = eqSlotIds(context.auth.uid, calendarDay).map((id) => db.collection('activity_log').doc(id));
    const savedAs = await db.runTransaction(async (tx) => {
      const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
      const free = snaps.findIndex((snap) => !snap.exists);
      if (free < 0) return 0;
      tx.create(refs[free], {
        userId: context.auth.uid,
        activityType: 'eq_completion',
        schemaVersion: 1,
        score: result.score,
        eqDimensions: result.eqDimensions,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        calendarDay
      });
      return free + 1;
    });
    return { ...result, saved: savedAs > 0, remainingToday: savedAs > 0 ? EQ_DAILY_LIMIT - savedAs : 0, dailyLimit: EQ_DAILY_LIMIT };
  }));

/**
 * Maintains the public, sanitized `poll_results/{pollQuestionId}` aggregate
 * whenever a new vote is written to `Polls`. Raw `Polls` documents carry
 * email/IP and are admin-only per firestore.rules; this is the only path
 * that writes `poll_results`, and it runs under the Admin SDK, which bypasses
 * security rules — so no client can ever write the aggregate directly.
 */
/** True when `option` is "option<i>" for one of the poll question's options. */
async function isValidPollOption(pollQuestionId, option) {
  const match = /^option([0-9]{1,2})$/.exec(String(option));
  if (!match) {
    return false;
  }
  const pollDoc = await db.collection('Poll').doc(String(pollQuestionId)).get();
  const options = pollDoc.exists ? pollDoc.get('options') : null;
  const index = parseInt(match[1], 10);
  return Array.isArray(options) && index >= 1 && index <= options.length;
}

exports.onPollVoteCreated = functions
  .region(REGION)
  .firestore.document('Polls/{voteId}')
  .onCreate(withTriggerErrorLogging('onPollVoteCreated', async (snap) => {
    const vote = snap.data() || {};
    const pollQuestionId = vote.pollQuestionId;
    const option = vote.option;
    if (!pollQuestionId || !option) {
      return null;
    }

    // Count only a real option ("option1".."optionN") of a poll that exists.
    // firestore.rules already enforces this on create; re-checked here so a
    // stray vote can never add a junk key or inflate totalVotes (which every
    // percentage is computed from).
    if (!(await isValidPollOption(pollQuestionId, option))) {
      console.warn(JSON.stringify({ fn: 'onPollVoteCreated', skipped: 'invalid option', pollQuestionId, option: String(option).slice(0, 40) }));
      return null;
    }

    const resultsRef = db.collection('poll_results').doc(pollQuestionId);
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(resultsRef);
      const data = doc.exists ? doc.data() : {};
      const optionCounts = { ...(data.optionCounts || {}) };
      optionCounts[option] = (optionCounts[option] || 0) + 1;
      const totalVotes = (data.totalVotes || 0) + 1;

      tx.set(resultsRef, {
        pollQuestionId,
        totalVotes,
        optionCounts,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    });

    return null;
  }));

/**
 * Checks whether a given email has already voted on a poll, without exposing
 * the raw `Polls` collection to public reads. Runs under the Admin SDK so it
 * can read the admin-only `Polls` collection; returns only the yes/no + the
 * option for the one exact email the caller already provided (the same
 * exposure the old public collection read allowed for a single known email —
 * this removes the ability to dump every voter's email/IP, not this).
 */
exports.checkPollEmailVoted = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('checkPollEmailVoted', async (data) => {
    const pollQuestionId = (data && data.pollQuestionId ? String(data.pollQuestionId) : '').trim();
    const email = (data && data.email ? String(data.email) : '').trim().toLowerCase();

    if (!pollQuestionId || !email) {
      return { voted: false };
    }

    const snapshot = await db.collection('Polls')
      .where('pollQuestionId', '==', pollQuestionId)
      .where('email', '==', email)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return { voted: false };
    }

    // Yes/no only: returning the option would tell anyone who knows an
    // email address how that person voted.
    return { voted: true };
  }));

/**
 * One-time admin-triggered backfill: recomputes `poll_results` for every
 * existing pollQuestionId from the full `Polls` history. Needed because
 * onPollVoteCreated only aggregates votes cast after it was deployed —
 * without this, polls with existing votes would show 0 results until their
 * next new vote. Admin-gated via the `admins` collection, checked here with
 * the Admin SDK (which bypasses firestore.rules, so this check is the actual
 * authorization boundary for this function).
 */
exports.backfillPollResults = functions
  .region(REGION)
  .runWith(APP_CHECK)
  .https.onCall(withErrorLogging('backfillPollResults', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }
    const adminDoc = await db.collection('admins').doc(context.auth.uid).get();
    if (!adminDoc.exists) {
      throw new functions.https.HttpsError('permission-denied', 'Admin privileges required.');
    }

    const votesSnapshot = await db.collection('Polls').get();
    const totals = {};

    votesSnapshot.forEach((doc) => {
      const vote = doc.data();
      const pollQuestionId = vote.pollQuestionId;
      const option = vote.option;
      if (!pollQuestionId || !option) {
        return;
      }
      if (!totals[pollQuestionId]) {
        totals[pollQuestionId] = { totalVotes: 0, optionCounts: {} };
      }
      totals[pollQuestionId].totalVotes += 1;
      totals[pollQuestionId].optionCounts[option] = (totals[pollQuestionId].optionCounts[option] || 0) + 1;
    });

    const pollQuestionIds = Object.keys(totals);
    const batch = db.batch();
    pollQuestionIds.forEach((pollQuestionId) => {
      const ref = db.collection('poll_results').doc(pollQuestionId);
      batch.set(ref, {
        pollQuestionId,
        totalVotes: totals[pollQuestionId].totalVotes,
        optionCounts: totals[pollQuestionId].optionCounts,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    });
    await batch.commit();

    return { pollsBackfilled: pollQuestionIds.length };
  }));

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "d/m/yyyy h:mm" in IST — the format the admin Subscribers page sorts on. */
function subscriptionTimestamp(date = new Date()) {
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  const minutes = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${ist.getUTCDate()}/${ist.getUTCMonth() + 1}/${ist.getUTCFullYear()} ${ist.getUTCHours()}:${minutes}`;
}

/**
 * Newsletter sign-up. Replaces the old checkSubscriberExists + client write:
 * that public "is this email subscribed?" lookup let anyone test any email
 * address. Duplicates are now dropped here, and the answer is the same
 * whether or not the email was already on the list.
 */
exports.subscribe = functions
  .region(REGION)
  .runWith({ ...APP_CHECK, secrets: MAIL_SECRETS })
  .https.onCall(withErrorLogging('subscribe', async (data) => {
    const clean = (value, max) => (typeof value === 'string' ? value.trim() : '').substring(0, max);
    const firstName = clean(data && data.firstName, 100);
    const lastName = clean(data && data.lastName, 100);
    const email = clean(data && data.email, 254).toLowerCase();

    if (!firstName || !EMAIL_PATTERN.test(email)) {
      throw new functions.https.HttpsError('invalid-argument', 'Enter your name and a valid email address.');
    }

    // New (or returning after unsubscribing): saved, then a welcome email with an unsubscribe link (email-flows.js).
    const { settings } = await currentMailer();
    await emailFlows.subscribe(db, await mailerFor('newsletter'), { firstName, lastName, email }, {
      FieldValue: admin.firestore.FieldValue, datetime: subscriptionTimestamp(), site: siteUrl(), contact: settings.replyTo
    });

    return { ok: true };
  }));

/**
 * The unsubscribe link in newsletter emails (/unsubscribe?s=…&t=…): no
 * sign-in needed, only the subscriber's own token. data: { s, t }.
 */
exports.unsubscribeNewsletter = functions
  .region(REGION)
  .runWith({ ...APP_CHECK, secrets: MAIL_SECRETS })
  .https.onCall(withErrorLogging('unsubscribeNewsletter', async (data) => {
    try {
      // The "you're unsubscribed" confirmation goes only while newsletter emails are on.
      const send = await mailerFor('newsletter').catch(() => null);
      return await emailFlows.unsubscribe(db, data || {}, { FieldValue: admin.firestore.FieldValue, send, site: siteUrl() });
    } catch (error) {
      if (error.code === 'not-found') throw new functions.https.HttpsError('not-found', "This unsubscribe link isn't valid.");
      throw error;
    }
  }));

/**
 * Sign up (docs/EMAIL.md): one welcome email per new member, while Site
 * Settings → Emails → Sign up is on. It introduces their WIOF Buddy (user's
 * request, 2026-12-18), so while Buddy is open it waits until they reveal
 * theirs (welcomeWithBuddy below); while Buddy is closed it goes at sign-up,
 * without one. email_sent/welcome_{uid} makes sure it goes only once.
 */
const buddyIsOpen = async () => {
  const snap = await db.collection('site_settings').doc('buddy').get();
  return snap.exists && snap.data().enabled === true;
};

exports.welcomeOnSignUp = functions
  .region(REGION)
  .runWith({ secrets: MAIL_SECRETS })
  .auth.user()
  .onCreate(async (user) => {
    try {
      const send = await mailerFor('signup');
      if (!send || await buddyIsOpen()) return;
      const status = await emailFlows.welcomeNewMember(db, send, { uid: user.uid, email: user.email, displayName: user.displayName }, {
        site: siteUrl(), FieldValue: admin.firestore.FieldValue
      });
      console.log(JSON.stringify({ fn: 'welcomeOnSignUp', uid: user.uid, status }));
    } catch (error) {
      console.error('welcomeOnSignUp', user.uid, error.message);
    }
  });

/** A member has just got their buddy (assignBuddy): the welcome email, with it, if they're new and haven't had one. */
exports.welcomeWithBuddy = functions
  .region(REGION)
  .runWith({ secrets: MAIL_SECRETS })
  .firestore.document('users/{uid}')
  .onUpdate(async (change, context) => {
    const before = (change.before.data() || {}).buddy;
    const after = (change.after.data() || {}).buddy;
    if (!after || !after.slug || (before && before.slug)) return;
    const uid = context.params.uid;
    try {
      const send = await mailerFor('signup');
      if (!send) return;
      const [user, species] = await Promise.all([
        admin.auth().getUser(uid),
        db.collection('buddy_species').doc(after.slug).get()
      ]);
      const status = await emailFlows.welcomeNewMember(db, send, {
        uid,
        email: user.email,
        displayName: user.displayName,
        createdAt: new Date(user.metadata.creationTime),
        buddy: species.exists ? { slug: after.slug, ...species.data() } : null
      }, { site: siteUrl(), FieldValue: admin.firestore.FieldValue });
      console.log(JSON.stringify({ fn: 'welcomeWithBuddy', uid, slug: after.slug, status }));
    } catch (error) {
      console.error('welcomeWithBuddy', uid, error.message);
    }
  });

/**
 * Admin → Site Settings → Emails → "Send me a test": one email of the
 * chosen type to the admin's own address, through the current service,
 * whether or not that type is switched on. data: { type }. Gives back the
 * service's error message, to help set up a new service.
 */
exports.sendTestEmail = functions
  .region(REGION)
  .runWith({ ...APP_CHECK, secrets: MAIL_SECRETS })
  .https.onCall(withErrorLogging('sendTestEmail', async (data, context) => {
    await requireAdmin(context);
    const type = String((data && data.type) || '');
    if (!EMAIL_TYPES.includes(type)) throw new functions.https.HttpsError('invalid-argument', 'Choose a type of email.');
    const to = context.auth.token && context.auth.token.email;
    if (!to) throw new functions.https.HttpsError('failed-precondition', 'Your account has no email address.');
    const { send } = await currentMailer();
    const site = siteUrl();
    // The sign-up sample shows a buddy, as a new member would see it.
    const sampleSnap = type === 'signup' ? await db.collection('buddy_species').limit(1).get() : null;
    const sampleBuddy = sampleSnap && !sampleSnap.empty ? { slug: sampleSnap.docs[0].id, ...sampleSnap.docs[0].data() } : null;
    const { certificateEmail, signupEmail, unsubscribeUrl, welcomeEmail } = require('./emails');
    const samples = {
      signup: () => signupEmail({ name: context.auth.token.name || 'Admin', buddy: sampleBuddy }, site),
      newsletter: () => welcomeEmail({ firstName: 'Admin', unsubscribeUrl: unsubscribeUrl('test', 'test', site) }, site),
      certificate: () => certificateEmail({
        certId: 'CE-TEST-TEST', kind: 'participation', programType: 'workshop', programTitle: 'Sample workshop',
        programDate: new Date().toISOString().slice(0, 10), issuer: 'ClimatEnlighten', recipientName: context.auth.token.name || 'Admin'
      }, site)
    };
    const mail = samples[type]();
    try {
      await send({ to, ...mail, subject: `[TEST] ${mail.subject}` });
    } catch (error) {
      throw new functions.https.HttpsError('unavailable', `Couldn't send: ${String(error.message || error).slice(0, 300)}`);
    }
    console.log(JSON.stringify({ fn: 'sendTestEmail', by: context.auth.uid, type }));
    return { ok: true, to };
  }));

/**
 * The element video playlists, cached (youtube-cache.js): served at
 * /api/youtube-playlist?id=… through Firebase Hosting, so the CDN keeps each
 * response for an hour and YouTube is asked at most once an hour per
 * playlist, not once per visitor. Same region on both projects, like
 * socialMetaTags, so firebase.json's rewrite works for both.
 *
 * Needs YOUTUBE_API_KEY (and optionally YOUTUBE_REFERER, the site address the
 * key is restricted to) in functions/.env.<project>. Without it, or when
 * YouTube fails with nothing cached, it answers 503 and the app asks YouTube
 * directly, as before.
 */
exports.youtubePlaylist = functions
  .region(SOCIAL_META_TAGS_REGION)
  .runWith({ memory: '256MB', timeoutSeconds: 30 })
  .https.onRequest(async (req, res) => {
    const id = String(req.query.id || '');
    if (req.method !== 'GET' || !ALLOWED_PLAYLISTS.has(id)) {
      res.status(404).json({ error: 'Unknown playlist' });
      return;
    }
    try {
      const referer = process.env.YOUTUBE_REFERER || (process.env.GCLOUD_PROJECT === 'wiof-staging' ? 'https://wiof-staging.web.app/' : 'https://worldisonefamily.com/');
      const result = await cachedPlaylist(db, id, { key: process.env.YOUTUBE_API_KEY, referer });
      // Browsers keep it 10 minutes, the CDN an hour (a stale copy only 5 minutes, so a fresh one follows soon).
      res.set('Cache-Control', result.source === 'stale' ? 'public, max-age=60, s-maxage=300' : 'public, max-age=600, s-maxage=3600');
      res.json({ videos: result.videos, fetchedAt: result.fetchedAt });
    } catch (error) {
      console.error('youtubePlaylist', id, error.message);
      res.set('Cache-Control', 'no-store');
      res.status(503).json({ error: 'Playlist unavailable' });
    }
  });

exports.socialMetaTags = functions
  .region(SOCIAL_META_TAGS_REGION)
  .runWith({ memory: '256MB', timeoutSeconds: 30 })
  .https.onRequest(async (req, res) => {
  const userAgent = req.headers['user-agent'] || '';
  const originalUrl = `https://${req.hostname}${req.originalUrl}`;

  // Only intercept crawler requests — real users get the SPA index.html
  if (!isCrawler(userAgent)) {
    // Serve the Angular SPA index.html so the app boots and handles routing
    try {
      const https = require('https');
      const indexUrl = `https://${req.hostname}/index.html`;
      https.get(indexUrl, (proxyRes) => {
        res.set('Content-Type', 'text/html');
        // Browsers always revalidate (max-age=0) so nobody keeps an index.html
        // pointing at hashed bundles a newer deploy removed; the CDN still
        // caches it (s-maxage), and Hosting purges that cache on every deploy.
        res.set('Cache-Control', 'public, max-age=0, s-maxage=600');
        proxyRes.pipe(res);
      }).on('error', () => {
        res.status(500).send('Error loading page');
      });
    } catch (e) {
      res.status(500).send('Error loading page');
    }
    return;
  }

  // A Coffee Conversation's own page: /conversation/:id (8.12.0).
  const conversationMatch = req.path.match(/^\/conversation\/([A-Za-z0-9_-]{1,128})\/?$/);
  if (conversationMatch) {
    try {
      const snap = await db.collection('CoffeeConversations').doc(conversationMatch[1]).get();
      if (!snap.exists) {
        res.status(404).send('Conversation not found');
        return;
      }
      const html = metaHtml({ ...conversationMeta(snap.data(), FALLBACK_IMAGE_URL), url: originalUrl });
      res.set('Cache-Control', 'public, max-age=3600');
      res.status(200).send(html);
    } catch (error) {
      console.error('Error serving conversation meta tags:', error);
      res.redirect(originalUrl);
    }
    return;
  }

  // A WIOF Voice item: /voice/:id (9.1.0). Drafts get no preview.
  const voiceMatch = req.path.match(/^\/voice\/([A-Za-z0-9_-]{1,128})\/?$/);
  if (voiceMatch) {
    try {
      const snap = await db.collection('voice_items').doc(voiceMatch[1]).get();
      if (!snap.exists || snap.data().published !== true) {
        res.status(404).send('Not found');
        return;
      }
      const html = metaHtml({ ...voiceMeta(snap.data(), FALLBACK_IMAGE_URL), url: originalUrl });
      res.set('Cache-Control', 'public, max-age=3600');
      res.status(200).send(html);
    } catch (error) {
      console.error('Error serving Voice meta tags:', error);
      res.redirect(originalUrl);
    }
    return;
  }

  // A certificate: /certificate/:id. Only its public part, never the email.
  const certificateMatch = req.path.match(/^\/certificate\/((?:CE|WIOF)-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4})\/?$/);
  if (certificateMatch) {
    try {
      const snap = await db.collection('certificate_public').doc(certificateMatch[1]).get();
      if (!snap.exists) {
        res.status(404).send('Not found');
        return;
      }
      const html = metaHtml({ ...certificateMeta(snap.data(), FALLBACK_IMAGE_URL), url: originalUrl });
      // Short: a fixed name or a revoke should reach previews soon.
      res.set('Cache-Control', 'public, max-age=300');
      res.status(200).send(html);
    } catch (error) {
      console.error('Error serving certificate meta tags:', error);
      res.redirect(originalUrl);
    }
    return;
  }

  // A WIOF Buddy species page: /buddy/:slug. Never names who holds it.
  const buddyMatch = req.path.match(/^\/buddy\/([a-z0-9-]{1,60})\/?$/);
  if (buddyMatch) {
    try {
      const snap = await db.collection('buddy_species').doc(buddyMatch[1]).get();
      if (!snap.exists || snap.data().isActive !== true) {
        res.status(404).send('Not found');
        return;
      }
      const html = metaHtml({ ...buddyMeta(snap.data(), FALLBACK_IMAGE_URL), url: originalUrl });
      res.set('Cache-Control', 'public, max-age=3600');
      res.status(200).send(html);
    } catch (error) {
      console.error('Error serving Buddy meta tags:', error);
      res.redirect(originalUrl);
    }
    return;
  }

  // Extract blog param from URL: /element/:element/blog/:blogParam
  const blogMatch = req.path.match(/\/element\/\w+\/blog\/(.+)/);
  if (!blogMatch) {
    // Not a blog URL — serve SPA
    try {
      const https = require('https');
      const indexUrl = `https://${req.hostname}/index.html`;
      https.get(indexUrl, (proxyRes) => {
        res.set('Content-Type', 'text/html');
        proxyRes.pipe(res);
      }).on('error', () => {
        res.status(500).send('Error loading page');
      });
    } catch (e) {
      res.status(500).send('Error loading page');
    }
    return;
  }

  const blogParam = blogMatch[1];

  try {
    const blog = await getBlog(blogParam);
    if (!blog) {
      res.status(404).send('Blog not found');
      return;
    }

    const imageUrl = blog.imageName
      ? await getImageUrl(blog.imageName)
      : `https://${req.hostname}/assets/banners/home_banner.jpg`;

    const html = generateMetaHtml(blog, imageUrl, originalUrl);
    res.set('Cache-Control', 'public, max-age=3600'); // Cache for 1 hour
    res.status(200).send(html);
  } catch (error) {
    console.error('Error serving meta tags:', error);
    res.redirect(originalUrl);
  }
});

// ─── Daily analytics (8.9.0) ─────────────────────────────────────────────
// One analytics_daily/{YYYY-MM-DD} summary per India-time day for Admin →
// Analytics (functions/daily-stats.js), plus the day's Google Analytics
// traffic when GA4_PROPERTY_ID is set (functions/ga-traffic.js).

const { buildDailyStatsDoc, addDays, istDay } = require('./daily-stats');
const { buildCommunityImpact } = require('./community-impact');

/** "Together this month" on Take Action (community-impact.js): this month, and last month while its days settle. */
const buildCommunity = async (today) => {
  const months = new Set([today.slice(0, 7), addDays(today, -1).slice(0, 7)]);
  for (const month of months) await buildCommunityImpact(db, month, { FieldValue: admin.firestore.FieldValue });
};
const { fetchTraffic } = require('./ga-traffic');

const buildDay = (day) => buildDailyStatsDoc(db, day, {
  fetchTraffic,
  Timestamp: admin.firestore.Timestamp,
  FieldValue: admin.firestore.FieldValue
});

/**
 * Every 3 hours: today so far, and yesterday (late events and GA's own
 * processing delay settle within a day). Two small summaries per run.
 */
exports.buildDailyStats = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 300, memory: '512MB' })
  .pubsub.schedule('every 3 hours')
  .timeZone('Asia/Kolkata')
  .onRun(withTriggerErrorLogging('buildDailyStats', async () => {
    const today = istDay();
    await buildDay(addDays(today, -1));
    await buildDay(today);
    await buildCommunity(today);
    return null;
  }));

/**
 * Admin → Analytics "Refresh": rebuilds today (or `day`), and with `days`
 * (up to 31) that many days back. Admins only.
 */
exports.refreshDailyStats = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 300, memory: '512MB', ...APP_CHECK })
  .https.onCall(withErrorLogging('refreshDailyStats', async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Sign in required.');
    }
    const adminDoc = await db.collection('admins').doc(context.auth.uid).get();
    if (!adminDoc.exists) {
      throw new functions.https.HttpsError('permission-denied', 'Admin privileges required.');
    }
    const last = data && /^\d{4}-\d{2}-\d{2}$/.test(String(data.day || '')) ? data.day : istDay();
    const days = Math.min(Math.max(Number(data && data.days) || 1, 1), 31);
    const built = [];
    for (let i = 0; i < days; i++) {
      const day = addDays(last, -i);
      await buildDay(day);
      built.push(day);
    }
    await buildCommunity(istDay());
    return { built };
  }));
