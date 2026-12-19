/**
 * Certificates (docs/CERTIFICATES.md). A certificate is a record, not an
 * image: the website draws it from these fields. Written only by the
 * issueCertificates/updateCertificate functions (functions/certificates.js).
 */

/** Today only workshops; a course adds 'course' here and in functions/certificates.js PROGRAMS. */
export type CertificateProgramType = 'workshop';
export type CertificateKind = 'participation' | 'completion';
export type CertificateStatus = 'valid' | 'revoked';

/** certificate_public/{certId}: what anyone with the ID can see. */
export interface PublicCertificate {
  certId: string;
  kind: CertificateKind;
  programType: CertificateProgramType;
  programTitle: string;
  /** 'YYYY-MM-DD', the day of the workshop. */
  programDate: string;
  /** e.g. 'ClimatEnlighten'. */
  issuer: string;
  recipientName: string;
  /**
   * Who signs it, left to right, copied in when it was issued (9.17.1 on):
   * for workshops, ClimatEnlighten's two Directors.
   */
  signatories?: CertificateSignatory[] | null;
  /** The single signatory of certificates issued before 9.17.1. */
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  /** The Ed25519 signature over its details (certificate-signature.ts). */
  signature?: CertificateSignature | null;
  /** 'XXXX-XXXX', from the signature: printed next to the seal. */
  sealCode?: string | null;
  status: CertificateStatus;
  issuedAt?: any;
}

export interface CertificateSignatory {
  name: string;
  /** e.g. 'Director, ClimatEnlighten'. */
  title: string;
}

/** Who signed a certificate, whichever format it has; empty for an unsigned one. */
export function signatoriesOf(c: Pick<PublicCertificate, 'signatories' | 'signatoryName' | 'signatoryTitle'>): CertificateSignatory[] {
  if (Array.isArray(c.signatories)) return c.signatories;
  return c.signatoryName ? [{ name: c.signatoryName, title: c.signatoryTitle || '' }] : [];
}

/**
 * The Directors' handwritten signatures, by the name and title printed under
 * them, so a certificate they signed in another role keeps its plain line.
 */
const SIGNATURE_IMAGES: Record<string, string> = {
  'Shivkumar Krishnamoorthy|Director, ClimatEnlighten': 'assets/brand/signatures/shivkumar-krishnamoorthy.png',
  'Devraj Soni|Director, ClimatEnlighten': 'assets/brand/signatures/devraj-soni.png'
};

/** The signature to draw above a signatory's line, or '' when we have none. */
export function signatureImage(s: CertificateSignatory): string {
  return SIGNATURE_IMAGES[`${s.name}|${s.title}`] || '';
}

/** Who gives the certificate: ClimatEnlighten for workshops (not WIOF, which only hosts the check page). */
export function issuerName(c: Pick<PublicCertificate, 'issuer'>): string {
  return (c.issuer || '').trim() || 'World Is One Family';
}

export interface CertificateSignature {
  alg: 'Ed25519';
  /** Which key signed it (environment.certificateKeys); the website's checking key. */
  kid: string;
  /** base64url, 64 bytes. */
  value: string;
}

/** certificates/{certId}: the full record, for admins and the recipient. */
export interface Certificate extends PublicCertificate {
  programId: string;
  recipientEmail: string;
  source: 'manual' | 'registration';
  issuedBy?: string;
  issuedByEmail?: string | null;
  revokeReason?: string | null;
  /** The certificate email (functions/email-flows.js): when it last went, how often, or why it failed. */
  emailedAt?: any;
  emailCount?: number;
  emailError?: string | null;
}

export interface CertificateRecipient {
  name: string;
  email: string;
}

/** One line of the admin's pasted list, checked before anything is sent. */
export interface ParsedRecipientLine extends CertificateRecipient {
  line: number;
  raw: string;
  /** Why this line can't be issued, or '' when it's fine. */
  problem: string;
}

export interface IssueResult {
  issued: number;
  exists: number;
  invalid: number;
  results: Array<CertificateRecipient & {
    status: 'issued' | 'exists' | 'invalid';
    certId?: string;
    reason?: string;
    /** When "Email each person" was ticked: what happened to this person's email. */
    emailStatus?: 'sent' | 'failed' | 'revoked' | 'not-found';
  }>;
  /** When "Email each person" was ticked: how many emails went, and how many failed. */
  emailed?: number;
  emailFailed?: number;
}

/** CE-… for ClimatEnlighten (9.17.1 on); WIOF-… for the first ones (9.17.0), which still work. */
export const CERTIFICATE_ID_PATTERN = /^(CE|WIOF)-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const EMAIL_ANYWHERE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/;

/**
 * What someone typed, e.g. " ce-7kq3 m9xd ", as a certificate ID, or ''.
 * Eight characters on their own are taken as a CE- ID.
 */
export function normaliseCertificateId(input: string): string {
  const raw = (input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  let prefix = 'CE';
  let body = raw;
  if (raw.length === 12 && raw.startsWith('WIOF')) {
    prefix = 'WIOF';
    body = raw.slice(4);
  } else if (raw.length === 10 && raw.startsWith('CE')) {
    body = raw.slice(2);
  }
  if (body.length !== 8) return '';
  const id = `${prefix}-${body.slice(0, 4)}-${body.slice(4)}`;
  return CERTIFICATE_ID_PATTERN.test(id) ? id : '';
}

/**
 * The admin's pasted list, one person per line, in whatever shape a
 * spreadsheet or Google Form export gives: "Name, email", "email, Name",
 * "Name<TAB>email" or "Name <email>". A header row ("Name, Email") and
 * blank lines are skipped. Emails are lower-cased; a repeat is flagged.
 */
export function parseRecipients(text: string): ParsedRecipientLine[] {
  const out: ParsedRecipientLine[] = [];
  const seen = new Set<string>();
  (text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const match = line.match(EMAIL_ANYWHERE);
    const email = match ? match[0].toLowerCase() : '';
    const name = (match ? line.replace(match[0], ' ') : line)
      .replace(/[<>"\t,;|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!match && /^(full\s*)?name\b/i.test(line) && /e-?mail/i.test(line)) return; // header row
    let problem = '';
    if (!email || !EMAIL.test(email)) problem = 'No email address on this line';
    else if (name.length < 2) problem = 'No name on this line';
    else if (name.length > 80) problem = 'Name is longer than 80 characters';
    else if (seen.has(email)) problem = 'This email is already in the list';
    if (!problem) seen.add(email);
    out.push({ line: i + 1, raw: line, name, email, problem });
  });
  return out;
}

/** 'YYYY-MM-DD' as a local Date, for showing the day without a time-zone shift. */
export function programDateAsDate(date: string): Date {
  const [y, m, d] = (date || '').split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** The heading on the certificate. */
export function certificateHeading(kind: CertificateKind): string {
  return kind === 'completion' ? 'Certificate of Completion' : 'Certificate of Participation';
}

/** The sentence under the name: "participated in the ClimatEnlighten workshop". */
export function certificateVerb(c: Pick<PublicCertificate, 'kind' | 'programType' | 'issuer'>): string {
  const what = `${c.issuer ? c.issuer + ' ' : ''}${c.programType}`;
  return c.kind === 'completion' ? `has successfully completed the ${what}` : `participated in the ${what}`;
}

/**
 * "Add to profile" on LinkedIn, pre-filled. LinkedIn's documented
 * add-certification link; nothing is sent until the member saves it there.
 */
export function linkedInAddUrl(c: PublicCertificate, certUrl: string): string {
  const date = programDateAsDate(c.programDate);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: c.programTitle,
    organizationName: issuerName(c),
    issueYear: String(date.getFullYear()),
    issueMonth: String(date.getMonth() + 1),
    certUrl,
    certId: c.certId
  });
  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}
