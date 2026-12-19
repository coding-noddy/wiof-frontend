import { Component, ElementRef, Input, OnChanges } from '@angular/core';
import { DatePipe } from '@angular/common';
import qrcode from 'qrcode-generator';
import {
  CertificateSignatory,
  PublicCertificate,
  certificateHeading,
  issuerName,
  signatoriesOf,
  signatureImage,
  certificateVerb,
  programDateAsDate
} from 'src/app/models/Certificate';
import { SealRing, sealRings } from 'src/app/models/certificate-signature';

/**
 * Draws one certificate (A4 landscape) from its record: nothing is stored
 * as an image. It scales with the width it's given (container units), so
 * the same markup is the on-screen view, the admin preview and the PDF
 * (print()).
 *
 * It is the issuer's certificate (ClimatEnlighten for workshops): their
 * logo, their signatories and their seal. WIOF only hosts the check page.
 *
 * Proof marks (docs/CERTIFICATES.md): the signatories, the seal (drawn
 * from the certificate's signature, so unique to it) with its seal code,
 * and a QR code that opens the certificate's check page.
 */
@Component({
  selector: 'app-certificate-view',
  templateUrl: './certificate-view.component.html',
  styleUrls: ['./certificate-view.component.scss'],
  standalone: true,
  imports: [DatePipe]
})
export class CertificateViewComponent implements OnChanges {
  @Input({ required: true }) cert!: PublicCertificate;
  /** The address printed at the foot and in the QR code, where anyone can check it. */
  @Input() verifyUrl = '';

  readonly signatureImage = signatureImage;
  rings: SealRing[] = [];
  qrPath = '';
  qrSize = 0;

  constructor(private host: ElementRef<HTMLElement>) {}

  ngOnChanges(): void {
    this.rings = this.cert?.signature?.value ? sealRings(this.cert.signature.value) : [];
    this.buildQr();
  }

  /** The QR code as one SVG path (one square per dark module). */
  private buildQr(): void {
    this.qrPath = '';
    this.qrSize = 0;
    if (!/^https?:\/\//.test(this.verifyUrl)) return;
    const qr = qrcode(0, 'M');
    qr.addData(this.verifyUrl);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      }
    }
    this.qrPath = d;
    this.qrSize = n;
  }

  get heading(): string {
    return certificateHeading(this.cert.kind);
  }

  get verb(): string {
    return certificateVerb(this.cert);
  }

  get date(): Date {
    return programDateAsDate(this.cert.programDate);
  }

  /** "worldisonefamily.com/certificate": where to type the ID in. */
  get checkSite(): string {
    try {
      return this.verifyUrl ? `${new URL(this.verifyUrl).host}/certificate` : '';
    } catch {
      return '';
    }
  }

  get issuer(): string {
    return issuerName(this.cert);
  }

  get signatories(): CertificateSignatory[] {
    return signatoriesOf(this.cert);
  }

  /** Round the seal, twice: "CLIMATENLIGHTEN · DIGITALLY SIGNED · …". */
  get sealRingText(): string {
    const once = `${this.issuer.toUpperCase()} · DIGITALLY SIGNED · `;
    return (once + once).trim();
  }

  get showsClimatEnlighten(): boolean {
    return this.cert.issuer === 'ClimatEnlighten';
  }

  /** The two halves of the seal code, for the middle of the seal. */
  get sealLines(): [string, string] | null {
    const code = this.cert.sealCode || '';
    return /^[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(code) ? [code.slice(0, 4), code.slice(5)] : null;
  }

  /**
   * Opens the browser's print dialog with only this certificate on an A4
   * landscape page ("Save as PDF" there gives the PDF). The certificate is
   * copied to the top of the page for printing (the app's own layout
   * scrolls inside fixed panels, which print badly) and removed afterwards.
   */
  print(): void {
    const sheet = this.host.nativeElement.querySelector('.cert-frame');
    if (!sheet) return;
    const root = document.createElement('div');
    root.id = 'certificate-print-root';
    root.appendChild(sheet.cloneNode(true));
    document.body.appendChild(root);
    // One A4 landscape page with no margins, for this print only.
    const pageSize = document.createElement('style');
    pageSize.textContent = '@page { size: A4 landscape; margin: 0; }';
    document.head.appendChild(pageSize);
    document.documentElement.classList.add('printing-certificate');
    const done = () => {
      document.documentElement.classList.remove('printing-certificate');
      pageSize.remove();
      root.remove();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    // Let the logos in the copy load before the dialog takes its picture.
    setTimeout(() => window.print(), 300);
  }
}
