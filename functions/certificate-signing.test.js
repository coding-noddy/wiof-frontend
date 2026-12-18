/**
 * Unit tests for certificate-signing.js. No emulator needed:
 *   npm run test:functions
 *
 * The example below is checked by src/app/models/Certificate.spec.ts too,
 * so the server and the website always agree on what is signed. Its key is
 * a throwaway made for this test, not WIOF's.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { canonicalText, makeSigner, sealCode, verifySignature } = require('./certificate-signing');

const { TEST_PRIVATE_KEY, TEST_PUBLIC_KEY } = require('./certificate-signing.fixture');
const CERT = {
  certId: 'WIOF-7KQ3-M9XD', kind: 'participation', programType: 'workshop',
  programTitle: 'Foundations of Sustainability', programDate: '2026-10-20', issuer: 'ClimatEnlighten',
  recipientName: 'प्रिया शर्मा', signatoryName: 'Shivkumar Krishnamoorthy', signatoryTitle: 'Founder, World Is One Family',
  recipientEmail: 'priya@example.com'
};
const EXPECTED_TEXT = '["WIOF-CERT-1","WIOF-7KQ3-M9XD","participation","workshop","Foundations of Sustainability","2026-10-20","ClimatEnlighten","प्रिया शर्मा","Shivkumar Krishnamoorthy","Founder, World Is One Family"]';
const EXPECTED_SIGNATURE = 'OetEo08USL6mWB7bxuvNPJj93H8p7kAySLiW9pQ5pMTk9ARMMzYwT2nMZfGEtRb1o6hHimM2mo1QeXdCE6lvAg';

// Format 2 (9.17.1 on): a list of signatories, ClimatEnlighten's two Directors.
const CERT2 = {
  certId: 'WIOF-7KQ3-M9XD', kind: 'participation', programType: 'workshop',
  programTitle: 'Foundations of Sustainability', programDate: '2026-10-20', issuer: 'ClimatEnlighten',
  recipientName: 'प्रिया शर्मा', recipientEmail: 'priya@example.com',
  signatories: [
    { name: 'Shivkumar Krishnamoorthy', title: 'Director, ClimatEnlighten' },
    { name: 'Devraj Soni', title: 'Director, ClimatEnlighten' }
  ]
};
const EXPECTED_TEXT_2 = '["WIOF-CERT-2","WIOF-7KQ3-M9XD","participation","workshop","Foundations of Sustainability","2026-10-20","ClimatEnlighten","प्रिया शर्मा",[["Shivkumar Krishnamoorthy","Director, ClimatEnlighten"],["Devraj Soni","Director, ClimatEnlighten"]]]';
const EXPECTED_SIGNATURE_2 = 'Be8kojb1govAIZmc_7Y-u1KoesO4XhAwvA9ePyLCcz-NS0RS_5wHmTpDGJAvSkCyOIXugwtX-Z29N6vl17XmBQ';

describe('certificate signing', () => {
  it('signs a certificate with two signatories (format 2), both covered by the signature', () => {
    assert.equal(canonicalText(CERT2), EXPECTED_TEXT_2);
    const sig = makeSigner(TEST_PRIVATE_KEY, 'test')(CERT2);
    assert.equal(sig.value, EXPECTED_SIGNATURE_2);
    assert.equal(sealCode(sig.value), 'K86P-EKC6');
    assert.equal(verifySignature(CERT2, sig, TEST_PUBLIC_KEY), true);
    const [first, second] = CERT2.signatories;
    assert.equal(verifySignature({ ...CERT2, signatories: [first] }, sig, TEST_PUBLIC_KEY), false);
    assert.equal(verifySignature({ ...CERT2, signatories: [second, first] }, sig, TEST_PUBLIC_KEY), false);
    assert.equal(verifySignature({ ...CERT2, signatories: [first, { ...second, title: 'Founder' }] }, sig, TEST_PUBLIC_KEY), false);
  });

  it('signs the public details in a fixed order, never the email', () => {
    assert.equal(canonicalText(CERT), EXPECTED_TEXT);
    assert.doesNotMatch(canonicalText(CERT), /example\.com/);
  });

  it('makes the same signature every time (Ed25519), which the public key verifies', () => {
    const sig = makeSigner(TEST_PRIVATE_KEY, 'test')(CERT);
    assert.deepEqual(sig, { alg: 'Ed25519', kid: 'test', value: EXPECTED_SIGNATURE });
    assert.equal(verifySignature(CERT, sig, TEST_PUBLIC_KEY), true);
  });

  it('no longer verifies once any detail changes', () => {
    const sig = makeSigner(TEST_PRIVATE_KEY, 'test')(CERT);
    assert.equal(verifySignature({ ...CERT, recipientName: 'Priya Sharma' }, sig, TEST_PUBLIC_KEY), false);
    assert.equal(verifySignature({ ...CERT, programDate: '2026-10-21' }, sig, TEST_PUBLIC_KEY), false);
  });

  it('turns the signature into a short seal code', () => {
    assert.equal(sealCode(EXPECTED_SIGNATURE), '3PKW-WW6U');
    assert.match(sealCode('anything'), /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  });

  it('refuses a key that is not Ed25519', () => {
    const crypto = require('crypto');
    const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    assert.throws(() => makeSigner(rsa, 'x'), /Ed25519/);
  });
});
