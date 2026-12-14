import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, combineLatest, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, take, tap } from 'rxjs/operators';
import { BuddyDay, BuddySpecies, DEFAULT_BUDDY_DAY, ELEMENT_NAME, IUCN_INFO, buddyMotion, buddyShareText, careIdeas, daysTogether, groupNoun, nextBuddyDay, storyParagraphs } from 'src/app/models/Buddy';
import { AnalyticsService } from 'src/app/services/analytics.service';
import { AuthService } from 'src/app/services/auth.service';
import { BuddyService, BuddyState } from 'src/app/services/buddy.service';
import { PageTrackingService } from 'src/app/services/page-tracking.service';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { buddyShareImage } from 'src/app/util/buddy-share-image';
import { shareOrDownload } from 'src/app/util/share-file';
import { shareLink } from 'src/app/util/share-link';

interface BuddyView {
  species: BuddySpecies;
  /** The visitor is the member whose buddy this is. */
  mine: boolean;
  /** Who is looking: a guest, a member without a buddy yet, or a member with another buddy. */
  visitor: 'guest' | 'member-without' | 'member-with' | 'owner';
  /** The visitor's own buddy, when they have another one. */
  ownSlug: string | null;
  /** Members can get one now (open, or an admin trying it). */
  available: boolean;
  /** For its member: "since 14 December 2026", and whole days together. */
  since: { date: string; days: number } | null;
  /** Its next special day (docs/SPECIES_PROPOSAL.md §12). */
  special: { day: BuddyDay; date: string; inDays: number; isDefault: boolean } | null;
}

/**
 * A WIOF Buddy's page (/buddy/:slug): the animal or bird, where its facts and
 * photo come from, and ways to take care of its kind. For its member it says
 * "yours" and offers the share card; for anyone else it never says whose it
 * is, and invites them to meet their own. /buddy alone sends a member to
 * their buddy, or explains the idea.
 */
@Component({
  selector: 'app-buddy',
  templateUrl: './buddy.page.html',
  styleUrls: ['./buddy.page.scss'],
  standalone: false
})
export class BuddyPage implements OnInit {
  view$: Observable<BuddyView | 'missing' | 'about' | null> = of(null);
  sharing = false;
  signingIn = false;

  readonly iucnInfo = IUCN_INFO;
  readonly elementName = ELEMENT_NAME;
  readonly motion = buddyMotion;
  readonly groupNoun = groupNoun;
  readonly careIdeas = careIdeas;
  readonly storyParagraphs = storyParagraphs;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private buddies: BuddyService,
    private auth: AuthService,
    private analytics: AnalyticsService,
    private pageTracking: PageTrackingService,
    private uiUtil: UiUtilService
  ) {}

  get buddiesSignedIn$(): Observable<boolean> {
    return this.auth.isAuthenticated$;
  }

  /** A signed-in member can get their buddy now (open, or an admin trying it). */
  get buddyAvailable$(): Observable<boolean> {
    return this.buddies.menu$;
  }

  ngOnInit(): void {
    const slug$ = this.route.paramMap.pipe(map((p) => p.get('slug') || ''));
    this.view$ = combineLatest([slug$, this.buddies.state]).pipe(
      switchMap(([slug, state]) => {
        if (!slug) {
          // /buddy: a member with a buddy goes to it; everyone else reads about the idea.
          if (state?.species) {
            void this.router.navigate(['/buddy', state.species.slug], { replaceUrl: true });
            return of(null);
          }
          return of('about' as const);
        }
        return this.buddies.species(slug).pipe(map((species) => (species ? this.toView(species, state) : ('missing' as const))));
      }),
      tap((view) => this.pageTracking.setContentTitle(view && view !== 'missing' && view !== 'about' ? view.species.commonName : null)),
      catchError(() => of('missing' as const)),
      shareReplay(1)
    );
  }

  private toView(species: BuddySpecies, state: BuddyState | null): BuddyView {
    const ownSlug = state?.species?.slug || null;
    const mine = !!ownSlug && ownSlug === species.slug;
    const visitor: BuddyView['visitor'] = !state ? 'guest' : mine ? 'owner' : ownSlug ? 'member-with' : 'member-without';
    const at = mine ? state?.profile?.buddy?.assignedAt?.toDate?.() : null;
    const days = at ? daysTogether(at) : undefined;
    const since = at && days !== undefined ? { date: at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), days } : null;
    const next = nextBuddyDay(species);
    const special = next
      ? { day: next.day, date: next.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), inDays: next.inDays, isDefault: next.day.id === DEFAULT_BUDDY_DAY.id }
      : null;
    return { species, mine, visitor, ownSlug, available: !!state?.available, since, special };
  }

  /** "As of 4 January 2023", from the Wikidata reference date. */
  asOf(s: BuddySpecies): string {
    const d = s.iucn?.asOf ? new Date(s.iucn.asOf) : null;
    return d && !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  }

  async shareImage(view: BuddyView): Promise<void> {
    if (this.sharing) return;
    this.sharing = true;
    try {
      const blob = await buddyShareImage(view.species);
      const caption = `${buddyShareText(view.species.commonName)} Meet yours: ${this.pageUrl(view)}`;
      const result = await shareOrDownload(blob, `wiof-buddy-${view.species.slug}.png`, 'My WIOF Buddy', caption);
      if (result.method !== 'cancel') this.analytics.logBuddyShared(view.species.slug, 'image');
      if (result.method === 'download') {
        void this.uiUtil.presentToast(result.copied ? 'Image saved, and the caption copied. Paste it into your post.' : 'Image saved.', 'success', 3500);
      }
    } catch (err) {
      console.warn('Buddy share image failed:', err);
      void this.uiUtil.presentToast("Couldn't make the image just now. Sharing the link instead.", 'error');
      await this.shareLinkOnly(view);
    } finally {
      this.sharing = false;
    }
  }

  async shareLinkOnly(view: BuddyView): Promise<void> {
    this.analytics.logBuddyShared(view.species.slug, 'link');
    await shareLink({ title: 'My WIOF Buddy', text: buddyShareText(view.species.commonName), url: this.pageUrl(view) }, this.uiUtil);
  }

  signIn(): void {
    this.signingIn = true;
    this.auth.signInWithGoogle()
      .then(() => {
        this.signingIn = false;
        void this.router.navigate(['/home']);
      })
      .catch(() => (this.signingIn = false));
  }

  /** A member without a buddy: the reveal lives on the home page. */
  meetMine(): void {
    void this.router.navigate(['/home']).then(() => this.buddies.state.pipe(take(1)).subscribe(() => this.buddies.openReveal$.next()));
  }

  private pageUrl(view: BuddyView): string {
    return `${window.location.origin}/buddy/${view.species.slug}`;
  }
}
