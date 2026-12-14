import { Component, Input, OnChanges } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, combineLatest, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, shareReplay, switchMap, take } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from 'src/app/app.constants';
import { BuddyElement, BuddySpecies, ELEMENT_NAME, buddyMotion } from 'src/app/models/Buddy';
import { BuddyService } from 'src/app/services/buddy.service';

/** At most this many in the strip; the rest are counted. */
const SHOWN = 24;

export interface BuddyFamilyView {
  element: BuddyElement;
  name: string;
  /** Claimed species of this element, the visitor's own first. */
  members: BuddySpecies[];
  /** How many more there are beyond the strip. */
  more: number;
  /** The visitor's own buddy, when it is in this element. */
  mineSlug: string | null;
  /** What to invite the visitor to do: sign in, meet theirs, or nothing (they have one). */
  invite: 'sign-in' | 'meet' | null;
}

/**
 * "The Air family" (docs/SPECIES_PROPOSAL.md §11 B1): on an element page, every
 * buddy of that element already in a member's care. Species only, never who
 * holds them (buddy_species.claimed is all that is public). The visitor's own
 * buddy is marked "yours". Shown only while WIOF Buddy is open and the element
 * has at least one buddy; Energy and Spirit have none.
 */
@Component({
  selector: 'app-buddy-family',
  templateUrl: './buddy-family.component.html',
  styleUrls: ['./buddy-family.component.scss'],
  standalone: false
})
export class BuddyFamilyComponent implements OnChanges {
  /** The element, as a slug or a name ("air" or "Air"). */
  @Input() element = '';

  view$: Observable<BuddyFamilyView | null>;
  readonly motion = buddyMotion;

  private element$ = new BehaviorSubject<BuddyElement | null>(null);

  constructor(
    private firestore: AngularFirestore,
    private buddies: BuddyService,
    private router: Router
  ) {
    const members$ = this.element$.pipe(
      distinctUntilChanged(),
      switchMap((el) => {
        if (!el) return of([] as BuddySpecies[]);
        return this.firestore
          .collection<BuddySpecies>(FIREBASE_COLLECTION.BUDDY_SPECIES, (ref) => ref.where('claimed', '==', true).where('element', '==', el))
          .valueChanges({ idField: 'slug' })
          .pipe(
            map((list) => list.filter((s) => s.isActive !== false && s.photo?.avatar)),
            catchError(() => of([] as BuddySpecies[]))
          );
      })
    );
    this.view$ = combineLatest([this.element$, this.buddies.open$, this.buddies.state, members$]).pipe(
      map(([el, open, state, list]) => {
        if (!el || !(open || state?.available) || !list.length) return null;
        const mineSlug = state?.species?.element === el ? state.species.slug : null;
        const sorted = list.slice().sort((a, b) => (a.slug === mineSlug ? -1 : b.slug === mineSlug ? 1 : a.commonName.localeCompare(b.commonName)));
        const invite: BuddyFamilyView['invite'] = !state ? 'sign-in' : state.species ? null : state.available ? 'meet' : null;
        return { element: el, name: ELEMENT_NAME[el], members: sorted.slice(0, SHOWN), more: Math.max(0, sorted.length - SHOWN), mineSlug, invite };
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    );
  }

  ngOnChanges(): void {
    const slug = String(this.element || '').trim().toLowerCase();
    this.element$.next(slug in ELEMENT_NAME ? (slug as BuddyElement) : null);
  }

  /** A member without a buddy yet: the reveal lives on the home page. */
  meetYours(): void {
    void this.router.navigate(['/home']).then(() => this.buddies.state.pipe(take(1)).subscribe(() => this.buddies.openReveal$.next()));
  }

  trackBySlug(_: number, s: BuddySpecies): string {
    return s.slug;
  }
}
