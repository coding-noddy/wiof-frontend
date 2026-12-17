import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from 'src/app/services/auth.service';

/**
 * /delete-account: how to delete a WIOF account and what is deleted.
 * Google Play links here from the app's store listing, so it works for
 * someone who no longer has the app: they sign in, then go to Settings.
 */
@Component({
  selector: 'app-delete-account',
  templateUrl: './delete-account.page.html',
  styleUrls: ['../privacy-policy/privacy-policy.page.scss', './delete-account.page.scss'],
  standalone: false
})
export class DeleteAccountPage {
  readonly user$: Observable<unknown>;
  signingIn = false;

  constructor(private auth: AuthService, private router: Router) {
    this.user$ = auth.currentUser$;
  }

  async signInToDelete(): Promise<void> {
    if (this.signingIn) return;
    this.signingIn = true;
    try {
      await this.auth.signInWithGoogle();
      await this.router.navigate(['/settings'], { fragment: 'delete-account' });
    } catch {
      // Closed the Google window: stay here.
    } finally {
      this.signingIn = false;
    }
  }
}
