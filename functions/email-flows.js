/**
 * What happens around each email (docs/EMAIL.md): who gets it, what is
 * recorded, and unsubscribing. The sending itself is emails.js; `send` is
 * injected, so tests never send anything.
 */

const { certificateEmail, newUnsubscribeToken, signupEmail, tokensMatch, unsubscribeUrl, unsubscribedEmail, welcomeEmail } = require('./emails');

const shortError = (e) => String((e && e.message) || e || 'Unknown error').slice(0, 200);

/**
 * Emails one certificate to its person. Records when (emailedAt, emailCount)
 * or why not (emailError) on the private certificate record. Returns
 * 'sent', 'failed', 'revoked' (never emailed) or 'not-found'.
 */
async function sendCertificateEmail(db, send, certId, { FieldValue, site }) {
  const ref = db.collection('certificates').doc(certId);
  const snap = await ref.get();
  if (!snap.exists) return 'not-found';
  const cert = snap.data();
  if (cert.status === 'revoked') return 'revoked';
  try {
    await send({ to: cert.recipientEmail, ...certificateEmail(cert, site) });
    await ref.update({ emailedAt: FieldValue.serverTimestamp(), emailCount: FieldValue.increment(1), emailError: null });
    return 'sent';
  } catch (e) {
    console.error('certificate email failed', certId, shortError(e));
    await ref.update({ emailError: shortError(e), emailErrorAt: FieldValue.serverTimestamp() });
    return 'failed';
  }
}

/** Emails each newly issued certificate, one after another. Returns { [certId]: outcome }. */
async function sendCertificateEmails(db, send, certIds, deps) {
  const out = {};
  for (const id of certIds) out[id] = await sendCertificateEmail(db, send, id, deps);
  return out;
}

/**
 * Newsletter sign-up. A new email is added with an unsubscribe token and
 * welcomed; one that unsubscribed before is subscribed again and welcomed;
 * one already subscribed is left alone (no second welcome). The caller
 * always gets the same answer, so the form can't be used to test whether an
 * email is on the list. A failed welcome email never fails the sign-up.
 */
async function subscribe(db, send, { firstName, lastName, email }, { FieldValue, datetime, site, contact }) {
  const existing = await db.collection('Subscriptions').where('email', '==', email).limit(1).get();
  let id;
  let token;
  if (existing.empty) {
    token = newUnsubscribeToken();
    const ref = await db.collection('Subscriptions').add({ firstName, lastName, email, datetime, unsubscribeToken: token });
    id = ref.id;
  } else {
    const doc = existing.docs[0];
    if (!doc.data().unsubscribed) return { welcomed: false };
    id = doc.id;
    token = doc.data().unsubscribeToken || newUnsubscribeToken();
    await doc.ref.update({ unsubscribed: false, unsubscribedAt: null, resubscribedAt: FieldValue.serverTimestamp(), unsubscribeToken: token });
  }
  if (!send) return { welcomed: false };
  try {
    await send({ to: email, ...welcomeEmail({ firstName, unsubscribeUrl: unsubscribeUrl(id, token, site), contact }, site) });
    await db.collection('Subscriptions').doc(id).update({ welcomedAt: FieldValue.serverTimestamp() });
    return { welcomed: true };
  } catch (e) {
    console.error('welcome email failed', id, shortError(e));
    return { welcomed: false };
  }
}

/**
 * The unsubscribe link: s = the subscriber's doc ID, t = their token.
 * Throws 'not-found' for anything that doesn't match. Unsubscribing twice is
 * fine, and only the first time sends the confirmation (when `send` is
 * given, i.e. newsletter emails are switched on). A failed confirmation
 * never undoes the unsubscribe.
 */
async function unsubscribe(db, { s, t }, { FieldValue, send = null, site }) {
  const id = String(s || '');
  if (!/^[A-Za-z0-9]{1,40}$/.test(id)) throw Object.assign(new Error('not-found'), { code: 'not-found' });
  const ref = db.collection('Subscriptions').doc(id);
  const snap = await ref.get();
  if (!snap.exists || !tokensMatch(snap.data().unsubscribeToken, t)) throw Object.assign(new Error('not-found'), { code: 'not-found' });
  const sub = snap.data();
  if (sub.unsubscribed) return { ok: true };
  await ref.update({ unsubscribed: true, unsubscribedAt: FieldValue.serverTimestamp() });
  if (send) {
    try {
      await send({ to: sub.email, ...unsubscribedEmail({ firstName: sub.firstName }, site) });
    } catch (e) {
      console.error('unsubscribe confirmation failed', id, shortError(e));
    }
  }
  return { ok: true };
}

/** Only people who first signed in this recently get the welcome (so long-time members revealing a buddy don't). */
const WELCOME_MAX_AGE_DAYS = 7;

/**
 * Sign up: welcomes a new member, once ever (email_sent/welcome_{uid},
 * created before sending; removed again if sending fails, so a later try
 * can go). With their buddy when they have one (signupEmail).
 * Returns 'sent', 'skipped' (no email address), 'too-old', 'already' or
 * 'failed'.
 */
async function welcomeNewMember(db, send, { uid, email, displayName, createdAt = null, buddy = null }, { site, FieldValue, now = new Date() }) {
  if (!email) return 'skipped';
  if (createdAt && now - createdAt > WELCOME_MAX_AGE_DAYS * 24 * 60 * 60 * 1000) return 'too-old';
  const marker = db.collection('email_sent').doc(`welcome_${uid}`);
  try {
    await marker.create({ type: 'signup', withBuddy: !!buddy, at: FieldValue.serverTimestamp() });
  } catch (e) {
    if (e && (e.code === 6 || e.code === 'already-exists' || /already exists/i.test(e.message || ''))) return 'already';
    throw e;
  }
  try {
    await send({ to: email, ...signupEmail({ name: displayName, buddy }, site) });
    return 'sent';
  } catch (e) {
    console.error('sign-up welcome failed', uid, shortError(e));
    await marker.delete().catch(() => {});
    return 'failed';
  }
}

module.exports = { sendCertificateEmail, sendCertificateEmails, subscribe, unsubscribe, welcomeNewMember };
