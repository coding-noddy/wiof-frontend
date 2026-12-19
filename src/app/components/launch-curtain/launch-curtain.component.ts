import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { CEREMONY_ENABLED_KEY, LaunchCeremonyService, RIBBON_CUT_KEY } from '../../services/launch-ceremony.service';

type CurtainState = 'hidden' | 'closed' | 'cutting' | 'opening';

/**
 * The ceremony day, 1 January 2027 (IST). On that day the curtain shows
 * *immediately* on a first visit and is then confirmed against Firestore
 * (hidden again if the admin switch is off). Asking Firestore first takes
 * ~2-3s on a cold load, so visitors would see the site before the curtain
 * closed over it. On any other day the curtain only appears once Firestore
 * says it's on, so nobody sees a stray curtain flash.
 */
const CEREMONY_STARTS = new Date('2027-01-01T00:00:00+05:30');
const CEREMONY_ENDS = new Date('2027-01-02T00:00:00+05:30');

export function isCeremonyDay(now: number): boolean {
  return now >= CEREMONY_STARTS.getTime() && now < CEREMONY_ENDS.getTime();
}

/** Pages that never show the ceremony. */
const EXCLUDED_PATH_PREFIXES = ['/admin-dashboard', '/login'];

interface ConfettiPiece {
  left: number;
  delay: number;
  duration: number;
  color: string;
  rotate: number;
  wide: boolean;
}

const CONFETTI_COLORS = ['#FFC26F', '#7AC2C5', '#FFFCF6', '#CAB79E', '#21999F'];

@Component({
    selector: 'app-launch-curtain',
    templateUrl: './launch-curtain.component.html',
    styleUrls: ['./launch-curtain.component.scss'],
    standalone: false
})
export class LaunchCurtainComponent implements OnInit, OnDestroy {
  state: CurtainState = 'hidden';
  confetti: ConfettiPiece[] = [];
  /** Visitors can't cut the ribbon until an admin unlocks it. Starts true
   *  so the button can't flash on before the live setting arrives. */
  locked = true;
  /** False until the live setting arrives: the curtain doesn't claim the
   *  ribbon is locked before it knows. */
  confirmed = false;
  opensAtLabel?: string;

  @ViewChild('cutBtn') cutBtn?: ElementRef<HTMLButtonElement>;

  private sub?: Subscription;
  private timers: any[] = [];
  private covered: Element[] = [];
  private readonly reducedMotion =
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  constructor(private launchCeremony: LaunchCeremonyService, private host: ElementRef<HTMLElement>, private zone: NgZone) {}

  ngOnInit(): void {
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    if (EXCLUDED_PATH_PREFIXES.some((p) => path.startsWith(p)) || this.read(RIBBON_CUT_KEY)) {
      return;
    }

    if (this.read(CEREMONY_ENABLED_KEY) === 'true' || isCeremonyDay(Date.now())) {
      this.show();
    }

    // Fail-safe: if the live setting never arrives (offline, blocked), don't
    // hold the visitor behind the curtain.
    let received = false;
    this.after(8000, () => {
      if (!received && this.state === 'closed') {
        this.close();
      }
    });

    // Live: an admin unlocking the ribbon reaches every open page at once;
    // switching the ceremony off releases visitors straight away.
    this.sub = this.launchCeremony.watch().subscribe((setting) => {
      received = true;
      this.write(CEREMONY_ENABLED_KEY, setting.enabled ? 'true' : null);
      if (!setting.enabled) {
        if (this.state === 'closed') {
          this.close();
        } else {
          this.sub?.unsubscribe();
        }
        return;
      }
      const wasLocked = this.locked;
      this.confirmed = true;
      this.locked = setting.ribbonLocked;
      this.opensAtLabel = setting.opensAtLabel;
      this.show();
      if (wasLocked && !this.locked) {
        this.after(50, () => this.cutBtn?.nativeElement.focus());
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.timers.forEach((t) => clearTimeout(t));
    this.uncoverSite();
  }

  /** Escape is Skip. Caught first (capture), so it never closes a pop-up
   *  hidden behind the curtain. */
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.state === 'closed') this.zone.run(() => this.skip());
  };

  cutRibbon(): void {
    if (this.state !== 'closed' || this.locked) {
      return;
    }
    this.sub?.unsubscribe();
    this.write(RIBBON_CUT_KEY, 'true');
    if (this.reducedMotion) {
      this.state = 'opening';
      this.after(400, () => this.hide());
      return;
    }
    this.confetti = this.makeConfetti(70);
    this.state = 'cutting';
    this.after(650, () => (this.state = 'opening'));
    // Curtains take 5s to open (see .curtain-panel); confetti runs up to
    // ~4.7s. Remove the overlay once both are done.
    this.after(650 + 5200, () => this.hide());
  }

  skip(): void {
    if (this.locked) {
      return;
    }
    this.sub?.unsubscribe();
    this.write(RIBBON_CUT_KEY, 'true');
    this.hide();
  }

  /** Hide without marking the ribbon cut (ceremony off / setting unavailable). */
  private close(): void {
    this.sub?.unsubscribe();
    this.hide();
  }

  private hide(): void {
    this.state = 'hidden';
    this.uncoverSite();
    // A welcome pop-up that opened behind the curtain gets its focus now.
    const waiting = this.host.nativeElement.parentElement?.querySelector<HTMLElement>(':scope > * > [role="dialog"]');
    (waiting?.hasAttribute('tabindex') ? waiting : waiting?.querySelector('button'))?.focus();
  }

  /** While the curtain is closed, nothing behind it can take focus or be read out. */
  private coverSite(): void {
    const siblings = Array.from(this.host.nativeElement.parentElement?.children || []);
    this.covered = siblings.filter((el) => el !== this.host.nativeElement && !el.hasAttribute('inert'));
    this.covered.forEach((el) => el.setAttribute('inert', ''));
    window.addEventListener('keydown', this.onEscape, true);
  }

  private uncoverSite(): void {
    this.covered.forEach((el) => el.removeAttribute('inert'));
    this.covered = [];
    window.removeEventListener('keydown', this.onEscape, true);
  }

  private show(): void {
    if (this.state !== 'hidden') {
      return;
    }
    this.state = 'closed';
    this.coverSite();
    // The welcome modal (behind this overlay) focuses its own close button
    // at 1s, and Ionic's gesture init can steal focus earlier still — so
    // focus the ribbon button after both.
    this.after(1300, () => {
      if (!this.locked) {
        this.cutBtn?.nativeElement.focus();
      }
    });
  }

  private makeConfetti(count: number): ConfettiPiece[] {
    return Array.from({ length: count }, () => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.9,
      duration: 2.2 + Math.random() * 1.6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotate: Math.floor(Math.random() * 360),
      wide: Math.random() > 0.5
    }));
  }

  private after(ms: number, fn: () => void): void {
    this.timers.push(setTimeout(fn, ms));
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string | null): void {
    try {
      if (value === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, value);
      }
    } catch {
      // localStorage unavailable — the ceremony just shows again next visit
    }
  }
}
