import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Platform } from '@ionic/angular';
import { Observable, Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { SiteSettingsService } from '../../services/site-settings.service';
import { BuddyService } from '../../services/buddy.service';
import { CertificateService } from '../../services/certificate.service';
import { map } from 'rxjs/operators';
import firebase from 'firebase/compat/app';

@Component({
    selector: 'app-header',
    templateUrl: './header.component.html',
    styleUrls: ['./header.component.scss'],
    standalone: false
})
export class HeaderComponent implements OnInit, OnDestroy {
  wiofLogo: string = '../../assets/brand/logos/WIOF-full-logo.png';
  sub: Subscription;
  colorName: string;

  /** Observable of the current authenticated user (null when guest) */
  currentUser$: Observable<firebase.User | null>;
  /** The member's buddy, when they chose it as their picture (Settings). */
  buddyAvatar$: Observable<string | null>;
  /** "My Buddy" in the menus. */
  buddyMenu$: Observable<boolean>;
  /** "My Certificates" in the menus, for members who have one. */
  certificatesMenu$: Observable<boolean>;

  /** Observable boolean for template *ngIf binding */
  isAuthenticated$: Observable<boolean>;

  /** Whether "Voice" shows in the menus (Admin → Site Settings). */
  voiceMenu$: Observable<boolean>;

  /** Tracks whether mobile menu is open */
  mobileMenuOpen = false;

  /** Tracks whether sign-in is in progress */
  signingIn = false;

  constructor(
    public platform: Platform,
    private route: ActivatedRoute,
    private authService: AuthService,
    siteSettings: SiteSettingsService,
    buddies: BuddyService,
    certificates: CertificateService
  ) {
    this.certificatesMenu$ = certificates.mine$.pipe(map((list) => list.length > 0));
    this.buddyAvatar$ = buddies.avatar$;
    this.buddyMenu$ = buddies.menu$;
    this.voiceMenu$ = siteSettings.voiceMenuEnabled$;
    this.getColor();
    this.currentUser$ = this.authService.currentUser$;
    this.isAuthenticated$ = this.authService.isAuthenticated$;
  }

  ngOnInit() {}

  ngOnDestroy() {
    if (this.sub) {
      this.sub.unsubscribe();
    }
  }

  /**
   * Initiates Google sign-in popup directly from the header (no page navigation).
   */
  signIn(): void {
    this.signingIn = true;
    this.authService.signInWithGoogle()
      .then(() => {
        this.signingIn = false;
      })
      .catch(error => {
        this.signingIn = false;
        console.warn('Google sign-in failed or was cancelled:', error);
      });
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen = false;
  }

  logout(): void {
    this.authService.logout();
  }

  getColor() {
    const url_array = this.route.snapshot['_routerState'].url.split('/');
    if (url_array.includes('home')) {
      this.colorName = 'home';
    } else if (url_array.includes('earth')) {
      this.colorName = 'earth';
    } else if (url_array.includes('energy')) {
      this.colorName = 'energy';
    } else if (url_array.includes('air')) {
      this.colorName = 'airele';
    } else if (url_array.includes('water')) {
      this.colorName = 'water';
    } else if (url_array.includes('spirit')) {
      this.colorName = 'spirit';
    } else {
      this.colorName = 'home';
    }
  }
}
