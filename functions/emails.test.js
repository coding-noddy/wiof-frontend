/**
 * Unit tests for emails.js and email-flows.js. Nothing is sent: `send` is a
 * fake that records each email. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { certificateEmail, longDate, makeMailer, siteUrl, tokensMatch, unsubscribeUrl, welcomeEmail } = require('./emails');
const flows = require('./email-flows');

const SITE = 'https://worldisonefamily.com';
const CERT = {
  certId: 'CE-7KQ3-M9XD', kind: 'participation', programType: 'workshop', programTitle: 'Climate <Basics>',
  programDate: '2026-10-31', issuer: 'ClimatEnlighten', recipientName: 'Asha "A" Rao', recipientEmail: 'asha@example.com', status: 'valid'
};

/** A tiny in-memory Firestore: collections of docs, where(==), add, update, get. */
function fakeDb(seed = {}) {
  const data = {};
  for (const [c, docs] of Object.entries(seed)) data[c] = new Map(Object.entries(docs).map(([k, v]) => [k, { ...v }]));
  let n = 0;
  const col = (c) => (data[c] ||= new Map());
  const docRef = (c, id) => ({
    id,
    get: async () => ({ exists: col(c).has(id), id, data: () => col(c).get(id) }),
    update: async (u) => {
      const cur = col(c).get(id);
      for (const [k, v] of Object.entries(u)) cur[k] = v && v.__inc ? (cur[k] || 0) + v.__inc : v;
    }
  });
  return {
    data,
    collection: (c) => ({
      doc: (id) => docRef(c, id),
      add: async (v) => { const id = `sub${++n}`; col(c).set(id, { ...v }); return docRef(c, id); },
      where: (field, op, value) => ({
        limit: () => ({
          get: async () => {
            const docs = [...col(c).entries()].filter(([, v]) => v[field] === value).map(([id, v]) => ({ id, ref: docRef(c, id), data: () => v }));
            return { empty: !docs.length, docs };
          }
        })
      })
    })
  };
}
const FieldValue = { serverTimestamp: () => 'NOW', increment: (n) => ({ __inc: n }) };
const recorder = (fail) => {
  const sent = [];
  const send = async (m) => { if (fail) throw new Error('SMTP down'); sent.push(m); };
  return { sent, send };
};

describe('email templates', () => {
  it('a certificate email names the person, workshop and date, links to it, and escapes HTML', () => {
    const m = certificateEmail(CERT, SITE);
    assert.equal(m.fromName, 'ClimatEnlighten');
    assert.equal(m.subject, 'Your certificate: Climate <Basics>');
    assert.match(m.text, /Dear Asha "A" Rao,/);
    assert.match(m.text, /ClimatEnlighten workshop "Climate <Basics>" on 31 October 2026/);
    assert.match(m.text, /https:\/\/worldisonefamily\.com\/certificate\/CE-7KQ3-M9XD/);
    assert.match(m.html, /href="https:\/\/worldisonefamily\.com\/certificate\/CE-7KQ3-M9XD"/);
    assert.match(m.html, /Climate &lt;Basics&gt;/);
    assert.doesNotMatch(m.html, /<Basics>/);
    assert.match(m.html, /Asha &quot;A&quot; Rao/);
    assert.match(certificateEmail({ ...CERT, kind: 'completion' }, SITE).html, /Certificate of Completion/);
  });

  it('a welcome email carries the unsubscribe link, in the body and the List-Unsubscribe header', () => {
    const url = unsubscribeUrl('abc', 'tok', SITE);
    assert.equal(url, 'https://worldisonefamily.com/unsubscribe?s=abc&t=tok');
    const m = welcomeEmail({ firstName: 'Ravi', unsubscribeUrl: url }, SITE);
    assert.equal(m.fromName, 'World Is One Family');
    assert.match(m.text, /Hi Ravi,/);
    assert.match(m.text, /unsubscribe\?s=abc&t=tok/);
    assert.match(m.html, /unsubscribe\?s=abc&amp;t=tok/);
    assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/worldisonefamily\.com\/unsubscribe\?s=abc&t=tok>, <mailto:/);
  });

  it('dates, sites and tokens', () => {
    assert.equal(longDate('2026-10-31'), '31 October 2026');
    assert.equal(longDate(''), '');
    assert.equal(siteUrl('wiof-staging'), 'https://wiof-staging.web.app');
    assert.equal(siteUrl('wiof-production'), 'https://worldisonefamily.com');
    assert.equal(tokensMatch('abc', 'abc'), true);
    assert.equal(tokensMatch('abc', 'abd'), false);
    assert.equal(tokensMatch('', ''), false);
    assert.equal(tokensMatch(undefined, 'x'), false);
  });
});

describe('makeMailer', () => {
  it('sends from the WIOF Gmail address under the sender name, marking staging emails', async () => {
    const mails = [];
    const transport = { sendMail: async (m) => mails.push(m) };
    await makeMailer({ transport, project: 'wiof-staging' })({ to: 'a@example.com', fromName: 'ClimatEnlighten', subject: 'Hi', text: 't', html: 'h' });
    await makeMailer({ transport, project: 'wiof-production' })({ to: 'a@example.com', subject: 'Hi', text: 't', html: 'h' });
    assert.deepEqual(mails[0].from, { name: 'ClimatEnlighten', address: 'worldisonefamily1@gmail.com' });
    assert.equal(mails[0].subject, '[STAGING] Hi');
    assert.equal(mails[1].subject, 'Hi');
    assert.equal(mails[1].from.name, 'World Is One Family');
  });

  it('fails to send, clearly, until the app password is set', async () => {
    await assert.rejects(makeMailer({ password: '' })({ to: 'a@example.com', subject: 'x' }), /MAIL_APP_PASSWORD/);
  });
});

describe('certificate emails', () => {
  it('emails a valid certificate to its person and records it', async () => {
    const db = fakeDb({ certificates: { [CERT.certId]: CERT } });
    const { sent, send } = recorder();
    assert.equal(await flows.sendCertificateEmail(db, send, CERT.certId, { FieldValue, site: SITE }), 'sent');
    assert.equal(sent[0].to, 'asha@example.com');
    const rec = db.data.certificates.get(CERT.certId);
    assert.equal(rec.emailedAt, 'NOW');
    assert.equal(rec.emailCount, 1);
    await flows.sendCertificateEmail(db, send, CERT.certId, { FieldValue, site: SITE });
    assert.equal(db.data.certificates.get(CERT.certId).emailCount, 2);
  });

  it('never emails a revoked one, and says why a send failed', async () => {
    const db = fakeDb({ certificates: { a: { ...CERT, certId: 'a', status: 'revoked' }, b: { ...CERT, certId: 'b' } } });
    const ok = recorder();
    assert.equal(await flows.sendCertificateEmail(db, ok.send, 'a', { FieldValue, site: SITE }), 'revoked');
    assert.equal(ok.sent.length, 0);
    assert.equal(await flows.sendCertificateEmail(db, recorder(true).send, 'b', { FieldValue, site: SITE }), 'failed');
    assert.equal(db.data.certificates.get('b').emailError, 'SMTP down');
    assert.equal(await flows.sendCertificateEmail(db, ok.send, 'zzz', { FieldValue, site: SITE }), 'not-found');
  });

  it('emails a batch one by one, and one failure does not stop the rest', async () => {
    const db = fakeDb({ certificates: { a: { ...CERT, certId: 'a' }, b: { ...CERT, certId: 'b', recipientEmail: 'b@example.com' } } });
    let calls = 0;
    const send = async () => { if (++calls === 1) throw new Error('first fails'); };
    assert.deepEqual(await flows.sendCertificateEmails(db, send, ['a', 'b'], { FieldValue, site: SITE }), { a: 'failed', b: 'sent' });
  });
});

describe('newsletter sign-up and unsubscribe', () => {
  const who = { firstName: 'Ravi', lastName: 'K', email: 'ravi@example.com' };
  const deps = { FieldValue, datetime: '18/12/2026 9:00', site: SITE };

  it('welcomes a new subscriber once, with a link that unsubscribes them', async () => {
    const db = fakeDb();
    const { sent, send } = recorder();
    assert.deepEqual(await flows.subscribe(db, send, who, deps), { welcomed: true });
    const [[id, doc]] = [...db.data.Subscriptions.entries()];
    assert.ok(doc.unsubscribeToken.length >= 20);
    assert.equal(doc.welcomedAt, 'NOW');
    assert.equal(sent.length, 1);
    assert.ok(sent[0].text.includes(`unsubscribe?s=${id}&t=${encodeURIComponent(doc.unsubscribeToken)}`));
    // Signing up again: nothing new, no second welcome.
    assert.deepEqual(await flows.subscribe(db, send, who, deps), { welcomed: false });
    assert.equal(sent.length, 1);
    assert.equal(db.data.Subscriptions.size, 1);
    // The link unsubscribes; a wrong token doesn't.
    await assert.rejects(flows.unsubscribe(db, { s: id, t: 'wrong' }, { FieldValue }), /not-found/);
    await assert.rejects(flows.unsubscribe(db, { s: '../x', t: doc.unsubscribeToken }, { FieldValue }), /not-found/);
    assert.deepEqual(await flows.unsubscribe(db, { s: id, t: doc.unsubscribeToken }, { FieldValue }), { ok: true });
    assert.equal(db.data.Subscriptions.get(id).unsubscribed, true);
    assert.deepEqual(await flows.unsubscribe(db, { s: id, t: doc.unsubscribeToken }, { FieldValue }), { ok: true });
    // Subscribing again after unsubscribing: back on the list, welcomed again.
    assert.deepEqual(await flows.subscribe(db, send, who, deps), { welcomed: true });
    assert.equal(db.data.Subscriptions.get(id).unsubscribed, false);
    assert.equal(sent.length, 2);
  });

  it("keeps the sign-up when the welcome email can't be sent", async () => {
    const db = fakeDb();
    assert.deepEqual(await flows.subscribe(db, recorder(true).send, who, deps), { welcomed: false });
    assert.equal(db.data.Subscriptions.size, 1);
  });
});
