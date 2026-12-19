import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { httpsCallable } from 'firebase/functions';
import { BehaviorSubject, Observable, Subject, combineLatest, firstValueFrom, from, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, shareReplay, switchMap } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from '../app.constants';
import { BuddyAssignment, BuddySpecies, BuddyStoryDraft, BuddyStoryPublic, StoryAnswers, isShown } from '../models/Buddy';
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

  /** The member's picture when they chose their buddy (Settings), else null: show their own photo. */
  get avatar$(): Observable<string | null> {
    return this.state.pipe(
      map((s) => (s?.profile?.avatarChoice === 'buddy' && s.species?.photo?.avatar ? s.species.photo.avatar : null)),
      distinctUntilChanged()
    );
  }

  /** "My Buddy" in the menus: while WIOF Buddy is open (or for admins trying it). */
  get menu$(): Observable<boolean> {
    return this.state.pipe(map((s) => !!s?.available), distinctUntilChanged());
  }

  /** One species, live (null if missing, or switched off before anyone got it). */
  species(slug: string): Observable<BuddySpecies | null> {
    let s = this.speciesCache.get(slug);
    if (!s) {
      s = this.firestore.collection(FIREBASE_COLLECTION.BUDDY_SPECIES).doc<BuddySpecies>(slug).valueChanges().pipe(
        map((d) => (d && isShown(d) ? { ...d, slug } : null)),
        catchError(() => of(null)),
        shareReplay({ bufferSize: 1, refCount: true })
      );
      this.speciesCache.set(slug, s);
    }
    return s;
  }

  /** The member's own story, live (null before they start one). */
  myStory(uid: string): Observable<BuddyStoryDraft | null> {
    return this.firestore.collection(FIREBASE_COLLECTION.BUDDY_STORIES).doc<BuddyStoryDraft>(uid).valueChanges().pipe(
      map((d) => d || null),
      catchError(() => of(null))
    );
  }

  /** A species' published story, if any. */
  publicStory(slug: string): Observable<BuddyStoryPublic | null> {
    return this.firestore.collection(FIREBASE_COLLECTION.BUDDY_STORY_PUBLIC).doc<BuddyStoryPublic>(slug).valueChanges().pipe(
      map((d) => d || null),
      catchError(() => of(null))
    );
  }

  /** Slugs with a published story in one element (the family strip's "Story" mark). */
  storySlugsIn(element: string): Observable<Set<string>> {
    return this.firestore.collection<BuddyStoryPublic>(FIREBASE_COLLECTION.BUDDY_STORY_PUBLIC, (ref) => ref.where('element', '==', element)).get().pipe(
      map((snap) => new Set(snap.docs.map((d) => d.id))),
      catchError(() => of(new Set<string>()))
    );
  }

  /** Saves the member's story as a draft, or sends it to WIOF. */
  async saveStory(answers: StoryAnswers, adult: boolean, submit: boolean): Promise<{ status: string }> {
    const call = httpsCallable<{ answers: StoryAnswers; adult: boolean; submit: boolean }, { status: string }>(getWiofFunctions(), 'saveBuddyStory');
    return (await call({ answers, adult, submit })).data;
  }

  /** Admin dashboard: how many stories are waiting for review. */
  async storiesWaiting(): Promise<number> {
    const snap = await firstValueFrom(this.firestore.collection(FIREBASE_COLLECTION.BUDDY_STORIES, (ref) => ref.where('status', '==', 'submitted')).get());
    return snap.size;
  }

  /** Home: published stories, newest first (for the story of the week). */
  publishedStories(max = 30): Observable<BuddyStoryPublic[]> {
    return this.firestore.collection<BuddyStoryPublic>(FIREBASE_COLLECTION.BUDDY_STORY_PUBLIC, (ref) => ref.orderBy('publishedAt', 'desc').limit(max)).get().pipe(
      map((snap) => snap.docs.map((d) => ({ ...d.data(), slug: d.id }))),
      catchError(() => of([] as BuddyStoryPublic[]))
    );
  }

  /** Admin → Buddy stories: every story that isn't a draft, newest first. */
  async storiesForReview(): Promise<(BuddyStoryDraft & { id: string })[]> {
    await this.adminWriteGuard.assertAdmin();
    const snap = await firstValueFrom(this.firestore.collection<BuddyStoryDraft>(FIREBASE_COLLECTION.BUDDY_STORIES, (ref) => ref.where('status', 'in', ['submitted', 'published', 'returned'])).get());
    const when = (s: BuddyStoryDraft) => (s.submittedAt?.toDate?.() || s.updatedAt?.toDate?.() || new Date(0)).getTime();
    return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => when(b) - when(a));
  }

  /** Admin: publish a story, send it back with a note, or unpublish it. */
  async reviewStory(uid: string, action: 'publish' | 'return' | 'unpublish', note = ''): Promise<{ status: string }> {
    await this.adminWriteGuard.assertAdmin();
    const call = httpsCallable<{ uid: string; action: string; note: string }, { status: string }>(getWiofFunctions(), 'reviewBuddyStory');
    return (await call({ uid, action, note })).data;
  }

  /** Asks the server for the member's buddy (or the one they already have). */
  async reveal(): Promise<BuddyAssignment> {
    const call = httpsCallable<Record<string, never>, BuddyAssignment>(getWiofFunctions(), 'assignBuddy');
    return (await call({})).data;
  }

  /**
   * Admin → Site Settings: how full the pool is. `inactive`: switched off and
   * free, so nobody will get them; `kept`: switched off, but a member has them.
   */
  async poolCounts(): Promise<{ total: number; claimed: number; inactive: number; kept: number }> {
    await this.adminWriteGuard.assertAdmin();
    const ref = this.firestore.collection(FIREBASE_COLLECTION.BUDDY_SPECIES).ref;
    const [all, claimed, inactive] = await Promise.all([
      ref.get(),
      ref.where('claimed', '==', true).get(),
      ref.where('isActive', '==', false).get()
    ]);
    const kept = inactive.docs.filter((d) => (d.data() as BuddySpecies).claimed === true).length;
    return { total: all.size, claimed: claimed.size, inactive: inactive.size - kept, kept };
  }

  async setOpen(enabled: boolean): Promise<void> {
    await this.adminWriteGuard.assertAdmin();
    await this.firestore.collection(FIREBASE_COLLECTION.SITE_SETTINGS).doc('buddy').set({ enabled });
  }

  async isOpenNow(): Promise<boolean> {
    return firstValueFrom(this.open$);
  }
}
