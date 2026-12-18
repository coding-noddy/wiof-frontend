/**
 * What happens around each email (docs/EMAIL.md): who gets it, what is
 * recorded, and unsubscribing. The sending itself is emails.js; `send` is
 * injected, so tests never send anything.
 */

const { certificateEmail, newUnsubscribeToken, tokensMatch, unsubscribeUrl, welcomeEmail } = require('./emails');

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
async function subscribe(db, send, { firstName, lastName, email }, { FieldValue, datetime, site }) {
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
    await send({ to: email, ...welcomeEmail({ firstName, unsubscribeUrl: unsubscribeUrl(id, token, site) }, site) });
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
 * fine.
 */
async function unsubscribe(db, { s, t }, { FieldValue }) {
  const id = String(s || '');
  if (!/^[A-Za-z0-9]{1,40}$/.test(id)) throw Object.assign(new Error('not-found'), { code: 'not-found' });
  const ref = db.collection('Subscriptions').doc(id);
  const snap = await ref.get();
  if (!snap.exists || !tokensMatch(snap.data().unsubscribeToken, t)) throw Object.assign(new Error('not-found'), { code: 'not-found' });
  if (!snap.data().unsubscribed) await ref.update({ unsubscribed: true, unsubscribedAt: FieldValue.serverTimestamp() });
  return { ok: true };
}

module.exports = { sendCertificateEmail, sendCertificateEmails, subscribe, unsubscribe };
