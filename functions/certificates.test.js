/**
 * Unit tests for certificates.js. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  CertificateError, PROGRAMS, cleanName, isCertificateId, issueCertificates, keyFor, newCertificateId, signUnsigned, updateCertificate
} = require('./certificates');
const { makeSigner, verifySignature } = require('./certificate-signing');
const { TEST_PRIVATE_KEY, TEST_PUBLIC_KEY } = require('./certificate-signing.fixture');

const sign = makeSigner(TEST_PRIVATE_KEY, 'test');

const FieldValue = { serverTimestamp: () => 'now' };
const ADMIN = { uid: 'a1', email: 'admin@wiof.org' };

/** A Firestore stand-in with the calls certificates.js makes, transactions included. */
function fakeDb(seed) {
  const data = {};
  for (const [name, docs] of Object.entries(seed)) data[name] = new Map(Object.entries(docs).map(([id, d]) => [id, { ...d }]));
  const col = (name) => data[name] || (data[name] = new Map());
  const ref = (name, id) => ({ name, id });
  let auto = 0;
  const read = (r) => {
    const d = col(r.name).get(r.id);
    return { id: r.id, exists: d !== undefined, data: () => (d === undefined ? undefined : { ...d }) };
  };
  return {
    data,
    collection: (name) => ({
      get: async () => ({ docs: [...col(name).keys()].map((id) => read(ref(name, id))) }),
      doc: (id) => ({
        ...ref(name, id),
        collection: (child) => ({ doc: () => ref(`${name}/${id}/${child}`, `h${++auto}`) }),
        get: async () => read(ref(name, id)),
        update: async (d) => col(name).set(id, { ...col(name).get(id), ...d })
      })
    }),
    runTransaction: async (fn) => {
      const writes = [];
      const tx = {
        get: async (r) => read(r),
        set: (r, d) => writes.push(() => col(r.name).set(r.id, { ...d })),
        update: (r, d) => writes.push(() => {
          if (!col(r.name).has(r.id)) throw new Error(`no doc ${r.name}/${r.id}`);
          col(r.name).set(r.id, { ...col(r.name).get(r.id), ...d });
        })
      };
      const result = await fn(tx);
      writes.forEach((w) => w());
      return result;
    }
  };
}

const seed = () => ({
  workshops: {
    w1: { title: 'Foundations of Sustainability', eventDate: '2026-10-20', startTime: '17:00', endTime: '19:00' },
    future: { title: 'Carbon Basics', eventDate: '2027-03-01', endTime: '19:00' }
  }
});
const AFTER = new Date('2026-12-17T10:00:00Z');

describe('newCertificateId', () => {
  it('makes IDs like CE-7KQ3-M9XD without 0, O, 1 or I', () => {
    for (let i = 0; i < 200; i++) {
      const id = newCertificateId();
      assert.match(id, /^CE-/);
      assert.ok(isCertificateId(id), id);
      assert.doesNotMatch(id.slice(3), /[01OI]/);
    }
    assert.equal(isCertificateId('CE-0000-AAAA'), false);
    assert.equal(isCertificateId('ce-7kq3-m9xd'), false);
    assert.equal(isCertificateId('XX-7KQ3-M9XD'), false);
  });

  it('still accepts the first WIOF-… IDs', () => {
    assert.equal(isCertificateId('WIOF-7KQ3-M9XD'), true);
    assert.equal(isCertificateId('WIOF-0000-AAAA'), false);
    assert.equal(isCertificateId('wiof-7kq3-m9xd'), false);
  });
});

describe('cleanName', () => {
  it('tidies spaces and strips control characters and angle brackets', () => {
    assert.equal(cleanName('  Asha   Rao \n'), 'Asha Rao');
    assert.equal(cleanName('<b>Ben</b>'), 'b Ben /b');
    assert.equal(cleanName('प्रिया शर्मा'), 'प्रिया शर्मा');
  });
});

describe('issueCertificates', () => {
  it('issues one per person, with a public copy that has no email', async () => {
    const db = fakeDb(seed());
    const res = await issueCertificates(db, ADMIN, {
      programType: 'workshop', programId: 'w1', kind: 'participation',
      recipients: [{ name: 'Asha Rao', email: ' Asha@Example.com ' }, { name: 'Ben', email: 'ben@example.com' }]
    }, { FieldValue, sign, now: AFTER });
    assert.equal(res.issued, 2);
    const id = res.results[0].certId;
    assert.match(id, /^CE-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    assert.ok(isCertificateId(id));
    const cert = db.data.certificates.get(id);
    assert.equal(cert.recipientEmail, 'asha@example.com');
    assert.equal(cert.programTitle, 'Foundations of Sustainability');
    assert.equal(cert.programDate, '2026-10-20');
    assert.equal(cert.issuer, 'ClimatEnlighten');
    assert.equal(cert.status, 'valid');
    assert.equal(cert.issuedBy, 'a1');
    const pub = db.data.certificate_public.get(id);
    assert.equal(pub.recipientName, 'Asha Rao');
    assert.equal(pub.recipientEmail, undefined);
    assert.equal(pub.programId, undefined);
    assert.equal(db.data.certificate_keys.get(keyFor('workshop', 'w1', 'asha@example.com')).certId, id);
  });

  it("signs each one in the names of ClimatEnlighten's two Directors, verifiable from the public copy alone", async () => {
    const db = fakeDb(seed());
    const res = await issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [{ name: 'Asha Rao', email: 'asha@example.com' }] }, { FieldValue, sign, now: AFTER });
    const pub = db.data.certificate_public.get(res.results[0].certId);
    assert.equal(pub.issuer, 'ClimatEnlighten');
    assert.deepEqual(pub.signatories, [
      { name: 'Shivkumar Krishnamoorthy', title: 'Director, ClimatEnlighten' },
      { name: 'Devraj Soni', title: 'Director, ClimatEnlighten' }
    ]);
    assert.notEqual(pub.signatories, PROGRAMS.workshop.signatories, 'a copy, not the shared list');
    assert.equal(pub.signatoryName, null);
    assert.equal(pub.signature.alg, 'Ed25519');
    assert.match(pub.sealCode, /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    assert.equal(verifySignature(pub, pub.signature, TEST_PUBLIC_KEY), true);
  });

  it('refuses to issue without a signing key', async () => {
    const db = fakeDb(seed());
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [{ name: 'Asha', email: 'asha@example.com' }] }, { FieldValue, now: AFTER }), /signing is not set up/);
  });

  it("doesn't issue a second one to the same person for the same workshop", async () => {
    const db = fakeDb(seed());
    const first = await issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [{ name: 'Asha', email: 'asha@example.com' }] }, { FieldValue, sign, now: AFTER });
    const again = await issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [{ name: 'Asha R', email: 'ASHA@example.com' }] }, { FieldValue, sign, now: AFTER });
    assert.equal(again.issued, 0);
    assert.equal(again.exists, 1);
    assert.equal(again.results[0].certId, first.results[0].certId);
    assert.equal(db.data.certificates.size, 1);
  });

  it('reports bad rows and carries on with the rest', async () => {
    const db = fakeDb(seed());
    const res = await issueCertificates(db, ADMIN, {
      programType: 'workshop', programId: 'w1',
      recipients: [
        { name: 'A', email: 'a@example.com' },
        { name: 'No Email', email: 'not-an-email' },
        { name: 'Cara', email: 'cara@example.com' },
        { name: 'Cara Again', email: 'Cara@example.com' }
      ]
    }, { FieldValue, sign, now: AFTER });
    assert.deepEqual(res.results.map((r) => r.status), ['invalid', 'invalid', 'issued', 'invalid']);
    assert.match(res.results[0].reason, /at least 2/);
    assert.match(res.results[3].reason, /twice/);
    assert.equal(res.issued, 1);
  });

  it('refuses a workshop that has not ended, a missing one, and other programme types', async () => {
    const db = fakeDb(seed());
    const one = [{ name: 'Asha', email: 'asha@example.com' }];
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'future', recipients: one }, { FieldValue, sign, now: AFTER }), /hasn't happened yet/);
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'gone', recipients: one }, { FieldValue, sign, now: AFTER }), /no longer exists/);
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'course', programId: 'w1', recipients: one }, { FieldValue, sign, now: AFTER }), /only be issued for workshops/);
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [] }, { FieldValue, sign, now: AFTER }), /at least one/);
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', kind: 'gold', recipients: one }, { FieldValue, sign, now: AFTER }), CertificateError);
  });

  it('counts the workshop as over only after its end time in India', async () => {
    const db = fakeDb(seed());
    const one = [{ name: 'Asha', email: 'asha@example.com' }];
    // 19:00 IST on 20 Oct is 13:30 UTC.
    await assert.rejects(issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: one }, { FieldValue, sign, now: new Date('2026-10-20T13:29:00Z') }), /hasn't happened/);
    const ok = await issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: one }, { FieldValue, sign, now: new Date('2026-10-20T13:31:00Z') });
    assert.equal(ok.issued, 1);
  });

  it('tries a new ID when one is already taken', async () => {
    const db = fakeDb({ ...seed(), certificates: { 'WIOF-AAAA-2222': { certId: 'WIOF-AAAA-2222' } } });
    const ids = ['WIOF-AAAA-2222', 'WIOF-AAAA-3333'];
    const res = await issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [{ name: 'Asha', email: 'asha@example.com' }] }, { FieldValue, sign, now: AFTER, newId: () => ids.shift() });
    assert.equal(res.results[0].certId, 'WIOF-AAAA-3333');
  });
});

describe('updateCertificate', () => {
  async function issued() {
    const db = fakeDb(seed());
    const res = await issueCertificates(db, ADMIN, { programType: 'workshop', programId: 'w1', recipients: [{ name: 'Asha Roa', email: 'asha@example.com' }] }, { FieldValue, sign, now: AFTER });
    return { db, id: res.results[0].certId };
  }

  it('fixes the name on both copies', async () => {
    const { db, id } = await issued();
    await updateCertificate(db, ADMIN, { certId: id, action: 'rename', name: 'Asha Rao' }, { FieldValue, sign });
    assert.equal(db.data.certificates.get(id).recipientName, 'Asha Rao');
    assert.equal(db.data.certificate_public.get(id).recipientName, 'Asha Rao');
    const pub = db.data.certificate_public.get(id);
    assert.equal(verifySignature(pub, pub.signature, TEST_PUBLIC_KEY), true, 'signed again with the new name');
    const [entry] = [...db.data[`certificates/${id}/history`].values()];
    assert.deepEqual({ action: entry.action, by: entry.by, byEmail: entry.byEmail, from: entry.from, to: entry.to }, { action: 'rename', by: 'a1', byEmail: 'admin@wiof.org', from: 'Asha Roa', to: 'Asha Rao' });
    await assert.rejects(updateCertificate(db, ADMIN, { certId: id, action: 'rename', name: ' ' }, { FieldValue }), /at least 2/);
  });

  it('revokes and restores, keeping the reason private', async () => {
    const { db, id } = await issued();
    await updateCertificate(db, ADMIN, { certId: id, action: 'revoke', reason: 'Issued by mistake' }, { FieldValue, sign });
    assert.equal(db.data.certificates.get(id).status, 'revoked');
    assert.equal(db.data.certificates.get(id).revokeReason, null, 'the recipient can read this record');
    assert.equal([...db.data[`certificates/${id}/history`].values()][0].reason, 'Issued by mistake');
    assert.equal(db.data.certificate_public.get(id).status, 'revoked');
    assert.equal(db.data.certificate_public.get(id).revokeReason, undefined);
    await updateCertificate(db, ADMIN, { certId: id, action: 'restore' }, { FieldValue, sign });
    assert.equal(db.data.certificate_public.get(id).status, 'valid');
    assert.deepEqual([...db.data[`certificates/${id}/history`].values()].map((h) => h.action), ['revoke', 'restore']);
  });

  it('rejects unknown IDs and actions', async () => {
    const { db, id } = await issued();
    await assert.rejects(updateCertificate(db, ADMIN, { certId: 'nope', action: 'revoke' }, { FieldValue }), /Not a certificate ID/);
    await assert.rejects(updateCertificate(db, ADMIN, { certId: 'WIOF-ZZZZ-ZZZZ', action: 'revoke' }, { FieldValue }), /No certificate/);
    await assert.rejects(updateCertificate(db, ADMIN, { certId: id, action: 'delete' }, { FieldValue }), /Unknown change/);
  });
});

describe('signUnsigned', () => {
  it("adds today's signatories and signs certificates issued before signing, and leaves signed ones alone", async () => {
    const old = { certId: 'WIOF-AAAA-BBBB', kind: 'participation', programType: 'workshop', programTitle: 'T', programDate: '2026-10-20', issuer: 'ClimatEnlighten', recipientName: 'Asha', status: 'valid' };
    const db = fakeDb({ certificates: { [old.certId]: { ...old, recipientEmail: 'asha@example.com' } }, certificate_public: { [old.certId]: { ...old } } });
    assert.deepEqual(await signUnsigned(db, { FieldValue, sign }), { signed: 1 });
    const pub = db.data.certificate_public.get(old.certId);
    assert.deepEqual(pub.signatories, PROGRAMS.workshop.signatories);
    assert.equal(verifySignature(pub, pub.signature, TEST_PUBLIC_KEY), true);
    assert.deepEqual(await signUnsigned(db, { FieldValue, sign }), { signed: 0 });
  });

  it('keeps the one signatory of a certificate that already names one (format 1)', async () => {
    const old = { certId: 'WIOF-CCCC-DDDD', kind: 'participation', programType: 'workshop', programTitle: 'T', programDate: '2026-10-20', issuer: 'ClimatEnlighten', recipientName: 'Ravi', status: 'valid', signatoryName: 'Shivkumar Krishnamoorthy', signatoryTitle: 'Founder, World Is One Family' };
    const db = fakeDb({ certificates: { [old.certId]: { ...old, recipientEmail: 'ravi@example.com' } }, certificate_public: { [old.certId]: { ...old } } });
    assert.deepEqual(await signUnsigned(db, { FieldValue, sign }), { signed: 1 });
    const pub = db.data.certificate_public.get(old.certId);
    assert.equal(pub.signatories, undefined);
    assert.equal(pub.signatoryName, 'Shivkumar Krishnamoorthy');
    assert.equal(verifySignature(pub, pub.signature, TEST_PUBLIC_KEY), true);
  });

  it('a rename of an older certificate re-signs it in its own format', async () => {
    const old = { certId: 'WIOF-EEEE-FFFF', kind: 'participation', programType: 'workshop', programTitle: 'T', programDate: '2026-10-20', issuer: 'ClimatEnlighten', recipientName: 'Ravi', status: 'valid', signatoryName: 'Shivkumar Krishnamoorthy', signatoryTitle: 'Founder, World Is One Family' };
    const db = fakeDb({ certificates: { [old.certId]: { ...old, recipientEmail: 'ravi@example.com' } }, certificate_public: { [old.certId]: { ...old } } });
    await updateCertificate(db, ADMIN, { certId: old.certId, action: 'rename', name: 'Ravi Kumar' }, { FieldValue, sign });
    const pub = db.data.certificate_public.get(old.certId);
    assert.equal(pub.recipientName, 'Ravi Kumar');
    assert.equal(verifySignature(pub, pub.signature, TEST_PUBLIC_KEY), true);
  });
});
