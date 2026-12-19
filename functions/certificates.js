/**
 * Certificates (docs/CERTIFICATES.md)
 * ===================================
 *
 * A certificate is a record, not an image: an ID, the person's name and
 * email, and the programme they took part in (today a ClimatEnlighten
 * workshop; later a course). The website draws the certificate from the
 * record whenever someone opens it, so nothing is stored as a file.
 *
 *   certificates/{certId}        the full record, with the email. Read by
 *                                admins and by the member signed in with
 *                                that (Google-verified) email.
 *   certificate_public/{certId}  what anyone with the ID may see: name,
 *                                programme, date, status. No email.
 *   certificate_keys/{key}       one per person per programme, so the
 *                                same person can't be issued two.
 *
 *   certificates/{certId}/history/{n}  every change: who, when, what, the
 *                                old name and a revoke's reason. Admins only.
 *
 * All are written only here (an admin calls issueCertificates or
 * updateCertificate). Issued certificates are never deleted: a mistake is
 * revoked, and the public page then says so.
 */

const crypto = require('crypto');
const { sealCode } = require('./certificate-signing');

/** No 0/O or 1/I, so an ID read aloud or typed from paper comes out right. */
const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** CE-… for ClimatEnlighten (9.17.1 on); WIOF-… for the first ones (9.17.0), which still work. */
const ID_RE = /^(CE|WIOF)-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const MAX_RECIPIENTS = 200;
const MAX_NAME = 80;
const MAX_REASON = 300;
const KINDS = ['participation', 'completion'];

/**
 * Where each programme type's details come from, who issues its
 * certificates and who signs them (in order, left to right on the
 * certificate). A course (later) adds an entry here.
 *
 * Workshop certificates are issued by ClimatEnlighten and signed by its two
 * Directors (user's decision, 2026-12-18, correcting "Founder, World Is One
 * Family"). The signatories are copied into each certificate when it's
 * issued, so a later change here doesn't alter certificates already given.
 */
const PROGRAMS = {
  workshop: {
    collection: 'workshops',
    issuer: 'ClimatEnlighten',
    /** Certificate IDs look like CE-7KQ3-M9XD (user's decision, 2026-12-18). */
    idPrefix: 'CE',
    signatories: [
      { name: 'Shivkumar Krishnamoorthy', title: 'Director, ClimatEnlighten' },
      { name: 'Devraj Soni', title: 'Director, ClimatEnlighten' }
    ],
    title: (d) => d.title,
    date: (d) => d.eventDate,
    /** Over once its end time (or the end of its day) has passed, in IST. */
    endsAt: (d) => new Date(`${d.eventDate}T${d.endTime ? `${d.endTime}:00` : '23:59:59'}+05:30`)
  }
};

class CertificateError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** "CE-7KQ3-M9XD": the issuer's prefix, then 32^8 (about a trillion) possible IDs. */
function newCertificateId(prefix = 'CE', randomInt = crypto.randomInt) {
  let s = '';
  for (let i = 0; i < 8; i++) s += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  return `${prefix}-${s.slice(0, 4)}-${s.slice(4)}`;
}

const isCertificateId = (id) => ID_RE.test(String(id || ''));

/** Single spaces, no control characters, at most MAX_NAME characters. */
function cleanName(v) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
}

function cleanEmail(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

function checkName(name) {
  if (name.length < 2) throw new CertificateError('invalid-argument', 'Each person needs a name of at least 2 letters.');
  if (name.length > MAX_NAME) throw new CertificateError('invalid-argument', `Please keep names under ${MAX_NAME} characters.`);
}

/** The guard doc that stops the same person getting two certificates for one programme. */
function keyFor(programType, programId, email) {
  const hash = crypto.createHash('sha256').update(email).digest('hex').slice(0, 32);
  return `${programType}__${programId}__${hash}`;
}

/** The fields everyone may see, copied to certificate_public. */
function publicPart(cert) {
  return {
    certId: cert.certId,
    kind: cert.kind,
    programType: cert.programType,
    programTitle: cert.programTitle,
    programDate: cert.programDate,
    issuer: cert.issuer,
    recipientName: cert.recipientName,
    status: cert.status,
    signatories: Array.isArray(cert.signatories) ? cert.signatories : null,
    signatoryName: cert.signatoryName || null,
    signatoryTitle: cert.signatoryTitle || null,
    signature: cert.signature || null,
    sealCode: cert.sealCode || null,
    issuedAt: cert.issuedAt
  };
}

/** The signature and seal code for a certificate's current details. */
function signed(cert, sign) {
  const signature = sign(cert);
  return { signature, sealCode: sealCode(signature.value) };
}

/** The programme's doc and details, or a CertificateError. */
async function loadProgram(db, programType, programId, now) {
  const program = PROGRAMS[programType];
  if (!program) throw new CertificateError('invalid-argument', 'Certificates can only be issued for workshops for now.');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(programId || ''))) throw new CertificateError('invalid-argument', 'Choose a workshop first.');
  const snap = await db.collection(program.collection).doc(programId).get();
  if (!snap.exists) throw new CertificateError('not-found', 'That workshop no longer exists.');
  const d = snap.data();
  if (now < program.endsAt(d)) throw new CertificateError('failed-precondition', "That workshop hasn't happened yet. Issue certificates after it ends.");
  return { title: String(program.title(d) || '').trim(), date: String(program.date(d) || ''), issuer: program.issuer, signatories: program.signatories, idPrefix: program.idPrefix };
}

/**
 * Issues certificates for one programme. data: { programType, programId,
 * kind, recipients: [{ name, email }] }. Each person is handled on their
 * own, so one bad row doesn't stop the rest; the result says what happened
 * to each: issued, exists (already has one: its ID), or invalid (why).
 */
async function issueCertificates(db, admin, data, { FieldValue, sign, now = new Date(), newId = newCertificateId }) {
  if (typeof sign !== 'function') throw new CertificateError('failed-precondition', 'Certificate signing is not set up yet.');
  const programType = String((data && data.programType) || '');
  const programId = String((data && data.programId) || '');
  const kind = String((data && data.kind) || 'participation');
  if (!KINDS.includes(kind)) throw new CertificateError('invalid-argument', 'Choose participation or completion.');
  const recipients = Array.isArray(data && data.recipients) ? data.recipients : [];
  if (!recipients.length) throw new CertificateError('invalid-argument', 'Add at least one person.');
  if (recipients.length > MAX_RECIPIENTS) throw new CertificateError('invalid-argument', `Please issue at most ${MAX_RECIPIENTS} at a time.`);
  const program = await loadProgram(db, programType, programId, now);

  const results = [];
  const seen = new Set();
  for (const r of recipients) {
    const name = cleanName(r && r.name);
    const email = cleanEmail(r && r.email);
    const row = { name, email };
    try {
      checkName(name);
      if (email.length > 254 || !EMAIL_RE.test(email)) throw new CertificateError('invalid-argument', 'Not a valid email address.');
      if (seen.has(email)) throw new CertificateError('invalid-argument', 'This email is in the list twice.');
      seen.add(email);
    } catch (e) {
      results.push({ ...row, status: 'invalid', reason: e.message });
      continue;
    }
    const keyRef = db.collection('certificate_keys').doc(keyFor(programType, programId, email));
    const outcome = await db.runTransaction(async (tx) => {
      const key = await tx.get(keyRef);
      if (key.exists) return { status: 'exists', certId: key.data().certId };
      // A clash in a trillion IDs is very unlikely; try a few before giving up.
      for (let attempt = 0; attempt < 5; attempt++) {
        const certId = newId(program.idPrefix);
        const certRef = db.collection('certificates').doc(certId);
        if ((await tx.get(certRef)).exists) continue;
        const cert = {
          certId, kind, programType, programId,
          programTitle: program.title, programDate: program.date, issuer: program.issuer,
          recipientName: name, recipientEmail: email,
          signatories: program.signatories.map((x) => ({ ...x })),
          status: 'valid', source: 'manual',
          issuedAt: FieldValue.serverTimestamp(), issuedBy: admin.uid, issuedByEmail: admin.email || null,
          updatedAt: FieldValue.serverTimestamp()
        };
        Object.assign(cert, signed(cert, sign));
        tx.set(certRef, cert);
        tx.set(db.collection('certificate_public').doc(certId), publicPart(cert));
        tx.set(keyRef, { certId, programType, programId, createdAt: FieldValue.serverTimestamp() });
        return { status: 'issued', certId };
      }
      throw new CertificateError('aborted', 'Could not make a new certificate ID. Please try again.');
    });
    results.push({ ...row, ...outcome });
  }
  return {
    issued: results.filter((r) => r.status === 'issued').length,
    exists: results.filter((r) => r.status === 'exists').length,
    invalid: results.filter((r) => r.status === 'invalid').length,
    results
  };
}

/**
 * Changes one certificate. data: { certId, action: rename|revoke|restore,
 * name?, reason? }. Rename fixes a spelling; revoke withdraws it (the
 * public page then says it was revoked); restore undoes a revoke. Each change
 * leaves a line in the certificate's history, in the same transaction. The
 * reason goes only there: the recipient can read the certificate's record.
 */
async function updateCertificate(db, admin, data, { FieldValue, sign }) {
  const certId = String((data && data.certId) || '');
  const action = String((data && data.action) || '');
  if (!isCertificateId(certId)) throw new CertificateError('invalid-argument', 'Not a certificate ID.');
  const certRef = db.collection('certificates').doc(certId);
  const publicRef = db.collection('certificate_public').doc(certId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(certRef);
    if (!snap.exists) throw new CertificateError('not-found', 'No certificate has that ID.');
    const before = snap.data();
    const entry = { action, at: FieldValue.serverTimestamp(), by: admin.uid, byEmail: admin.email || null };
    const changes = { updatedAt: FieldValue.serverTimestamp(), updatedBy: admin.uid };
    const publicChanges = {};
    if (action === 'rename') {
      const name = cleanName(data.name);
      checkName(name);
      changes.recipientName = publicChanges.recipientName = name;
      Object.assign(entry, { from: before.recipientName, to: name, oldSealCode: before.sealCode || null });
      // The name is part of what's signed: sign it again (new seal; same ID and link).
      if (typeof sign !== 'function') throw new CertificateError('failed-precondition', 'Certificate signing is not set up yet.');
      const re = signed({ ...snap.data(), recipientName: name }, sign);
      changes.signature = publicChanges.signature = re.signature;
      changes.sealCode = publicChanges.sealCode = re.sealCode;
    } else if (action === 'revoke') {
      const reason = cleanName(data.reason).slice(0, MAX_REASON);
      changes.status = publicChanges.status = 'revoked';
      changes.revokedAt = FieldValue.serverTimestamp();
      changes.revokeReason = null;
      entry.reason = reason || null;
    } else if (action === 'restore') {
      changes.status = publicChanges.status = 'valid';
      changes.revokedAt = null;
      changes.revokeReason = null;
    } else {
      throw new CertificateError('invalid-argument', 'Unknown change.');
    }
    tx.update(certRef, changes);
    tx.update(publicRef, publicChanges);
    tx.set(certRef.collection('history').doc(), entry);
    return { ok: true, certId, status: changes.status || snap.data().status, recipientName: changes.recipientName || snap.data().recipientName };
  });
}

/**
 * Signs certificates issued before signing existed: adds today's
 * signatories (unless it already names one), then signs. Already-signed
 * ones are left alone, signatories and all. Returns how many were signed.
 */
async function signUnsigned(db, { FieldValue, sign }) {
  if (typeof sign !== 'function') throw new CertificateError('failed-precondition', 'Certificate signing is not set up yet.');
  const snap = await db.collection('certificates').get();
  let count = 0;
  for (const doc of snap.docs) {
    const c = doc.data();
    if (c.signature && c.signature.value) continue;
    const program = PROGRAMS[c.programType];
    const who = c.signatoryName || Array.isArray(c.signatories) || !program
      ? {}
      : { signatories: program.signatories.map((x) => ({ ...x })) };
    const s = signed({ ...c, ...who }, sign);
    const changes = { ...who, signature: s.signature, sealCode: s.sealCode };
    await db.collection('certificates').doc(doc.id).update({ ...changes, updatedAt: FieldValue.serverTimestamp() });
    await db.collection('certificate_public').doc(doc.id).update(changes);
    count++;
  }
  return { signed: count };
}

module.exports = {
  CertificateError,
  signUnsigned,
  KINDS,
  MAX_RECIPIENTS,
  PROGRAMS,
  cleanEmail,
  cleanName,
  isCertificateId,
  issueCertificates,
  keyFor,
  newCertificateId,
  publicPart,
  updateCertificate
};
