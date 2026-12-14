import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { combineLatest, Observable, of, Subject } from 'rxjs';
import { catchError, distinctUntilChanged, filter, map, shareReplay, startWith, switchMap, takeUntil } from 'rxjs/operators';
import { BUDDY_KEEPER_STAMP, BuddySpecies, CompanionContext, CompanionLine, DEFAULT_BUDDY_DAY, KindStoryCandidate, buddyDayLabel, buddyMotion, companionLines, daysTogether, nextBuddyDay, storyAboutKind } from 'src/app/models/Buddy';
import { Blog } from 'src/app/models/Blog';
import { firstSteps, showFirstSteps } from 'src/app/models/Journey';
import { voicePublishedDate } from 'src/app/models/VoiceItem';
import { ActivityService, toCalendarDay } from 'src/app/services/activity.service';
import { BlogService } from 'src/app/services/blog.service';
import { NewsService } from 'src/app/services/news.service';
import { BuddyService, BuddyState } from 'src/app/services/buddy.service';
import { PassportService } from 'src/app/services/passport.service';
import { UserProfileService } from 'src/app/services/user-profile.service';
import { VoiceService } from 'src/app/services/voice.service';
import { WELCOME_PATHS } from '../onboarding-overlay/onboarding-overlay.component';

const MINIMISED_KEY = 'wiof_buddy_minimised';
const LINE_EVERY_MS = 9000;
/** On a phone the bubble tucks itself away after this long, leaving just the portrait. */
const TUCK_AFTER_MS = 8000;
/** A stamp or a Voice item counts as new for two weeks. */
const NEW_FOR_MS = 14 * 24 * 60 * 60 * 1000;
const PHONE = '(max-width: 600px)';
/** localStorage: the day ('YYYY-MM-DD') the buddy last greeted each member on this device. */
const GREETED_KEY = 'wiof_buddy_greeted';
/** sessionStorage: this visit's hello, so it stays the same when the member comes back to home. */
const WELCOME_KEY = 'wiof_buddy_welcome';
/** localStorage: stories about its kind the member has already opened from the buddy. */
const STORIES_KEY = 'wiof_buddy_stories_opened';
/** A news story counts for the buddy for a month; blog posts don't age. */
const NEWS_FOR_MS = 30 * 24 * 60 * 60 * 1000;
/** The id of the home page's "This Week" heading, where the news is. */
export const THIS_WEEK_ID = 'this-week';

const readJson = <T>(store: Storage, key: string, fallback: T): T => {
  try {
    return JSON.parse(store.getItem(key) || '') ?? fallback;
  } catch {
    return fallback;
  }
};

/** Whole days between two 'YYYY-MM-DD' days. */
const dayGap = (from: string, to: string): number => {
  const d = (s: string) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd).getTime(); };
  return Math.round((d(to) - d(from)) / 86400000);
};

/**
 * The member's buddy on the home page (docs/SPECIES_PROPOSAL.md §4a, §11): a
 * small round portrait in the corner that moves the way its kind moves and
 * talks about what the member has really been doing (models/Buddy.ts
 * companionLines). Lines with somewhere to go get a button.
 *
 * Desktop: the bubble changes line every few seconds; "–" tucks the buddy away
 * (remembered). Phone: the bubble shows one line, then tucks itself away so it
 * doesn't cover the page; a dot on the portrait says there's more to hear, and
 * tapping the portrait brings the next line.
 *
 * Before the reveal it is a "your buddy is waiting" card that opens the reveal.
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
  lines: CompanionLine[] = [];
  lineIndex = 0;
  minimised = localStorage.getItem(MINIMISED_KEY) === '1';
  /** Phone only: the bubble tucked away by itself (not remembered, unlike minimised). */
  tucked = false;
  /** The bubble re-mounts per line so its entrance plays again. */
  lineKey = 0;
  readonly phone = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(PHONE).matches;

  readonly motion = buddyMotion;

  /** The first hello of the day: the buddy bounces in. */
  welcomeBounce = false;

  /** Lines already shown this visit (by text), for the phone's "something new" dot. */
  private seen = new Set<string>();
  private destroy$ = new Subject<void>();
  private timer?: ReturnType<typeof setInterval>;
  private tuckTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private buddies: BuddyService,
    private profiles: UserProfileService,
    private activity: ActivityService,
    private passport: PassportService,
    private voice: VoiceService,
    private blogs: BlogService,
    private news: NewsService,
    private router: Router
  ) {}

  /** WIOF's blog posts and recent news, read once a visit and only for a member with a buddy. */
  private stories$?: Observable<KindStoryCandidate[]>;
  private welcomes = new Map<string, { gapDays: number | null; hour: number }>();

  ngOnInit(): void {
    const onHome$ = this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url),
      map((url) => WELCOME_PATHS.includes(url.split(/[?#]/)[0] || '/'))
    );
    combineLatest([onHome$, this.buddies.state, this.buddies.revealOpen$])
      .pipe(
        switchMap(([onHome, state, revealOpen]) => {
          if (!onHome || !state || !state.available || revealOpen || !state.species) return of({ onHome, state, revealOpen, ctx: null });
          return this.context(state).pipe(map((ctx) => ({ onHome, state, revealOpen, ctx })));
        }),
        takeUntil(this.destroy$)
      )
      .subscribe(({ onHome, state, revealOpen, ctx }) => {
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
        const lines = companionLines(state.species, ctx || { firstName: this.profiles.resolveFirstName(state.profile) });
        const sameLines = !changed && lines.length === this.lines.length && lines.every((l, i) => l.text === this.lines[i].text);
        this.species = state.species;
        this.mode = 'buddy';
        if (!sameLines) {
          // Keep the member's place when the lines only gain or lose a nudge.
          const current = this.lines[this.lineIndex]?.text;
          this.lines = lines;
          const kept = current ? lines.findIndex((l) => l.text === current) : -1;
          this.lineIndex = changed || kept < 0 ? 0 : kept;
        }
        this.markSeen();
        this.startLines();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stopLines();
  }

  get line(): CompanionLine | null {
    return this.lines[this.lineIndex] || null;
  }

  /** Phone, tucked: a dot when a line not yet shown this visit is waiting. */
  get hasNews(): boolean {
    return this.lines.some((l) => !this.seen.has(l.text));
  }

  /** The portrait: on a tucked phone it brings the next line; otherwise it opens the buddy's page. */
  portraitTap(): void {
    if (this.minimised) {
      this.toggleMinimised();
    } else if (this.phone && this.tucked) {
      this.tucked = false;
      this.nextLine(true);
    } else {
      this.openPage();
    }
  }

  openPage(): void {
    if (this.species) void this.router.navigate(['/buddy', this.species.slug]);
  }

  /** The bubble's button. */
  follow(line: CompanionLine): void {
    if (!line.link) return;
    if (line.storyId) {
      const opened = readJson<string[]>(localStorage, STORIES_KEY, []);
      if (!opened.includes(line.storyId)) localStorage.setItem(STORIES_KEY, JSON.stringify([...opened, line.storyId].slice(-200)));
    }
    // A section of the home page the buddy is already on: scroll to it.
    const target = line.link === '/home' && line.fragment ? document.getElementById(line.fragment) : null;
    if (target) {
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      target.focus({ preventScroll: true });
      return;
    }
    void this.router.navigate([line.link], line.fragment ? { fragment: line.fragment } : {});
  }

  /**
   * The hello for this visit: how many days since the buddy last greeted the
   * member on this device. Worked out once a visit (sessionStorage), so going
   * to another page and back keeps the same hello; the bounce plays only the
   * first time, and not for a second visit the same day.
   */
  private welcomeFor(uid: string): { gapDays: number | null; hour: number } {
    const known = this.welcomes.get(uid);
    if (known) return known;
    const today = toCalendarDay(new Date());
    const hour = new Date().getHours();
    const visit = readJson<{ uid?: string; day?: string; gapDays?: number | null } | null>(sessionStorage, WELCOME_KEY, null);
    let gapDays: number | null;
    if (visit && visit.uid === uid && visit.day === today) {
      gapDays = visit.gapDays ?? null;
    } else {
      const greeted = readJson<Record<string, string>>(localStorage, GREETED_KEY, {});
      const last = greeted[uid];
      gapDays = last ? Math.max(0, dayGap(last, today)) : null;
      localStorage.setItem(GREETED_KEY, JSON.stringify({ ...greeted, [uid]: today }));
      sessionStorage.setItem(WELCOME_KEY, JSON.stringify({ uid, day: today, gapDays }));
      this.welcomeBounce = gapDays !== 0;
      if (this.welcomeBounce) setTimeout(() => (this.welcomeBounce = false), 4000);
    }
    const welcome = { gapDays, hour };
    this.welcomes.set(uid, welcome);
    return welcome;
  }

  private stories(): Observable<KindStoryCandidate[]> {
    if (this.stories$) return this.stories$;
    const blog$ = this.blogs.getBlogSummaries().pipe(
      map((list: Blog[]) => list.filter((b) => !b.unpublished && b.slug).map((b): KindStoryCandidate => ({
        id: `blog:${b.id}`,
        kind: 'blog',
        title: b.title,
        text: b.shortDescription,
        link: `/element/${String(b.category || 'earth').toLowerCase()}/blog/${b.slug}`,
        date: Blog.sortDate(b)
      }))),
      catchError(() => of([] as KindStoryCandidate[]))
    );
    const news$ = this.news.getLatestNews(30).pipe(
      map((list) => list
        .map((n): KindStoryCandidate => ({
          id: `news:${n.newsId}`,
          kind: 'news',
          title: n.headline,
          text: n.content,
          link: '/home',
          fragment: THIS_WEEK_ID,
          date: Number(n.date) < 1e12 ? Number(n.date) * 1000 : Number(n.date)
        }))
        .filter((n) => n.date >= Date.now() - NEWS_FOR_MS)),
      catchError(() => of([] as KindStoryCandidate[]))
    );
    return (this.stories$ = combineLatest([news$, blog$]).pipe(
      map(([n, b]) => [...n, ...b]),
      shareReplay({ bufferSize: 1, refCount: false })
    ));
  }

  openReveal(): void {
    this.buddies.openReveal$.next();
  }

  toggleMinimised(): void {
    this.minimised = !this.minimised;
    localStorage.setItem(MINIMISED_KEY, this.minimised ? '1' : '0');
    if (!this.minimised) {
      this.tucked = false;
      this.nextLine(true);
    }
  }

  /** The next line; on a phone, the next one not yet heard when there is one. */
  nextLine(preferNew = false): void {
    if (!this.lines.length) return;
    const unseen = preferNew ? this.lines.findIndex((l, i) => i !== this.lineIndex && !this.seen.has(l.text)) : -1;
    this.lineIndex = unseen >= 0 ? unseen : (this.lineIndex + 1) % this.lines.length;
    this.lineKey++;
    this.markSeen();
  }

  /** What the home page knows about the member, for the buddy's nudges. */
  private context(state: BuddyState): Observable<CompanionContext> {
    const firstName = this.profiles.resolveFirstName(state.profile);
    const metrics$ = this.activity.getActivityCounts(state.uid).pipe(catchError(() => of(null)), startWith(null));
    const stamp$ = combineLatest([this.passport.stampDefs(), this.passport.stamps(state.uid)]).pipe(
      map(([defs, records]) => {
        const since = Date.now() - NEW_FOR_MS;
        const newest = records
          .filter((r) => r.earnedAt && r.earnedAt.getTime() >= since)
          .sort((a, b) => b.earnedAt!.getTime() - a.earnedAt!.getTime())[0];
        const def = newest ? defs.find((d) => d.id === newest.stampId) : null;
        // The Buddy Keeper stamp, while it is still to earn.
        const keeperDef = defs.find((d) => d.id === BUDDY_KEEPER_STAMP && d.status === 'active');
        const keeper = keeperDef && !records.some((r) => r.stampId === BUDDY_KEEPER_STAMP)
          ? { name: keeperDef.name || keeperDef.title.join(' '), target: keeperDef.rule.target }
          : null;
        return { newStamp: def ? { name: def.name || def.title.join(' ') } : null, keeper };
      }),
      catchError(() => of({ newStamp: null, keeper: null })),
      startWith({ newStamp: null, keeper: null })
    );
    const voice$ = this.voice.getPublishedItems().pipe(
      map((items) => {
        const item = items[0];
        const at = item ? voicePublishedDate(item) : null;
        return item?.id && at && at.getTime() >= Date.now() - NEW_FOR_MS ? { id: item.id, title: item.title, type: item.type } : null;
      }),
      catchError(() => of(null)),
      startWith(null)
    );
    const species = state.species!;
    const story$ = this.stories().pipe(
      map((list) => {
        const st = storyAboutKind(species, list, new Set(readJson<string[]>(localStorage, STORIES_KEY, [])));
        return st ? { id: st.id, kind: st.kind, title: st.title, link: st.link, fragment: st.fragment } : null;
      }),
      startWith(null)
    );
    const welcome = this.welcomeFor(state.uid);
    const mine$ = this.buddies.myStory(state.uid).pipe(
      map((d) => {
        if (!d || d.slug !== species.slug) return { status: 'none' as const };
        const at = d.publishedAt?.toDate?.();
        return { status: d.status, fresh: !!at && at.getTime() >= Date.now() - NEW_FOR_MS };
      }),
      catchError(() => of(null)),
      startWith(null)
    );
    return combineLatest([metrics$, stamp$, voice$, story$, mine$]).pipe(
      map(([metrics, { newStamp, keeper }, newVoice, kindStory, story]) => {
        const steps = firstSteps(state.profile, metrics);
        const next = metrics && showFirstSteps(state.profile, steps) ? steps.find((s) => !s.done) : null;
        const assignedAt = state.profile?.buddy?.assignedAt;
        const special = nextBuddyDay(species);
        return {
          firstName,
          nextStep: next ? { title: next.title, link: next.link, fragment: next.fragment } : null,
          elementActions: metrics ? (metrics.actionsByElement || {})[species.element] || 0 : undefined,
          streak: state.profile?.currentStreak || 0,
          newStamp,
          newVoice,
          welcome,
          kindStory,
          story,
          daysTogether: daysTogether(assignedAt?.toDate ? assignedAt.toDate() : null),
          // Days with an action in its element, as the stamp counts them (user_metrics.ladder.elementDays).
          keeper: keeper && metrics ? { ...keeper, done: (metrics.ladder?.elementDays || {})[species.element] || 0 } : null,
          // Its special day, today or within a week (docs/SPECIES_PROPOSAL.md §12).
          buddyDay: special && special.inDays <= 7
            ? { name: special.day.name, inDays: special.inDays, date: buddyDayLabel(special.date), isDefault: special.day.id === DEFAULT_BUDDY_DAY.id }
            : null
        };
      }),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay({ bufferSize: 1, refCount: true })
    );
  }

  private markSeen(): void {
    const line = this.line;
    if (!line || this.minimised || (this.phone && this.tucked)) return;
    this.seen.add(line.text);
    if (this.phone) this.scheduleTuck();
  }

  private scheduleTuck(): void {
    if (this.tuckTimer) clearTimeout(this.tuckTimer);
    this.tuckTimer = setTimeout(() => (this.tucked = true), TUCK_AFTER_MS);
  }

  private startLines(): void {
    // On a phone, lines change only when the member asks (the portrait or "More").
    if (this.timer || this.phone) return;
    this.timer = setInterval(() => {
      if (!this.minimised && document.visibilityState === 'visible') this.nextLine();
    }, LINE_EVERY_MS);
  }

  private stopLines(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    if (this.tuckTimer) clearTimeout(this.tuckTimer);
    this.tuckTimer = undefined;
  }
}
