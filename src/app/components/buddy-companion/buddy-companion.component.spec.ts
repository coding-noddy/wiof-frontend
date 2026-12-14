import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { BuddyCompanionComponent } from './buddy-companion.component';
import { BuddyService } from 'src/app/services/buddy.service';
import { UserProfileService } from 'src/app/services/user-profile.service';
import { ActivityService } from 'src/app/services/activity.service';
import { PassportService } from 'src/app/services/passport.service';
import { VoiceService } from 'src/app/services/voice.service';
import { BlogService } from 'src/app/services/blog.service';
import { NewsService } from 'src/app/services/news.service';

const kea = {
  slug: 'kea', no: 239, commonName: 'Kea', scientificName: 'Nestor notabilis', group: 'Bird', element: 'air', wikidataId: 'Q1',
  iucn: null, photo: { card: '', og: '', avatar: 'a.webp', author: 'A', licence: 'CC BY 4.0', sourceUrl: '' }, isActive: true, claimed: true
};

describe('BuddyCompanionComponent', () => {
  let fixture: ComponentFixture<BuddyCompanionComponent>;
  let component: BuddyCompanionComponent;
  let router: { url: string; events: Subject<unknown>; navigate: jasmine.Spy };
  let state$: BehaviorSubject<any>;

  let myStory: any = null;

  function setUp(phone: boolean, greetedDaysAgo: number | null = null) {
    spyOn(window, 'matchMedia').and.returnValue({ matches: phone } as MediaQueryList);
    localStorage.removeItem('wiof_buddy_minimised');
    localStorage.removeItem('wiof_buddy_stories_opened');
    sessionStorage.removeItem('wiof_buddy_welcome');
    if (greetedDaysAgo === null) {
      localStorage.removeItem('wiof_buddy_greeted');
    } else {
      const d = new Date();
      d.setDate(d.getDate() - greetedDaysAgo);
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('wiof_buddy_greeted', JSON.stringify({ u1: day }));
    }
    router = { url: '/home', events: new Subject(), navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)) };
    state$ = new BehaviorSubject<any>({
      uid: 'u1', available: true, species: kea,
      profile: { uid: 'u1', displayName: 'Ravi Kumar', currentStreak: 4, preferredElements: ['air'], onboarding: {} }
    });
    TestBed.configureTestingModule({
      declarations: [BuddyCompanionComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: Router, useValue: router },
        { provide: BuddyService, useValue: { state: state$, revealOpen$: new BehaviorSubject(false), openReveal$: new Subject(), myStory: () => of(myStory) } },
        { provide: UserProfileService, useValue: { resolveFirstName: () => 'Ravi' } },
        { provide: ActivityService, useValue: { getActivityCounts: () => of({ qualityReads: 1, videosCompleted: 0, totalActionsCompleted: 0, actionsByElement: {} }) } },
        { provide: PassportService, useValue: { stampDefs: () => of([]), stamps: () => of([]) } },
        { provide: VoiceService, useValue: { getPublishedItems: () => of([]) } },
        { provide: BlogService, useValue: { getBlogSummaries: () => of([
          { id: 'b1', slug: 'kea-in-the-alps', title: 'The Kea, the cleverest parrot', shortDescription: '', category: 'Air', publishDate: 1 },
          { id: 'b2', slug: 'solar', title: 'Rooftop solar', shortDescription: '', category: 'Energy', publishDate: 2 }
        ]) } },
        { provide: NewsService, useValue: { getLatestNews: () => of([]) } }
      ]
    });
    fixture = TestBed.createComponent(BuddyCompanionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    localStorage.removeItem('wiof_buddy_minimised');
    localStorage.removeItem('wiof_buddy_greeted');
    localStorage.removeItem('wiof_buddy_stories_opened');
    sessionStorage.removeItem('wiof_buddy_welcome');
  });

  it('welcomes the member back by name, with a hop, once a day', fakeAsync(() => {
    setUp(false, 3);
    tick();
    expect(component.lines[0].text).toBe("Welcome back, Ravi! It's been 3 days. I missed you.");
    expect(component.welcomeBounce).toBeTrue();
    tick(4000);
    expect(component.welcomeBounce).toBeFalse();
    component.ngOnDestroy();
    discardPeriodicTasks();
  }));

  it('asks the member to write its story', fakeAsync(() => {
    myStory = null;
    setUp(false);
    state$.next({ ...state$.value, profile: { ...state$.value.profile, buddy: { slug: 'kea', assignedAt: { toDate: () => new Date(Date.now() - 3 * 86400000) } } } });
    tick();
    const ask = component.lines.find((l) => /write my story/.test(l.text))!;
    expect(ask.link).toBe('/buddy/kea');
    expect(ask.fragment).toBe('my-story');
    component.ngOnDestroy();
    discardPeriodicTasks();
  }));

  it('says when WIOF sent its story back', fakeAsync(() => {
    myStory = { slug: 'kea', status: 'returned', note: 'More sources please' };
    setUp(false);
    tick();
    expect(component.lines.some((l) => l.text === 'WIOF sent my story back with a note. Shall we look at it together?')).toBeTrue();
    component.ngOnDestroy();
    discardPeriodicTasks();
    myStory = null;
  }));

  it('points to a WIOF story about its kind, once', fakeAsync(() => {
    setUp(false);
    tick();
    const story = component.lines.find((l) => l.storyId === 'blog:b1')!;
    expect(story.text).toBe('WIOF has a story about my kind: "The Kea, the cleverest parrot". Shall we read it?');
    component.follow(story);
    expect(router.navigate).toHaveBeenCalledWith(['/element/air/blog/kea-in-the-alps'], {});
    expect(JSON.parse(localStorage.getItem('wiof_buddy_stories_opened')!)).toEqual(['blog:b1']);
    component.ngOnDestroy();
    discardPeriodicTasks();
  }));

  it('talks about what the member has really done, with somewhere to go', fakeAsync(() => {
    setUp(false);
    tick();
    const texts = component.lines.map((l) => l.text);
    expect(texts[0]).toBe("Hi Ravi! I'm your Kea. No one else on WIOF has me.");
    expect(texts).toContain("Your next first step: watch a video. I'll be right here.");
    expect(texts).toContain("You haven't tried an Air action yet. Birds like me would love that.");
    expect(texts).toContain('4 days in a row on WIOF. I love seeing you here.');
    const act = component.lines.find((l) => /Air action/.test(l.text))!;
    component.follow(act);
    expect(router.navigate).toHaveBeenCalledWith(['/element/air/take-action'], {});
    component.ngOnDestroy();
    discardPeriodicTasks();
  }));

  it('stays hidden away from the home page', fakeAsync(() => {
    setUp(false);
    router.events.next(new NavigationEnd(1, '/voice', '/voice'));
    tick();
    expect(component.mode).toBe('hidden');
    component.ngOnDestroy();
  }));

  it('on a phone, tucks the bubble away by itself and brings the next line back on a tap', fakeAsync(() => {
    setUp(true);
    tick();
    expect(component.tucked).toBeFalse();
    tick(8000);
    expect(component.tucked).toBeTrue();
    expect(component.hasNews).toBeTrue();
    const before = component.lineIndex;
    component.portraitTap();
    expect(component.tucked).toBeFalse();
    expect(component.lineIndex).not.toBe(before);
    expect(router.navigate).not.toHaveBeenCalled();
    tick(8000);
    component.ngOnDestroy();
  }));
});
