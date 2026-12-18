/**
 * Unit tests for emails.js and email-flows.js. Nothing is sent: `send` is a
 * fake that records each email. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { certificateEmail, longDate, makeMailer, signupEmail, siteUrl, tokensMatch, unsubscribeUrl, unsubscribedEmail, welcomeEmail } = require('./emails');
const { DEFAULT_EMAIL_SETTINGS, EMAIL_TYPES, makeSettingsLoader, normaliseEmailSettings } = require('./email-settings');
const { createProvider } = require('./mail-providers');
const { createSmtpProvider } = require('./mail-providers/smtp');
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
  const settings = normaliseEmailSettings({ fromAddress: 'hello@example.org', replyTo: 'reply@example.org' });
  it('sends from the settings address under the sender name, marking staging emails', async () => {
    const mails = [];
    const provider = { send: async (m) => mails.push(m) };
    await makeMailer({ settings, provider, project: 'wiof-staging' })({ to: 'a@example.com', fromName: 'ClimatEnlighten', subject: 'Hi', text: 't', html: 'h' });
    await makeMailer({ settings, provider, project: 'wiof-production' })({ to: 'a@example.com', subject: 'Hi', text: 't', html: 'h' });
    assert.deepEqual(mails[0].from, { name: 'ClimatEnlighten', address: 'hello@example.org' });
    assert.equal(mails[0].replyTo, 'reply@example.org');
    assert.equal(mails[0].subject, '[STAGING] Hi');
    assert.equal(mails[1].subject, 'Hi');
    assert.equal(mails[1].from.name, 'World Is One Family');
  });

  it('fails to send, clearly, until the password is set or with an unknown service', async () => {
    await assert.rejects(makeMailer({ settings, password: '' })({ to: 'a@example.com', subject: 'x' }), /MAIL_PASSWORD/);
    assert.throws(() => createProvider({ ...settings, provider: 'pigeon' }, 'pw'), /Unknown email provider "pigeon"/);
  });

  it('the SMTP provider passes the server settings and the message to nodemailer', async () => {
    let options; const sent = [];
    const fakeNodemailer = { createTransport: (o) => { options = o; return { sendMail: async (m) => sent.push(m) }; } };
    const p = createSmtpProvider({ host: 'smtp-relay.brevo.com', port: 587, secure: false, user: 'u', password: 'ab cd ef' }, fakeNodemailer);
    await p.send({ from: { name: 'X', address: 'x@example.org' }, replyTo: 'r@example.org', to: 't@example.com', subject: 'S', text: 'T', html: 'H' });
    assert.equal(options.host, 'smtp-relay.brevo.com');
    assert.equal(options.port, 587);
    assert.equal(options.secure, false);
    assert.deepEqual(options.auth, { user: 'u', pass: 'abcdef' });
    assert.equal(sent[0].to, 't@example.com');
    assert.equal(sent[0].replyTo, 'r@example.org');
  });
});

describe('email settings', () => {
  it('fills in the defaults: Gmail, certificates and newsletter on, sign-up off', () => {
    const s = normaliseEmailSettings(null);
    assert.deepEqual(s.types, { signup: false, newsletter: true, certificate: true });
    assert.equal(s.provider, 'smtp');
    assert.deepEqual(s.smtp, { host: 'smtp.gmail.com', port: 465, secure: true, user: 'worldisonefamily1@gmail.com' });
    assert.equal(s.fromAddress, 'worldisonefamily1@gmail.com');
    assert.deepEqual(EMAIL_TYPES, ['signup', 'newsletter', 'certificate']);
    assert.equal(DEFAULT_EMAIL_SETTINGS.types.signup, false);
  });

  it('keeps valid admin choices and ignores malformed ones', () => {
    const s = normaliseEmailSettings({
      types: { signup: true, certificate: 'yes' },
      smtp: { host: ' smtp-relay.brevo.com ', port: 587, user: 'me@example.org' },
      fromAddress: 'hello@example.org'
    });
    assert.deepEqual(s.types, { signup: true, newsletter: true, certificate: true });
    assert.deepEqual(s.smtp, { host: 'smtp-relay.brevo.com', port: 587, secure: false, user: 'me@example.org' });
    assert.equal(s.replyTo, 'hello@example.org', 'replies go to the from address unless set');
    assert.equal(normaliseEmailSettings({ smtp: { port: 99999 } }).smtp.port, 465);
  });

  it('reads site_settings/email once a minute', async () => {
    let reads = 0;
    const db = { collection: () => ({ doc: () => ({ get: async () => { reads++; return { exists: true, data: () => ({ types: { signup: true } }) }; } }) }) };
    const load = makeSettingsLoader(db);
    assert.equal((await load()).types.signup, true);
    await load();
    assert.equal(reads, 1);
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

  it('confirms an unsubscribe by email once, only when a sender is given', async () => {
    const db = fakeDb();
    const { sent, send } = recorder();
    await flows.subscribe(db, send, who, deps);
    const [[id, doc]] = [...db.data.Subscriptions.entries()];
    await flows.unsubscribe(db, { s: id, t: doc.unsubscribeToken }, { FieldValue, send, site: SITE });
    assert.equal(sent.length, 2);
    assert.equal(sent[1].subject, "You're unsubscribed");
    assert.equal(sent[1].to, 'ravi@example.com');
    await flows.unsubscribe(db, { s: id, t: doc.unsubscribeToken }, { FieldValue, send, site: SITE });
    assert.equal(sent.length, 2, 'no second confirmation');
    // Newsletter emails off: no welcome, but the link still works.
    const db2 = fakeDb();
    assert.deepEqual(await flows.subscribe(db2, null, who, deps), { welcomed: false });
    const [[id2, doc2]] = [...db2.data.Subscriptions.entries()];
    assert.deepEqual(await flows.unsubscribe(db2, { s: id2, t: doc2.unsubscribeToken }, { FieldValue, send: null, site: SITE }), { ok: true });
  });

  it("keeps the sign-up when the welcome email can't be sent", async () => {
    const db = fakeDb();
    assert.deepEqual(await flows.subscribe(db, recorder(true).send, who, deps), { welcomed: false });
    assert.equal(db.data.Subscriptions.size, 1);
  });
});

describe('sign-up welcome', () => {
  /** A db with just email_sent, whose create() fails when the doc exists, like Firestore's. */
  const markerDb = () => {
    const docs = new Map();
    return {
      docs,
      collection: () => ({
        doc: (id) => ({
          create: async (v) => { if (docs.has(id)) throw Object.assign(new Error('Document already exists'), { code: 6 }); docs.set(id, v); },
          delete: async () => { docs.delete(id); }
        })
      })
    };
  };
  const BUDDY = { slug: 'aardvark', commonName: 'Aardvark', scientificName: 'Orycteropus afer', region: 'Africa', iucn: { label: 'Least Concern' }, photo: { og: 'https://x/og.jpg', author: 'Kelly Abram', licence: 'CC BY 4.0' } };
  const deps = { site: SITE, FieldValue, now: new Date('2027-01-01T10:00:00Z') };

  it('welcomes a new member once, with their buddy when they have one', async () => {
    const db = markerDb();
    const { sent, send } = recorder();
    const who = { uid: 'u1', email: 'ravi@example.com', displayName: 'Ravi Kumar', createdAt: new Date('2027-01-01T09:00:00Z'), buddy: BUDDY };
    assert.equal(await flows.welcomeNewMember(db, send, who, deps), 'sent');
    assert.equal(sent[0].subject, 'Welcome to World Is One Family, and meet your Aardvark');
    assert.match(sent[0].text, /^Hi Ravi,/);
    assert.match(sent[0].text, /Meet your WIOF Buddy: the Aardvark \(Orycteropus afer\), Africa · Least Concern\./);
    assert.match(sent[0].text, /https:\/\/worldisonefamily\.com\/buddy\/aardvark/);
    assert.match(sent[0].text, /Photo: Kelly Abram, CC BY 4\.0/);
    assert.match(sent[0].html, /<img src="https:\/\/x\/og\.jpg"/);
    assert.equal(db.docs.get('welcome_u1').withBuddy, true);
    assert.equal(await flows.welcomeNewMember(db, send, who, deps), 'already');
    assert.equal(sent.length, 1);
  });

  it('without a buddy; never to long-time members or accounts without an email; retries after a failure', async () => {
    const db = markerDb();
    const { sent, send } = recorder();
    assert.equal(await flows.welcomeNewMember(db, send, { uid: 'u2', email: 'a@example.com', displayName: '' }, deps), 'sent');
    assert.equal(sent[0].subject, 'Welcome to World Is One Family');
    assert.match(sent[0].text, /^Hi there,/);
    assert.doesNotMatch(sent[0].text, /Buddy/);
    assert.equal(await flows.welcomeNewMember(db, send, { uid: 'u3', email: 'b@example.com', createdAt: new Date('2026-10-01') }, deps), 'too-old');
    assert.equal(await flows.welcomeNewMember(db, send, { uid: 'u4', email: null }, deps), 'skipped');
    assert.equal(await flows.welcomeNewMember(db, recorder(true).send, { uid: 'u5', email: 'c@example.com' }, deps), 'failed');
    assert.equal(db.docs.has('welcome_u5'), false, 'the marker goes, so a later try can send');
    assert.equal(await flows.welcomeNewMember(db, send, { uid: 'u5', email: 'c@example.com' }, deps), 'sent');
    assert.match(unsubscribedEmail({ firstName: 'Asha' }, SITE).text, /^Hi Asha,/);
    assert.match(signupEmail({ name: 'Ravi <K>' }, SITE).html, /Welcome, Ravi/);
  });
});
