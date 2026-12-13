import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { httpsCallable } from 'firebase/functions';
import { BehaviorSubject, Observable, Subject, combineLatest, firstValueFrom, from, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, shareReplay, switchMap } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from '../app.constants';
import { BuddyAssignment, BuddySpecies } from '../models/Buddy';
import { getWiofFunctions } from '../util/cloud-functions.util';
import { AdminWriteGuardService } from './admin-write-guard.service';
import { AuthService } from './auth.service';
import { UserProfile, UserProfileService } from './user-profile.service';

/** Where a signed-in member stands with their buddy. */
export interface BuddyState {
  uid: string;
  profile: UserProfile;
  /** Members may get one: the feature is open, or they are an admin trying it first. */
  available: boolean;
  /** Their buddy, once revealed. */
  species: BuddySpecies | null;
}

/**
 * WIOF Buddy (docs/SPECIES_PROPOSAL.md). Species are public; a member's own
 * buddy is on their profile (users/{uid}.buddy), set only by the assignBuddy
 * function. Admins can try it before site_settings/buddy.enabled is on.
 */
@Injectable({
  providedIn: 'root'
})
export class BuddyService {
  /** The reveal pop-up is open: other pop-ups (newsletter, welcome) wait. */
  readonly revealOpen$ = new BehaviorSubject<boolean>(false);
  /** The home-page "your buddy is waiting" card asks for the reveal pop-up. */
  readonly openReveal$ = new Subject<void>();
  /** The reveal was shown this visit: the signed-in welcome waits for the next one. */
  revealShownThisVisit = false;

  private enabled$?: Observable<boolean>;
  private state$?: Observable<BuddyState | null>;
  private speciesCache = new Map<string, Observable<BuddySpecies | null>>();

  constructor(
    private firestore: AngularFirestore,
    private auth: AuthService,
    private profiles: UserProfileService,
    private adminWriteGuard: AdminWriteGuardService
  ) {}

  /** Whether members can get a buddy (site_settings/buddy.enabled). No document means not yet. */
  get open$(): Observable<boolean> {
    return (this.enabled$ ??= this.firestore.collection(FIREBASE_COLLECTION.SITE_SETTINGS).doc<{ enabled?: boolean }>('buddy').valueChanges().pipe(
      map((d) => d?.enabled === true),
      catchError(() => of(false)),
      shareReplay({ bufferSize: 1, refCount: true })
    ));
  }

  /** The signed-in member's buddy state, or null for guests. */
  get state(): Observable<BuddyState | null> {
    return (this.state$ ??= this.auth.currentUser$.pipe(
      map((u) => u?.uid || null),
      distinctUntilChanged(),
      switchMap((uid) => {
        if (!uid) return of(null);
        const role$ = from(this.profiles.getRole(uid)).pipe(catchError(() => of('public' as const)));
        return combineLatest([this.profiles.getProfile(uid), this.open$, role$]).pipe(
          switchMap(([profile, open, role]) => {
            if (!profile) return of(null);
            const slug = profile.buddy?.slug || null;
            return (slug ? this.species(slug) : of(null)).pipe(
              map((species) => ({ uid, profile, available: open || role === 'admin', species }))
            );
          })
        );
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    ));
  }

  /** One species, live (null if missing or switched off). */
  species(slug: string): Observable<BuddySpecies | null> {
    let s = this.speciesCache.get(slug);
    if (!s) {
      s = this.firestore.collection(FIREBASE_COLLECTION.BUDDY_SPECIES).doc<BuddySpecies>(slug).valueChanges().pipe(
        map((d) => (d && d.isActive !== false ? { ...d, slug } : null)),
        catchError(() => of(null)),
        shareReplay({ bufferSize: 1, refCount: true })
      );
      this.speciesCache.set(slug, s);
    }
    return s;
  }

  /** Asks the server for the member's buddy (or the one they already have). */
  async reveal(): Promise<BuddyAssignment> {
    const call = httpsCallable<Record<string, never>, BuddyAssignment>(getWiofFunctions(), 'assignBuddy');
    return (await call({})).data;
  }

  /** Admin → Site Settings: how full the pool is. */
  async poolCounts(): Promise<{ total: number; claimed: number; inactive: number }> {
    await this.adminWriteGuard.assertAdmin();
    const ref = this.firestore.collection(FIREBASE_COLLECTION.BUDDY_SPECIES).ref;
    const [all, claimed, inactive] = await Promise.all([
      ref.get(),
      ref.where('claimed', '==', true).get(),
      ref.where('isActive', '==', false).get()
    ]);
    return { total: all.size, claimed: claimed.size, inactive: inactive.size };
  }

  async setOpen(enabled: boolean): Promise<void> {
    await this.adminWriteGuard.assertAdmin();
    await this.firestore.collection(FIREBASE_COLLECTION.SITE_SETTINGS).doc('buddy').set({ enabled });
  }

  async isOpenNow(): Promise<boolean> {
    return firstValueFrom(this.open$);
  }
}
