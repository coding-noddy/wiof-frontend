import {
  signatureImage,
  certificateHeading,
  certificateVerb,
  issuerName,
  linkedInAddUrl,
  normaliseCertificateId,
  parseRecipients,
  PublicCertificate,
  signatoriesOf
} from './Certificate';
import { canonicalText, checkSignature, sealCodeOf, sealRings } from './certificate-signature';

describe('Certificate helpers', () => {
  describe('parseRecipients', () => {
    it('reads "Name, email", "email, Name", tab columns and "Name <email>"', () => {
      const rows = parseRecipients(
        'Asha Rao, Asha.Rao@Gmail.com\nben@example.com, Ben Thomas\nCara Singh\tcara@example.org\nDev Patel <dev@example.in>'
      );
      expect(rows.map((r) => [r.name, r.email, r.problem])).toEqual([
        ['Asha Rao', 'asha.rao@gmail.com', ''],
        ['Ben Thomas', 'ben@example.com', ''],
        ['Cara Singh', 'cara@example.org', ''],
        ['Dev Patel', 'dev@example.in', '']
      ]);
    });

    it('skips blank lines and a header row, and keeps line numbers', () => {
      const rows = parseRecipients('Name, Email\n\nAsha, asha@example.com\n');
      expect(rows.length).toBe(1);
      expect(rows[0].line).toBe(3);
    });

    it('flags lines it cannot use', () => {
      const rows = parseRecipients('Just A Name\nasha@example.com\nAsha, asha@example.com\nAsha again, ASHA@example.com');
      expect(rows.map((r) => r.problem)).toEqual([
        'No email address on this line',
        'No name on this line',
        '',
        'This email is already in the list'
      ]);
    });

    it('keeps names in any script', () => {
      expect(parseRecipients('प्रिया शर्मा, priya@example.com')[0].name).toBe('प्रिया शर्मा');
    });
  });

  describe('normaliseCertificateId', () => {
    it('accepts what people type and rejects what cannot be an ID', () => {
      expect(normaliseCertificateId(' ce-7kq3-m9xd ')).toBe('CE-7KQ3-M9XD');
      expect(normaliseCertificateId('CE 7KQ3 M9XD')).toBe('CE-7KQ3-M9XD');
      expect(normaliseCertificateId('7KQ3 M9XD')).toBe('CE-7KQ3-M9XD');
      expect(normaliseCertificateId('CE-0KQ3-M9XD')).toBe('');
      expect(normaliseCertificateId(' wiof-7kq3-m9xd ')).toBe('WIOF-7KQ3-M9XD');
      expect(normaliseCertificateId('WIOF-7KQ3-M9X')).toBe('');
      expect(normaliseCertificateId('WIOF-0KQ3-M9XD')).toBe('');
      expect(normaliseCertificateId('')).toBe('');
    });
  });

  describe('wording and LinkedIn link', () => {
    const cert: PublicCertificate = {
      certId: 'WIOF-7KQ3-M9XD',
      kind: 'participation',
      programType: 'workshop',
      programTitle: 'Foundations of Sustainability',
      programDate: '2026-10-20',
      issuer: 'ClimatEnlighten',
      recipientName: 'Asha Rao',
      status: 'valid'
    };

    it('words participation and completion differently', () => {
      expect(certificateHeading('participation')).toBe('Certificate of Participation');
      expect(certificateVerb(cert)).toBe('participated in the ClimatEnlighten workshop');
      expect(certificateVerb({ ...cert, kind: 'completion' })).toBe('has successfully completed the ClimatEnlighten workshop');
    });

    it('pre-fills LinkedIn with the name, month, year, link and ID', () => {
      const url = new URL(linkedInAddUrl(cert, 'https://worldisonefamily.com/certificate/WIOF-7KQ3-M9XD'));
      expect(url.hostname).toBe('www.linkedin.com');
      expect(url.searchParams.get('name')).toBe('Foundations of Sustainability');
      expect(url.searchParams.get('organizationName')).toBe('ClimatEnlighten');
      expect(url.searchParams.get('issueYear')).toBe('2026');
      expect(url.searchParams.get('issueMonth')).toBe('10');
      expect(url.searchParams.get('certId')).toBe('WIOF-7KQ3-M9XD');
      expect(url.searchParams.get('certUrl')).toBe('https://worldisonefamily.com/certificate/WIOF-7KQ3-M9XD');
    });
  });
});

/**
 * The same example as functions/certificate-signing.test.js (throwaway test
 * key, not WIOF's), so the website and the server agree on what is signed.
 */
describe('Certificate signatures', () => {
  const TEST_PUBLIC_KEY = 'yjjHstmcaO6-2mLtjFmxIbrV4e1VkzYKDZE2V5JV0Po';
  const signedCert: PublicCertificate = {
    certId: 'WIOF-7KQ3-M9XD',
    kind: 'participation',
    programType: 'workshop',
    programTitle: 'Foundations of Sustainability',
    programDate: '2026-10-20',
    issuer: 'ClimatEnlighten',
    recipientName: 'प्रिया शर्मा',
    signatoryName: 'Shivkumar Krishnamoorthy',
    signatoryTitle: 'Founder, World Is One Family',
    signature: { alg: 'Ed25519', kid: 'test', value: 'OetEo08USL6mWB7bxuvNPJj93H8p7kAySLiW9pQ5pMTk9ARMMzYwT2nMZfGEtRb1o6hHimM2mo1QeXdCE6lvAg' },
    sealCode: '3PKW-WW6U',
    status: 'valid'
  };

  it('builds the same signed text as the server', () => {
    expect(canonicalText(signedCert)).toBe(
      '["WIOF-CERT-1","WIOF-7KQ3-M9XD","participation","workshop","Foundations of Sustainability","2026-10-20","ClimatEnlighten","प्रिया शर्मा","Shivkumar Krishnamoorthy","Founder, World Is One Family"]'
    );
  });

  it("verifies the server's signature, and catches any change", async () => {
    expect(await checkSignature(signedCert, { test: TEST_PUBLIC_KEY })).toBe('valid');
    expect(await checkSignature({ ...signedCert, recipientName: 'Priya Sharma' }, { test: TEST_PUBLIC_KEY })).toBe('invalid');
    expect(await checkSignature(signedCert, {})).toBe('unknown-key');
    expect(await checkSignature({ ...signedCert, signature: null }, { test: TEST_PUBLIC_KEY })).toBe('unsigned');
  });

  const signedCert2: PublicCertificate = {
    ...signedCert,
    signatoryName: undefined,
    signatoryTitle: undefined,
    signatories: [
      { name: 'Shivkumar Krishnamoorthy', title: 'Director, ClimatEnlighten' },
      { name: 'Devraj Soni', title: 'Director, ClimatEnlighten' }
    ],
    signature: { alg: 'Ed25519', kid: 'test', value: 'Be8kojb1govAIZmc_7Y-u1KoesO4XhAwvA9ePyLCcz-NS0RS_5wHmTpDGJAvSkCyOIXugwtX-Z29N6vl17XmBQ' },
    sealCode: 'K86P-EKC6'
  };

  it('checks a certificate signed by two signatories (format 2), as the server signs it', async () => {
    expect(canonicalText(signedCert2)).toBe(
      '["WIOF-CERT-2","WIOF-7KQ3-M9XD","participation","workshop","Foundations of Sustainability","2026-10-20","ClimatEnlighten","प्रिया शर्मा",[["Shivkumar Krishnamoorthy","Director, ClimatEnlighten"],["Devraj Soni","Director, ClimatEnlighten"]]]'
    );
    expect(await checkSignature(signedCert2, { test: TEST_PUBLIC_KEY })).toBe('valid');
    expect(await checkSignature({ ...signedCert2, signatories: signedCert2.signatories!.slice(0, 1) }, { test: TEST_PUBLIC_KEY })).toBe('invalid');
    expect(await sealCodeOf(signedCert2.signature!.value)).toBe('K86P-EKC6');
  });

  it('lists the signatories of either format, and names the issuer', () => {
    expect(signatoriesOf(signedCert2).map((s) => s.name)).toEqual(['Shivkumar Krishnamoorthy', 'Devraj Soni']);
    expect(signatoriesOf(signedCert)).toEqual([{ name: 'Shivkumar Krishnamoorthy', title: 'Founder, World Is One Family' }]);
    expect(signatoriesOf({ ...signedCert, signatoryName: null })).toEqual([]);
    expect(issuerName(signedCert)).toBe('ClimatEnlighten');
    expect(issuerName({ issuer: '' })).toBe('World Is One Family');
  });

  it('works out the same seal code as the server', async () => {
    expect(await sealCodeOf(signedCert.signature!.value)).toBe('3PKW-WW6U');
  });

  it('draws a different seal for a different signature', () => {
    const a = sealRings(signedCert.signature!.value);
    const b = sealRings('A' + signedCert.signature!.value.slice(1));
    expect(a.length).toBe(4);
    expect(a[0].d).not.toBe(b[0].d);
    expect(sealRings(signedCert.signature!.value)[0].d).toBe(a[0].d);
  });
});

describe('signatureImage', () => {
  it('gives each ClimatEnlighten Director their own signature', () => {
    expect(signatureImage({ name: 'Shivkumar Krishnamoorthy', title: 'Director, ClimatEnlighten' })).toContain('shivkumar-krishnamoorthy.png');
    expect(signatureImage({ name: 'Devraj Soni', title: 'Director, ClimatEnlighten' })).toContain('devraj-soni.png');
  });

  it('draws none for another name or role', () => {
    expect(signatureImage({ name: 'Shivkumar Krishnamoorthy', title: 'Founder, World Is One Family' })).toBe('');
    expect(signatureImage({ name: 'Someone Else', title: 'Director, ClimatEnlighten' })).toBe('');
  });
});
