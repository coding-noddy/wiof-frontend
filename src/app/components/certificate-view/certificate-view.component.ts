import { Component, ElementRef, Input } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  PublicCertificate,
  certificateHeading,
  certificateVerb,
  programDateAsDate
} from 'src/app/models/Certificate';

/**
 * Draws one certificate (A4 landscape) from its record: nothing is stored
 * as an image. It scales with the width it's given (container units), so
 * the same markup is the on-screen view, the admin preview and the PDF
 * (print()).
 */
@Component({
  selector: 'app-certificate-view',
  templateUrl: './certificate-view.component.html',
  styleUrls: ['./certificate-view.component.scss'],
  standalone: true,
  imports: [DatePipe]
})
export class CertificateViewComponent {
  @Input({ required: true }) cert!: PublicCertificate;
  /** The address printed at the foot, where anyone can check it. */
  @Input() verifyUrl = '';

  constructor(private host: ElementRef<HTMLElement>) {}

  get heading(): string {
    return certificateHeading(this.cert.kind);
  }

  get verb(): string {
    return certificateVerb(this.cert);
  }

  get date(): Date {
    return programDateAsDate(this.cert.programDate);
  }

  get showsClimatEnlighten(): boolean {
    return this.cert.issuer === 'ClimatEnlighten';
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
