import { NavigationEnd } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { JourneyWelcomeComponent } from './journey-welcome.component';

describe('JourneyWelcomeComponent', () => {
  let user$: BehaviorSubject<any>;
  let profile$: BehaviorSubject<any>;
  let events$: Subject<any>;
  let profiles: any;
  let router: any;
  let buddyState$: BehaviorSubject<any>;
  let buddies: any;
  let component: JourneyWelcomeComponent;

  const create = (url = '/home') => {
    router.url = url;
    component = new JourneyWelcomeComponent({ currentUser$: user$ } as any, profiles, router, buddies);
    component.ngOnInit();
  };

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ uid: 'u1' });
    profile$ = new BehaviorSubject<any>({ uid: 'u1', preferredElements: [], firstName: 'Asha' });
    events$ = new Subject();
    profiles = {
      getProfile: () => profile$,
      resolveFirstName: (p: any) => p?.firstName || '',
      completeWelcome: jasmine.createSpy('completeWelcome').and.resolveTo()
    };
    router = { url: '/home', events: events$, navigateByUrl: jasmine.createSpy('navigateByUrl').and.resolveTo(true) };
    // No WIOF Buddy waiting, unless a test says so.
    buddyState$ = new BehaviorSubject<any>(null);
    buddies = { state: buddyState$, revealShownThisVisit: false };
    sessionStorage.removeItem('wiof_buddy_later');
  });

  it('waits while a WIOF Buddy reveal is due, and after one was shown this visit', () => {
    buddyState$.next({ available: true, species: null });
    create();
    expect(component.visible).toBeFalse();
    // The reveal opens (and marks itself shown), then the buddy arrives.
    buddies.revealShownThisVisit = true;
    buddyState$.next({ available: true, species: { slug: 'indian-pangolin' } });
    expect(component.visible).toBeFalse();
  });

  it('shows as before when WIOF Buddy is not open to the member', () => {
    buddyState$.next({ available: false, species: null });
    create();
    expect(component.visible).toBeTrue();
  });

  afterEach(() => component.ngOnDestroy());

  it('opens on home for a signed-in user who needs it', () => {
    create();
    expect(component.visible).toBeTrue();
    expect(component.firstName).toBe('Asha');
  });

  it('stays closed for guests, off home, and for users who already chose elements', () => {
    user$.next(null);
    create();
    expect(component.visible).toBeFalse();
    component.ngOnDestroy();

    user$.next({ uid: 'u1' });
    create('/element/earth/blog/x');
    expect(component.visible).toBeFalse();
    component.ngOnDestroy();

    profile$.next({ uid: 'u1', preferredElements: ['air'] });
    create();
    expect(component.visible).toBeFalse();
  });

  it('closes when the user navigates away without choosing, and comes back on home', () => {
    create();
    events$.next(new NavigationEnd(1, '/take-action', '/take-action'));
    expect(component.visible).toBeFalse();
    events$.next(new NavigationEnd(2, '/home', '/home'));
    expect(component.visible).toBeTrue();
  });

  it('saves the chosen elements in site order, then goes to the chosen start', async () => {
    create();
    component.toggle('earth');
    component.toggle('air');
    component.next();
    expect(component.startElement.slug).toBe('air');
    await component.finish(component.starts[1].link);
    expect(profiles.completeWelcome).toHaveBeenCalledWith('u1', ['air', 'earth']);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/element/air/take-action');
    expect(component.visible).toBeFalse();
  });

  it('skipping saves no elements but still counts as done, and stays closed after the profile updates', async () => {
    create();
    await component.finish();
    expect(profiles.completeWelcome).toHaveBeenCalledWith('u1', []);
    profile$.next({ uid: 'u1', preferredElements: [], onboarding: { welcomeDoneAt: {} } });
    expect(component.visible).toBeFalse();
  });
});
