import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { catchError, map, switchMap, takeUntil } from 'rxjs/operators';
import { CertificateViewComponent } from 'src/app/components/certificate-view/certificate-view.component';
import {
  PublicCertificate,
  certificateHeading,
  issuerName,
  linkedInAddUrl,
  normaliseCertificateId,
  programDateAsDate
} from 'src/app/models/Certificate';
import { SignatureCheck, checkSignature, sealCodeOf } from 'src/app/models/certificate-signature';
import { AuthService } from 'src/app/services/auth.service';
import { environment } from 'src/environments/environment';
import { CertificateService } from 'src/app/services/certificate.service';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { shareLink } from 'src/app/util/share-link';

type State = 'form' | 'loading' | 'found' | 'not-found' | 'error';

/**
 * /certificate/:id shows one certificate and says whether it's genuine, to
 * anyone with the link (an employer, a school). Its owner also gets the
 * PDF, LinkedIn and share buttons. /certificate on its own is a box to type
 * an ID into, for someone holding a printed copy.
 */
@Component({
  selector: 'app-certificate',
  templateUrl: './certificate.page.html',
  styleUrls: ['../privacy-policy/privacy-policy.page.scss', './certificates.scss'],
  standalone: false
})
export class CertificatePage implements OnInit, OnDestroy {
  @ViewChild(CertificateViewComponent) view?: CertificateViewComponent;

  state: State = 'form';
  cert: PublicCertificate | null = null;
  /** What was looked up, as typed or as in the link. */
  lookedUp = '';
  typedId = '';
  isOwner = false;
  /** The digital signature on it, checked in this browser; null while checking. */
  signatureCheck: SignatureCheck | null = null;
  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private certificates: CertificateService,
    private auth: AuthService,
    private uiUtil: UiUtilService,
    private title: Title
  ) {}

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        map((p) => p.get('id') || ''),
        switchMap((raw) => {
          this.lookedUp = raw;
          this.cert = null;
          this.isOwner = false;
          this.signatureCheck = null;
          if (!raw) {
            this.state = 'form';
            return of(null);
          }
          const id = normaliseCertificateId(raw);
          if (!id) {
            this.state = 'not-found';
            return of(null);
          }
          if (id !== raw) {
            // A tidied-up ID (lower case, no dashes): show it at its real address.
            void this.router.navigate(['/certificate', id], { replaceUrl: true });
            return of(null);
          }
          this.state = 'loading';
          return this.certificates.getPublic(id).pipe(
            map((cert) => ({ cert })),
            catchError(() => of({ cert: undefined }))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (!res) return;
        if (res.cert === undefined) {
          this.state = 'error';
          return;
        }
        this.cert = res.cert;
        this.state = res.cert ? 'found' : 'not-found';
        if (res.cert) {
          this.title.setTitle(`${res.cert.recipientName}: ${res.cert.programTitle} | ${issuerName(res.cert)} certificate`);
          void this.checkSignature(res.cert);
          this.checkOwner(res.cert.certId);
        }
      });
  }

  /**
   * Checks the signature against the site's public key, and that the seal code
   * is the one the signature gives (so the printed seal can be trusted too).
   */
  private async checkSignature(cert: PublicCertificate): Promise<void> {
    this.signatureCheck = null;
    let result = await checkSignature(cert, environment.certificateKeys);
    if (result === 'valid' && cert.signature && cert.sealCode !== (await sealCodeOf(cert.signature.value))) result = 'invalid';
    if (this.cert?.certId === cert.certId) this.signatureCheck = result;
  }

  /** The owner (or an admin) can read the full record; anyone else can't. */
  private checkOwner(certId: string): void {
    this.auth.currentUser$
      .pipe(
        switchMap((user) => (user ? this.certificates.canSeeFull(certId) : of(false))),
        takeUntil(this.destroy$)
      )
      .subscribe((owner) => (this.isOwner = owner));
  }

  get url(): string {
    return this.cert ? CertificateService.url(this.cert.certId) : '';
  }

  get heading(): string {
    return this.cert ? certificateHeading(this.cert.kind) : '';
  }

  /** Who issued it: ClimatEnlighten for workshops. */
  get issuer(): string {
    return this.cert ? issuerName(this.cert) : '';
  }

  get date(): Date | null {
    return this.cert ? programDateAsDate(this.cert.programDate) : null;
  }

  get linkedInUrl(): string {
    return this.cert ? linkedInAddUrl(this.cert, this.url) : '';
  }

  check(): void {
    const id = normaliseCertificateId(this.typedId);
    if (!id) {
      void this.uiUtil.presentToast('A certificate ID looks like WIOF-7KQ3-M9XD.', 'warning');
      return;
    }
    void this.router.navigate(['/certificate', id]);
  }

  download(): void {
    this.view?.print();
  }

  share(): void {
    if (!this.cert) return;
    void shareLink({ title: `${this.heading}: ${this.cert.programTitle}`, text: `My certificate from ${this.issuer}: ${this.cert.programTitle}`, url: this.url }, this.uiUtil);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
