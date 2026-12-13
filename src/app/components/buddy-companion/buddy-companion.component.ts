import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { combineLatest, Subject } from 'rxjs';
import { filter, map, startWith, takeUntil } from 'rxjs/operators';
import { BuddySpecies, buddyMotion, companionLines } from 'src/app/models/Buddy';
import { BuddyService } from 'src/app/services/buddy.service';
import { UserProfileService } from 'src/app/services/user-profile.service';
import { WELCOME_PATHS } from '../onboarding-overlay/onboarding-overlay.component';

const MINIMISED_KEY = 'wiof_buddy_minimised';
const LINE_EVERY_MS = 9000;

/**
 * The member's buddy on the home page (docs/SPECIES_PROPOSAL.md §4a): a small
 * round portrait in the corner that moves the way its kind moves and says
 * something new now and then. Tapping it opens the buddy's page. It can be
 * tucked away to just the portrait. Before the reveal it is a "your buddy is
 * waiting" card that opens the reveal again.
 */
@Component({
  selector: 'app-buddy-companion',
  templateUrl: './buddy-companion.component.html',
  styleUrls: ['./buddy-companion.component.scss'],
  standalone: false
})
export class BuddyCompanionComponent implements OnInit, OnDestroy {
  mode: 'hidden' | 'waiting' | 'buddy' = 'hidden';
  species: BuddySpecies | null = null;
  lines: string[] = [];
  lineIndex = 0;
  minimised = localStorage.getItem(MINIMISED_KEY) === '1';
  /** The bubble re-mounts per line so its entrance plays again. */
  lineKey = 0;

  readonly motion = buddyMotion;

  private destroy$ = new Subject<void>();
  private timer?: ReturnType<typeof setInterval>;

  constructor(private buddies: BuddyService, private profiles: UserProfileService, private router: Router) {}

  ngOnInit(): void {
    const onHome$ = this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
      map((url) => WELCOME_PATHS.includes(url.split(/[?#]/)[0] || '/'))
    );
    combineLatest([onHome$, this.buddies.state, this.buddies.revealOpen$])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([onHome, state, revealOpen]) => {
        if (!onHome || !state || !state.available || revealOpen) {
          this.mode = 'hidden';
          this.stopLines();
          return;
        }
        if (!state.species) {
          this.mode = 'waiting';
          this.species = null;
          this.stopLines();
          return;
        }
        const changed = this.species?.slug !== state.species.slug;
        this.species = state.species;
        this.mode = 'buddy';
        if (changed || !this.lines.length) {
          this.lines = companionLines(state.species, this.profiles.resolveFirstName(state.profile));
          this.lineIndex = 0;
        }
        this.startLines();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stopLines();
  }

  openPage(): void {
    if (this.species) void this.router.navigate(['/buddy', this.species.slug]);
  }

  openReveal(): void {
    this.buddies.openReveal$.next();
  }

  toggleMinimised(): void {
    this.minimised = !this.minimised;
    localStorage.setItem(MINIMISED_KEY, this.minimised ? '1' : '0');
    if (!this.minimised) this.nextLine();
  }

  nextLine(): void {
    if (!this.lines.length) return;
    this.lineIndex = (this.lineIndex + 1) % this.lines.length;
    this.lineKey++;
  }

  private startLines(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (!this.minimised && document.visibilityState === 'visible') this.nextLine();
    }, LINE_EVERY_MS);
  }

  private stopLines(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
