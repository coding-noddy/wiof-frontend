import { PublicCertificate } from './Certificate';

/**
 * Checking WIOF's signature on a certificate, in the browser (Web Crypto,
 * Ed25519), and drawing its seal. The signed text must match
 * functions/certificate-signing.js exactly: both test suites check the same
 * example (Certificate.spec.ts, certificate-signing.test.js).
 */

const SIGNATURE_FORMAT = 'WIOF-CERT-1';
/** Certificates with a list of signatories (9.17.1 on). */
const SIGNATURE_FORMAT_2 = 'WIOF-CERT-2';
const SEAL_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export type SignatureCheck =
  /** WIOF's key signed exactly these details. */
  | 'valid'
  /** Signed, but the details don't match the signature: altered. */
  | 'invalid'
  /** Issued before signing existed. */
  | 'unsigned'
  /** Signed with a key this website doesn't know. */
  | 'unknown-key'
  /** This browser can't check Ed25519 signatures. */
  | 'unsupported';

/**
 * The certificate's public details, in a fixed order, as one string. Format
 * 2 when it has a list of signatories; format 1 (one signatory) for older ones.
 */
export function canonicalText(c: PublicCertificate): string {
  const common = [c.certId, c.kind, c.programType, c.programTitle, c.programDate, c.issuer, c.recipientName];
  if (Array.isArray(c.signatories)) {
    return JSON.stringify([SIGNATURE_FORMAT_2, ...common, c.signatories.map((s) => [s.name || '', s.title || ''])]);
  }
  return JSON.stringify([SIGNATURE_FORMAT, ...common, c.signatoryName || '', c.signatoryTitle || '']);
}

export function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Checks the certificate's signature against WIOF's public keys (environment.certificateKeys). */
export async function checkSignature(c: PublicCertificate, keys: Record<string, string>): Promise<SignatureCheck> {
  const sig = c.signature;
  if (!sig?.value) return 'unsigned';
  const publicKey = keys[sig.kid];
  if (!publicKey) return 'unknown-key';
  if (!globalThis.crypto?.subtle) return 'unsupported';
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey('raw', base64UrlToBytes(publicKey), { name: 'Ed25519' }, false, ['verify']);
  } catch {
    return 'unsupported';
  }
  try {
    const ok = await crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      base64UrlToBytes(sig.value),
      new TextEncoder().encode(canonicalText(c))
    );
    return ok ? 'valid' : 'invalid';
  } catch {
    return 'invalid';
  }
}

/** "7F3K-Q9MD": the first 40 bits of SHA-256(signature), as the server works it out. */
export async function sealCodeOf(signatureValue: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signatureValue)));
  let bits = 0n;
  for (let i = 0; i < 5; i++) bits = (bits << 8n) | BigInt(hash[i]);
  let out = '';
  for (let i = 7; i >= 0; i--) out += SEAL_ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export interface SealRing {
  d: string;
  color: string;
  width: number;
}

/**
 * The certificate's seal: interlaced rosette rings whose shape comes from
 * the signature's bytes, so every certificate's seal is different and only
 * a WIOF signature makes a matching one. Drawn in a 200 × 200 box.
 */
export function sealRings(signatureValue: string): SealRing[] {
  const bytes = base64UrlToBytes(signatureValue);
  const b = (i: number) => bytes[i % bytes.length];
  const colors = ['#1a7a7f', '#d99a3e', '#856c4a', '#21999f'];
  const rings: SealRing[] = [];
  const radii = [62, 50, 38, 26];
  radii.forEach((base, r) => {
    const o = r * 8;
    const petals = 6 + (b(o) % 13);
    const wobble = 2 + (b(o + 1) % 9) * (base / 70);
    const second = 2 + (b(o + 2) % 7);
    const wobble2 = 1 + (b(o + 3) % 5) * (base / 90);
    const phase = (b(o + 4) / 255) * Math.PI * 2;
    const phase2 = (b(o + 5) / 255) * Math.PI * 2;
    const points: string[] = [];
    const steps = 360;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const radius = base + wobble * Math.sin(petals * t + phase) + wobble2 * Math.sin(second * t + phase2);
      points.push(`${(100 + radius * Math.cos(t)).toFixed(2)},${(100 + radius * Math.sin(t)).toFixed(2)}`);
    }
    rings.push({ d: `M${points.join('L')}Z`, color: colors[r], width: r === 0 ? 1.4 : 1.1 });
  });
  return rings;
}
