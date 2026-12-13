import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { combineLatest, Subject } from 'rxjs';
import { filter, map, startWith, takeUntil } from 'rxjs/operators';
import { BuddySpecies, IUCN_INFO, buddyMotion, groupNoun } from 'src/app/models/Buddy';
import { AnalyticsService } from 'src/app/services/analytics.service';
import { BuddyService } from 'src/app/services/buddy.service';
import { UserProfileService } from 'src/app/services/user-profile.service';
import { WELCOME_PATHS } from '../onboarding-overlay/onboarding-overlay.component';

/** "Later" hides the pop-up for the rest of this visit; the home card still waits. */
export const BUDDY_LATER_KEY = 'wiof_buddy_later';

type Step = 'waiting' | 'revealing' | 'revealed' | 'intro' | 'error';

/**
 * The WIOF Buddy reveal (docs/SPECIES_PROPOSAL.md §4): on the home page, a
 * signed-in member without a buddy sees their buddy waiting, hidden behind
 * leaves. Reveal asks the server for one (assignBuddy), shows it, and then
 * the buddy introduces WIOF in a few short lines. Shown to new and existing
 * members alike, on their first visit after launch (or to admins before).
 */
@Component({
  selector: 'app-buddy-reveal',
  templateUrl: './buddy-reveal.component.html',
  styleUrls: ['./buddy-reveal.component.scss'],
  standalone: false
})
export class BuddyRevealComponent implements OnInit, OnDestroy {
  visible = false;
  step: Step = 'waiting';
  species: BuddySpecies | null = null;
  firstName = '';
  errorText = '';
  introIndex = 0;

  readonly iucnInfo = IUCN_INFO;
  readonly motion = buddyMotion;
  readonly groupNoun = groupNoun;

  @ViewChild('dialog') dialog?: ElementRef<HTMLElement>;

  private destroy$ = new Subject<void>();
  private slug: string | null = null;

  constructor(private buddies: BuddyService, private profiles: UserProfileService, private router: Router, private analytics: AnalyticsService) {}

  /** What the buddy says after the reveal: a short tour of WIOF. */
  get introLines(): { text: string; icon: string }[] {
    return [
      { icon: 'home-outline', text: `I'll live on your home page from now on. Tap me any time to visit my page.` },
      { icon: 'earth-outline', text: `WIOF is about the five elements: Air, Water, Energy, Earth and Spirit. My kind needs all of them to be healthy.` },
      { icon: 'leaf-outline', text: `Take Action has small things you can do. Each one helps the places that animals like me need.` },
      { icon: 'ribbon-outline', text: `Your Planet Passport collects a stamp for the things you do. I'm on its first page now too.` }
    ];
  }

  ngOnInit(): void {
    const onHome$ = this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
      map((url) => WELCOME_PATHS.includes(url.split(/[?#]/)[0] || '/'))
    );
    combineLatest([onHome$, this.buddies.state])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([onHome, state]) => {
        if (this.visible) {
          if (!onHome && this.step === 'waiting') this.close(false);
          return;
        }
        if (!state || !onHome || !state.available || state.species) return;
        if (sessionStorage.getItem(BUDDY_LATER_KEY)) return;
        this.firstName = this.profiles.resolveFirstName(state.profile);
        this.open();
      });
    this.listenForRequests();
  }

  /** Opened again from the home-page card, after "Later". */
  private listenForRequests(): void {
    this.buddies.openReveal$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      sessionStorage.removeItem(BUDDY_LATER_KEY);
      if (!this.visible) this.open();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.buddies.revealOpen$.next(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible && this.step !== 'revealing') this.close(this.step === 'waiting' || this.step === 'error');
  }

  async reveal(): Promise<void> {
    if (this.step === 'revealing') return;
    this.step = 'revealing';
    this.errorText = '';
    // Let the leaves rustle for a moment, whatever the network does.
    const pause = new Promise((r) => setTimeout(r, 1400));
    try {
      const [result] = await Promise.all([this.buddies.reveal(), pause]);
      this.slug = result.slug;
      this.species = await new Promise<BuddySpecies | null>((resolve) => {
        const sub = this.buddies.species(result.slug).subscribe((s) => {
          if (s) { resolve(s); setTimeout(() => sub.unsubscribe()); }
        });
        setTimeout(() => resolve(null), 10000);
      });
      if (!this.species) throw new Error('species-missing');
      if (result.isNew) this.analytics.logBuddyRevealed(result.slug);
      this.step = 'revealed';
      this.focusDialog();
    } catch (err: any) {
      const code = String(err?.code || '');
      this.errorText = code.includes('resource-exhausted')
        ? 'New buddies are on their way. Please try again soon.'
        : code.includes('failed-precondition')
          ? (err?.message || 'WIOF Buddy is not open yet.')
          : "We couldn't reach your buddy just now. Please try again.";
      this.step = 'error';
    }
  }

  startIntro(): void {
    this.introIndex = 0;
    this.step = 'intro';
    this.focusDialog();
  }

  nextIntro(): void {
    if (this.introIndex < this.introLines.length - 1) this.introIndex++;
    else this.goToBuddy();
  }

  goToBuddy(): void {
    const slug = this.slug;
    this.close(false);
    if (slug) void this.router.navigate(['/buddy', slug]);
  }

  /** Closes; "later" means not again this visit. */
  close(later: boolean): void {
    if (later) sessionStorage.setItem(BUDDY_LATER_KEY, '1');
    this.visible = false;
    this.buddies.revealOpen$.next(false);
  }

  private open(): void {
    this.step = 'waiting';
    this.species = null;
    this.visible = true;
    this.buddies.revealShownThisVisit = true;
    this.buddies.revealOpen$.next(true);
    this.focusDialog(1000);
  }

  /** Same reason as the welcome pop-ups: the home sliders take focus while they start. */
  private focusDialog(delay = 0): void {
    setTimeout(() => this.dialog?.nativeElement.focus(), delay);
  }
}
