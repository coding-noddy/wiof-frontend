import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  Certificate,
  CertificateKind,
  IssueResult,
  ParsedRecipientLine,
  PublicCertificate,
  parseRecipients
} from 'src/app/models/Certificate';
import { Workshop } from 'src/app/models/Workshop';
import { SiteSettingsService } from 'src/app/services/site-settings.service';
import { CertificateService } from 'src/app/services/certificate.service';
import { WorkshopService } from 'src/app/services/workshop.service';
import { UiUtilService } from 'src/app/util/UiUtilService';

/** Who signs workshop certificates (functions/certificates.js PROGRAMS.workshop), for the preview only. */
const SIGNATORIES_PREVIEW = [
  { name: 'Shivkumar Krishnamoorthy', title: 'Director, ClimatEnlighten' },
  { name: 'Devraj Soni', title: 'Director, ClimatEnlighten' }
];
/** Any 64 bytes, so the preview shows what a seal looks like. */
const SAMPLE_SIGNATURE = 'U2FtcGxlIHNlYWwgZm9yIHRoZSBwcmV2aWV3IG9ubHk7IGEgcmVhbCBvbmUgY29tZXMgZnJvbSBXSU9GJ3Mga2V5Lg';

/**
 * Admin → Certificates (docs/CERTIFICATES.md). Pick a workshop that has
 * ended, paste who took part ("Name, email" per line, straight from a
 * spreadsheet or the registration form's responses), check the list, and
 * issue. Each person gets a certificate ID; the website draws the
 * certificate from it. Below: everyone issued one for that workshop, to fix
 * a name, revoke or restore, and copy the list to email people their links.
 *
 * Later, when people register for workshops on WIOF, the paste box gets a
 * second source: the workshop's registered attendees, ticked off here.
 */
@Component({
  selector: 'app-certificates-admin',
  templateUrl: './certificates-admin.page.html',
  styleUrls: ['../workshops/workshops.page.scss', './certificates-admin.page.scss'],
  standalone: false
})
export class CertificatesAdminPage implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  workshops: Workshop[] = [];
  workshopsLoading = true;
  selectedId = '';

  kind: CertificateKind = 'participation';
  pasted = '';
  checked: ParsedRecipientLine[] | null = null;
  issuing = false;
  /** "Email each person their certificate": ticked by default (user's decision, 2026-12-18). */
  sendEmail = true;
  /** Site Settings → Emails → Certificates. */
  certificateEmailsOn = true;
  /** Certificate IDs whose email is being (re)sent. */
  resending = new Set<string>();
  lastResult: IssueResult | null = null;

  issued: Certificate[] = [];
  issuedLoading = false;
  filter = '';

  emailSearch = '';
  emailResults: Certificate[] | null = null;

  constructor(
    private workshopService: WorkshopService,
    private certificates: CertificateService,
    private uiUtil: UiUtilService,
    private alerts: AlertController,
    private route: ActivatedRoute,
    private router: Router,
    private siteSettings: SiteSettingsService
  ) {}

  ngOnInit(): void {
    // Certificate emails can be switched off in Site Settings → Emails.
    this.siteSettings.emailSettings().then((s) => (this.certificateEmailsOn = s.types.certificate), () => undefined);
    this.workshopService.getAllWorkshops().pipe(takeUntil(this.destroy$)).subscribe({
      next: (list) => {
        this.workshops = list;
        this.workshopsLoading = false;
        const wanted = this.route.snapshot.queryParamMap.get('workshop');
        const first = list.find((w) => w.id === wanted && this.isOver(w)) || list.find((w) => this.isOver(w));
        if (first?.id) this.select(first.id);
      },
      error: () => {
        this.workshopsLoading = false;
        void this.uiUtil.presentToast("Couldn't load workshops. Please refresh.", 'error');
      }
    });
  }

  isOver(w: Workshop): boolean {
    return WorkshopService.isOver(w);
  }

  get selected(): Workshop | undefined {
    return this.workshops.find((w) => w.id === this.selectedId);
  }

  eventDate(w: Workshop): Date {
    return WorkshopService.eventDateAsDate(w.eventDate);
  }

  select(id: string): void {
    this.selectedId = id;
    this.checked = null;
    this.lastResult = null;
    this.filter = '';
    void this.router.navigate([], { queryParams: { workshop: id }, replaceUrl: true });
    this.loadIssued();
  }

  loadIssued(): void {
    if (!this.selectedId) return;
    this.issuedLoading = true;
    this.certificates.forProgram(this.selectedId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (list) => {
        this.issued = list;
        this.issuedLoading = false;
      },
      error: () => {
        this.issuedLoading = false;
        void this.uiUtil.presentToast("Couldn't load the certificates. Please refresh.", 'error');
      }
    });
  }

  // ── Issuing ────────────────────────────────────────────────────────

  checkList(): void {
    const issuedEmails = new Set(this.issued.map((c) => c.recipientEmail));
    this.checked = parseRecipients(this.pasted).map((r) =>
      !r.problem && issuedEmails.has(r.email) ? { ...r, problem: 'Already has a certificate for this workshop' } : r
    );
    this.lastResult = null;
  }

  get ready(): ParsedRecipientLine[] {
    return (this.checked || []).filter((r) => !r.problem);
  }

  get problems(): ParsedRecipientLine[] {
    return (this.checked || []).filter((r) => !!r.problem);
  }

  /** What the first certificate will look like, before anything is issued. */
  get preview(): PublicCertificate | null {
    const w = this.selected;
    const first = this.ready[0];
    if (!w || !first) return null;
    return {
      certId: 'CE-XXXX-XXXX',
      kind: this.kind,
      programType: 'workshop',
      programTitle: w.title,
      programDate: w.eventDate,
      issuer: 'ClimatEnlighten',
      recipientName: first.name,
      // Shown as on a real one; the seal here is a sample (the real one
      // comes from the certificate's own signature when it's issued).
      signatories: SIGNATORIES_PREVIEW,
      signature: { alg: 'Ed25519', kid: 'preview', value: SAMPLE_SIGNATURE },
      sealCode: 'XXXX-XXXX',
      status: 'valid'
    };
  }

  issue(): void {
    const w = this.selected;
    const people = this.ready;
    if (!w?.id || !people.length || this.issuing) return;
    this.issuing = true;
    this.certificates
      .issue('workshop', w.id, this.kind, people.map((p) => ({ name: p.name, email: p.email })), this.sendEmail && this.certificateEmailsOn)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.issuing = false;
          this.lastResult = res;
          this.checked = null;
          if (!res.invalid) this.pasted = '';
          const emailed = res.emailed !== undefined ? `, ${res.emailed} emailed` : '';
          void this.uiUtil.presentToast(`${res.issued} certificate${res.issued === 1 ? '' : 's'} issued${emailed}`, res.emailFailed ? 'warning' : 'success');
          this.loadIssued();
        },
        error: (e) => {
          this.issuing = false;
          void this.uiUtil.presentToast(e?.message || "Couldn't issue the certificates. Please try again.", 'error', 6000);
        }
      });
  }

  // ── Issued list ────────────────────────────────────────────────────

  get shown(): Certificate[] {
    const q = this.filter.trim().toLowerCase();
    if (!q) return this.issued;
    return this.issued.filter(
      (c) => c.recipientName.toLowerCase().includes(q) || c.recipientEmail.includes(q) || c.certId.toLowerCase().includes(q)
    );
  }

  /** "Sent 18 Dec" / "Not sent" for the Email column. */
  emailLabel(c: Certificate): string {
    const at = c.emailedAt?.toDate?.() as Date | undefined;
    if (at) return `Sent ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}${(c.emailCount || 0) > 1 ? ` (${c.emailCount}×)` : ''}`;
    return c.emailError ? 'Failed' : 'Not sent';
  }

  resendEmail(c: Certificate): void {
    if (this.resending.has(c.certId)) return;
    this.resending.add(c.certId);
    this.certificates.resendEmail(c.certId).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.resending.delete(c.certId);
        void this.uiUtil.presentToast(`Emailed to ${c.recipientEmail}`, 'success');
        this.loadIssued();
      },
      error: (e) => {
        this.resending.delete(c.certId);
        void this.uiUtil.presentToast(e?.message || "Couldn't send the email. Please try again.", 'error', 6000);
        this.loadIssued();
      }
    });
  }

  /** Issued before signing existed: no seal, no signature. */
  get unsignedCount(): number {
    return this.issued.filter((c) => !c.signature?.value).length;
  }

  signingOlder = false;

  signOlder(): void {
    if (this.signingOlder) return;
    this.signingOlder = true;
    this.certificates.signUnsigned().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.signingOlder = false;
        void this.uiUtil.presentToast(`${res.signed} certificate${res.signed === 1 ? '' : 's'} signed`, 'success');
        this.loadIssued();
      },
      error: (e) => {
        this.signingOlder = false;
        void this.uiUtil.presentToast(e?.message || "Couldn't sign them. Please try again.", 'error');
      }
    });
  }

  get validCount(): number {
    return this.issued.filter((c) => c.status === 'valid').length;
  }

  url(c: Certificate): string {
    return CertificateService.url(c.certId);
  }

  async copy(text: string, done = 'Copied'): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      void this.uiUtil.presentToast(done, 'success', 2000);
    } catch {
      void this.uiUtil.presentToast("Couldn't copy. Please select and copy it yourself.", 'error');
    }
  }

  /**
   * Everyone's link as a table (paste into a spreadsheet or mail merge) to
   * email people their certificates.
   */
  copyForEmail(): void {
    const rows = this.issued
      .filter((c) => c.status === 'valid')
      .map((c) => [c.recipientName, c.recipientEmail, c.certId, this.url(c)].join('\t'));
    void this.copy(['Name\tEmail\tCertificate ID\tLink', ...rows].join('\n'), `${rows.length} rows copied: paste them into a spreadsheet`);
  }

  async rename(c: Certificate): Promise<void> {
    const alert = await this.alerts.create({
      cssClass: 'wiof-alert',
      header: 'Fix the name',
      message: `As it should appear on certificate ${c.certId}. The ID and link stay the same.`,
      inputs: [{ name: 'name', type: 'text', value: c.recipientName, attributes: { maxlength: 80 } }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Save', handler: (v) => this.change(c, 'rename', { name: v.name }) }
      ]
    });
    await alert.present();
  }

  async revoke(c: Certificate): Promise<void> {
    const alert = await this.alerts.create({
      cssClass: 'wiof-alert',
      header: 'Revoke this certificate?',
      message: `${c.recipientName}'s certificate (${c.certId}) will show as revoked to anyone who opens it, and leave their My Certificates. You can restore it later.`,
      inputs: [{ name: 'reason', type: 'text', placeholder: 'Reason (only admins see it)', attributes: { maxlength: 300 } }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Revoke', role: 'destructive', handler: (v) => this.change(c, 'revoke', { reason: v.reason }) }
      ]
    });
    await alert.present();
  }

  restore(c: Certificate): void {
    this.change(c, 'restore');
  }

  private change(c: Certificate, action: 'rename' | 'revoke' | 'restore', extra: { name?: string; reason?: string } = {}): void {
    this.certificates.update(c.certId, action, extra).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        c.status = res.status as Certificate['status'];
        c.recipientName = res.recipientName;
        if (action === 'revoke') c.revokeReason = extra.reason || null;
        void this.uiUtil.presentToast({ rename: 'Name updated', revoke: 'Certificate revoked', restore: 'Certificate restored' }[action], 'success');
      },
      error: (e) => void this.uiUtil.presentToast(e?.message || "Couldn't save the change. Please try again.", 'error')
    });
  }

  // ── Find by email ──────────────────────────────────────────────────

  findByEmail(): void {
    const email = this.emailSearch.trim();
    if (!email) return;
    this.certificates.forEmail(email).pipe(takeUntil(this.destroy$)).subscribe({
      next: (list) => (this.emailResults = list),
      error: () => void this.uiUtil.presentToast("Couldn't search. Please try again.", 'error')
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
