/**
 * Certificate signatures (docs/CERTIFICATES.md, "Proving a certificate")
 * =====================================================================
 *
 * WIOF signs every certificate with an Ed25519 private key that only the
 * Cloud Functions can read (Secret Manager: CERT_SIGNING_KEY). The matching
 * public key is in the website (src/environments), so anyone's browser can
 * check that a certificate's details are exactly what WIOF signed. Change
 * one letter of the name and the signature no longer matches.
 *
 * The seal printed on the certificate and its seal code come from the
 * signature, so they're unique to each certificate and only WIOF can make
 * a valid one.
 *
 * The signed text (canonicalText) must match src/app/models/Certificate.ts
 * exactly; both test suites check the same example.
 */

const crypto = require('crypto');

const SIGNATURE_FORMAT = 'WIOF-CERT-1';
/** Certificates with a list of signatories (9.17.1 on): founder and co-founder. */
const SIGNATURE_FORMAT_2 = 'WIOF-CERT-2';
const SEAL_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * The certificate's public details, in a fixed order, as one string. Never
 * the email. A certificate with a `signatories` list uses format 2; older
 * ones (one signatoryName/signatoryTitle) keep format 1, so their
 * signatures still check.
 */
function canonicalText(c) {
  const common = [c.certId, c.kind, c.programType, c.programTitle, c.programDate, c.issuer, c.recipientName];
  if (Array.isArray(c.signatories)) {
    return JSON.stringify([SIGNATURE_FORMAT_2, ...common, c.signatories.map((s) => [s.name || '', s.title || ''])]);
  }
  return JSON.stringify([SIGNATURE_FORMAT, ...common, c.signatoryName || '', c.signatoryTitle || '']);
}

const toBase64Url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * A signer from the secret: a PKCS#8 PEM Ed25519 private key, and the
 * key's ID (printed nowhere; lets a future key replace this one).
 */
function makeSigner(privateKeyPem, keyId) {
  const key = crypto.createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('CERT_SIGNING_KEY must be an Ed25519 private key.');
  return (cert) => ({
    alg: 'Ed25519',
    kid: keyId,
    value: toBase64Url(crypto.sign(null, Buffer.from(canonicalText(cert), 'utf8'), key))
  });
}

/** Checks a signature with a public key (raw 32 bytes, base64url). For tests and scripts. */
function verifySignature(cert, signature, publicKeyB64Url) {
  const publicKey = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: publicKeyB64Url }, format: 'jwk' });
  const sig = Buffer.from(signature.value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return crypto.verify(null, Buffer.from(canonicalText(cert), 'utf8'), publicKey, sig);
}

/** "7F3K-Q9MD": the first 40 bits of SHA-256(signature), as 8 easy-to-read characters. */
function sealCode(signatureValue) {
  const hash = crypto.createHash('sha256').update(signatureValue, 'utf8').digest();
  let bits = 0n;
  for (let i = 0; i < 5; i++) bits = (bits << 8n) | BigInt(hash[i]);
  let out = '';
  for (let i = 7; i >= 0; i--) out += SEAL_ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

module.exports = { SIGNATURE_FORMAT, SIGNATURE_FORMAT_2, canonicalText, makeSigner, sealCode, verifySignature };
