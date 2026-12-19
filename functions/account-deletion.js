/**
 * "Delete my account" (Settings, and the public /delete-account page).
 *
 * Google Play requires that members who can make an account here can also
 * delete it, with its data, from inside the app and from a web page. This
 * removes everything WIOF keeps about the member, then the sign-in account
 * itself (the caller does that, after this succeeds).
 *
 * Kept, because it holds nothing personal once the member is gone:
 * - their poll votes, with the email and IP address removed (the totals stay right);
 * - community totals (community_impact, analytics_daily, poll_results), which are counts only;
 * - admin audit entries (passport_stamp_audit), written only by admins.
 *
 * Every step is safe to run again, so a member whose deletion was cut off
 * part-way can simply try again.
 */

/** Collections where each of the member's documents carries userId == uid. */
const OWNED_BY_USER_ID = [
  'activity_log',
  'user_saved_content',
  'user_actions',
  'user_action_completions',
  'passport_stamps',
  'passport_challenge_progress',
  'poll_vote_guards',
  'voice_likes',
  'game_scores',
  'Feedback'
];

/** Documents keyed by the member's uid. */
const KEYED_BY_UID = ['user_metrics', 'passport_holders', 'users'];

/** How recently the member must have signed in (Firebase's own rule for deleting an account is 5 minutes). */
const RECENT_SIGN_IN_SECONDS = 10 * 60;

class AccountDeletionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** The member signed in within the last few minutes (auth_time is in seconds). */
function signedInRecently(authTime, nowMs = Date.now()) {
  const t = Number(authTime);
  if (!Number.isFinite(t) || t <= 0) return false;
  return nowMs / 1000 - t <= RECENT_SIGN_IN_SECONDS;
}

async function deleteWhere(db, collection, field, value) {
  let total = 0;
  for (;;) {
    const snap = await db.collection(collection).where(field, '==', value).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    if (snap.size < 400) break;
  }
  return total;
}

/**
 * Deletes the member's data. `deps`:
 *   FieldValue                 firebase-admin FieldValue (to strip emails from poll votes)
 *   releaseBuddy(db, uid)      puts their buddy back in the pool
 *   deleteStoriesOf(db, uid)   removes their buddy story (and its published copy)
 *   deleteAvatars(uid)         removes their uploaded photos from Storage
 */
async function deleteAccountData(db, uid, email, deps) {
  if (!uid) throw new AccountDeletionError('invalid-argument', 'No account given.');
  const admin = await db.collection('admins').doc(uid).get();
  if (admin.exists) {
    throw new AccountDeletionError('failed-precondition', 'Admin accounts are removed by another admin. Please ask one, or write to WIOF.');
  }

  const counts = {};
  // The buddy first: releasing it reads the member's claim.
  counts.buddyReleased = await deps.releaseBuddy(db, uid);
  counts.buddyStory = (await deps.deleteStoriesOf(db, uid)) ? 1 : 0;

  for (const name of OWNED_BY_USER_ID) {
    counts[name] = await deleteWhere(db, name, 'userId', uid);
  }

  const address = String(email || '').trim().toLowerCase();
  counts.Subscriptions = 0;
  counts.pollVotesAnonymised = 0;
  if (address) {
    counts.Subscriptions = await deleteWhere(db, 'Subscriptions', 'email', address);
    const votes = await db.collection('Polls').where('email', '==', address).get();
    const del = deps.FieldValue.delete();
    for (let i = 0; i < votes.docs.length; i += 400) {
      const batch = db.batch();
      votes.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { email: del, ip4: del, ip6: del }));
      await batch.commit();
    }
    counts.pollVotesAnonymised = votes.size;
  }

  counts.photos = await deps.deleteAvatars(uid);

  // The profile last, so nothing above is left without its owner's record mid-way.
  for (const name of KEYED_BY_UID) {
    await db.collection(name).doc(uid).delete();
  }
  await db.collection('email_sent').doc(`welcome_${uid}`).delete();
  return counts;
}

module.exports = { OWNED_BY_USER_ID, KEYED_BY_UID, RECENT_SIGN_IN_SECONDS, AccountDeletionError, signedInRecently, deleteAccountData };
