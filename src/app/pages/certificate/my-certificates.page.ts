import { Component } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Certificate, programDateAsDate } from 'src/app/models/Certificate';
import { AuthService } from 'src/app/services/auth.service';
import { CertificateService } from 'src/app/services/certificate.service';

/**
 * /my-certificates: the certificates WIOF issued to the email the member
 * signed in with. Signed out, it explains and offers Google sign-in (people
 * arrive here from the ClimatEnlighten page, so no redirect).
 */
@Component({
  selector: 'app-my-certificates',
  templateUrl: './my-certificates.page.html',
  styleUrls: ['../privacy-policy/privacy-policy.page.scss', './certificates.scss'],
  standalone: false
})
export class MyCertificatesPage {
  readonly user$: Observable<{ email: string } | null>;
  readonly certificates$: Observable<Certificate[]>;
  signingIn = false;

  constructor(private auth: AuthService, certificates: CertificateService) {
    this.user$ = auth.currentUser$.pipe(map((u) => (u ? { email: u.email || '' } : null)));
    this.certificates$ = certificates.mine$;
  }

  date(c: Certificate): Date {
    return programDateAsDate(c.programDate);
  }

  async signIn(): Promise<void> {
    if (this.signingIn) return;
    this.signingIn = true;
    try {
      await this.auth.signInWithGoogle();
    } catch {
      // Closed the Google window: stay here.
    } finally {
      this.signingIn = false;
    }
  }

  switchAccount(): void {
    this.auth.logout();
  }
}
