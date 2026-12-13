import { BehaviorSubject, Subject, of } from 'rxjs';
import { BUDDY_LATER_KEY, BuddyRevealComponent } from './buddy-reveal.component';

describe('BuddyRevealComponent', () => {
  let state$: BehaviorSubject<any>;
  let buddies: any;
  let router: any;
  let analytics: any;
  let component: BuddyRevealComponent;

  const pangolin = { slug: 'indian-pangolin', commonName: 'Indian Pangolin', group: 'Mammal', element: 'earth', photo: { avatar: 'a.webp' } };

  const create = (url = '/home') => {
    router.url = url;
    component = new BuddyRevealComponent(buddies, { resolveFirstName: (p: any) => p?.firstName || '' } as any, router, analytics);
    component.ngOnInit();
  };

  beforeEach(() => {
    sessionStorage.removeItem(BUDDY_LATER_KEY);
    state$ = new BehaviorSubject<any>({ uid: 'u1', profile: { firstName: 'Asha' }, available: true, species: null });
    buddies = {
      state: state$,
      revealOpen$: new BehaviorSubject(false),
      openReveal$: new Subject<void>(),
      revealShownThisVisit: false,
      reveal: jasmine.createSpy('reveal').and.resolveTo({ slug: 'indian-pangolin', isNew: true }),
      species: () => of(pangolin)
    };
    router = { url: '/home', events: new Subject(), navigate: jasmine.createSpy('navigate').and.resolveTo(true) };
    analytics = jasmine.createSpyObj('AnalyticsService', ['logBuddyRevealed']);
  });

  afterEach(() => component?.ngOnDestroy());

  it('shows the waiting buddy on home to a member without one, and tells the other pop-ups', () => {
    create();
    expect(component.visible).toBeTrue();
    expect(component.step).toBe('waiting');
    expect(component.firstName).toBe('Asha');
    expect(buddies.revealOpen$.value).toBeTrue();
    expect(buddies.revealShownThisVisit).toBeTrue();
  });

  it('stays away from guests, other pages, members who have a buddy, and before it opens', () => {
    state$.next(null);
    create();
    expect(component.visible).toBeFalse();
    state$.next({ uid: 'u1', profile: {}, available: true, species: null });
    component.ngOnDestroy();
    create('/voice');
    expect(component.visible).toBeFalse();
    component.ngOnDestroy();
    state$.next({ uid: 'u1', profile: {}, available: true, species: pangolin });
    create();
    expect(component.visible).toBeFalse();
    component.ngOnDestroy();
    state$.next({ uid: 'u1', profile: {}, available: false, species: null });
    create();
    expect(component.visible).toBeFalse();
  });

  it('"Later" hides it for the visit; the home card can open it again', () => {
    create();
    component.close(true);
    expect(component.visible).toBeFalse();
    expect(sessionStorage.getItem(BUDDY_LATER_KEY)).toBe('1');
    state$.next({ ...state$.value });
    expect(component.visible).toBeFalse();
    buddies.openReveal$.next();
    expect(component.visible).toBeTrue();
    expect(sessionStorage.getItem(BUDDY_LATER_KEY)).toBeNull();
  });

  it('reveals the buddy, logs it once, and then shows the tour', async () => {
    jasmine.clock().install();
    try {
      create();
      const done = component.reveal();
      expect(component.step).toBe('revealing');
      jasmine.clock().tick(1500);
      await done;
    } finally {
      jasmine.clock().uninstall();
    }
    expect(component.step).toBe('revealed');
    expect(component.species?.commonName).toBe('Indian Pangolin');
    expect(analytics.logBuddyRevealed).toHaveBeenCalledOnceWith('indian-pangolin');
    component.startIntro();
    for (let i = 0; i < component.introLines.length - 1; i++) component.nextIntro();
    component.nextIntro();
    expect(router.navigate).toHaveBeenCalledWith(['/buddy', 'indian-pangolin']);
    expect(component.visible).toBeFalse();
  });

  it('says kindly when the pool is empty', async () => {
    buddies.reveal.and.rejectWith({ code: 'functions/resource-exhausted' });
    jasmine.clock().install();
    try {
      create();
      const done = component.reveal();
      jasmine.clock().tick(1500);
      await done;
    } finally {
      jasmine.clock().uninstall();
    }
    expect(component.step).toBe('error');
    expect(component.errorText).toContain('New buddies are on their way');
  });
});
