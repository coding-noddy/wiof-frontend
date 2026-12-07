import { Component, OnDestroy, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, first, switchMap, takeUntil } from 'rxjs/operators';
import { FeedbackDialogComponent } from 'src/app/components/feedback-dialog/feedback-dialog.component';
import { JOURNEY_ELEMENTS, preferredElements } from 'src/app/models/Journey';
import { VoiceItem, VoiceType, isVoiceClosed, itemsForElements } from 'src/app/models/VoiceItem';
import { AuthService } from 'src/app/services/auth.service';
import { UserProfileService } from 'src/app/services/user-profile.service';
import { VoiceService } from 'src/app/services/voice.service';

const ELEMENT_NAMES: Record<string, string> = Object.fromEntries(JOURNEY_ELEMENTS.map((e) => [e.slug, e.name]));

/** "Picked for your elements": a guest, a member who hasn't chosen elements, or the member's picks. */
export type ForYou =
  | { kind: 'guest' }
  | { kind: 'choose' }
  | { kind: 'picks'; elements: string[]; items: VoiceItem[] };

/** "Waters and Earth", "Air, Energy and Spirit". */
export function elementList(slugs: string[]): string {
  const names = slugs.map((s) => ELEMENT_NAMES[s] || s);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * WIOF Voice (9.1.0): issues to know about, pass on and speak up for.
 * A teal hero with live numbers, then "Picked for your elements" (the
 * member's chosen elements, from Settings), the petitions open now with
 * their own sign button, and Latest with filters. No sign-in needed to read.
 */
@Component({
  selector: 'app-voice',
  templateUrl: './voice.page.html',
  styleUrls: ['./voice.page.scss'],
  standalone: false
})
export class VoicePage implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  readonly elements = JOURNEY_ELEMENTS;
  readonly types: { value: '' | VoiceType; label: string }[] = [
    { value: '', label: 'Everything' },
    { value: 'post', label: 'Posts' },
    { value: 'petition', label: 'Petitions' }
  ];

  isLoading = true;
  loadError = false;
  private items: VoiceItem[] = [];
  /** Likes per post id. */
  likes: Record<string, number> = {};

  typeFilter: '' | VoiceType = '';
  elementFilter = '';

  /** Latest (filtered), its first item shown large when nothing is filtered. */
  latest: VoiceItem[] = [];
  closed: VoiceItem[] = [];
  petitionsOpen: VoiceItem[] = [];
  forYou: ForYou | null = null;

  /** The hero's numbers. */
  stats = { posts: 0, petitions: 0, elements: 0 };
  myLikes: number | null = null;

  constructor(
    private voice: VoiceService,
    private auth: AuthService,
    private profiles: UserProfileService,
    private modalCtrl: ModalController
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading = true;
    this.loadError = false;
    forkJoin([this.voice.getPublishedItems(), this.voice.getLikeCounts()]).pipe(takeUntil(this.destroy$)).subscribe({
      next: ([items, likes]) => {
        this.items = items;
        this.likes = likes;
        this.isLoading = false;
        this.buildSections();
        this.applyFilters();
        this.loadForYou();
      },
      error: () => {
        this.isLoading = false;
        this.loadError = true;
      }
    });
  }

  private buildSections(): void {
    const now = new Date();
    const open = this.items.filter((i) => !isVoiceClosed(i, now));
    this.petitionsOpen = open.filter((i) => i.type === 'petition').slice(0, 6);
    this.stats = {
      posts: open.filter((i) => i.type === 'post').length,
      petitions: this.petitionsOpen.length,
      elements: new Set(open.map((i) => i.element).filter(Boolean)).size
    };
  }

  /** The member's elements (Settings) decide "Picked for your elements". */
  private loadForYou(): void {
    this.auth.currentUser$
      .pipe(
        switchMap((user) => {
          if (!user) return of({ user: null, profile: null });
          return this.profiles.getProfile(user.uid).pipe(
            first(),
            catchError(() => of(null)),
            switchMap((profile) => of({ user, profile }))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe(async ({ user, profile }) => {
        if (!user) {
          this.forYou = { kind: 'guest' };
          this.myLikes = null;
          this.applyFilters();
          return;
        }
        const elements: string[] = preferredElements(profile);
        this.forYou = elements.length
          ? { kind: 'picks', elements, items: itemsForElements(this.items, elements) }
          : { kind: 'choose' };
        this.applyFilters();
        this.myLikes = await this.voice.countMyLikes(user.uid);
      });
  }

  setType(type: '' | VoiceType): void {
    this.typeFilter = type;
    this.applyFilters();
  }

  setElement(element: string): void {
    this.elementFilter = element;
    this.applyFilters();
  }

  get hasItems(): boolean {
    return this.items.length > 0;
  }

  get filtered(): boolean {
    return !!this.typeFilter || !!this.elementFilter;
  }

  /**
   * Latest, filtered. Unfiltered, it leaves out what the sections above
   * already show (the open petitions, the member's picks), so nothing appears
   * twice; a filter shows every match.
   */
  private applyFilters(): void {
    const now = new Date();
    const shown = this.items.filter(
      (i) => (!this.typeFilter || i.type === this.typeFilter) && (!this.elementFilter || i.element === this.elementFilter)
    );
    const above = new Set(
      this.filtered ? [] : [...this.petitionsOpen, ...(this.forYou?.kind === 'picks' ? this.forYou.items : [])].map((i) => i.id)
    );
    this.latest = shown.filter((i) => !isVoiceClosed(i, now) && !above.has(i.id));
    this.closed = shown.filter((i) => isVoiceClosed(i, now));
  }

  elementNames(slugs: string[]): string {
    return elementList(slugs);
  }

  async signIn(): Promise<void> {
    try {
      await this.auth.signInWithGoogle();
    } catch {
      // Closing the sign-in window is not an error.
    }
  }

  /** "Know something we should share?": the site's Share feedback form. */
  suggest(event: MouseEvent): void {
    void FeedbackDialogComponent.present(this.modalCtrl, event);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
