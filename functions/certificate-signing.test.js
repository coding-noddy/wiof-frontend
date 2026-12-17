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

describe('certificate signing', () => {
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
