import {
  certificateHeading,
  certificateVerb,
  linkedInAddUrl,
  normaliseCertificateId,
  parseRecipients,
  PublicCertificate
} from './Certificate';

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
      expect(normaliseCertificateId(' wiof-7kq3-m9xd ')).toBe('WIOF-7KQ3-M9XD');
      expect(normaliseCertificateId('7KQ3 M9XD')).toBe('WIOF-7KQ3-M9XD');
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
      expect(url.searchParams.get('issueYear')).toBe('2026');
      expect(url.searchParams.get('issueMonth')).toBe('10');
      expect(url.searchParams.get('certId')).toBe('WIOF-7KQ3-M9XD');
      expect(url.searchParams.get('certUrl')).toBe('https://worldisonefamily.com/certificate/WIOF-7KQ3-M9XD');
    });
  });
});
