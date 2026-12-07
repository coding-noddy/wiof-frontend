import { BehaviorSubject, of } from 'rxjs';
import { VoiceLikeButtonComponent } from './voice-like-button.component';

describe('Voice like button', () => {
  let voice: any;
  let user$: BehaviorSubject<any>;
  let analytics: any;
  let uiUtil: any;
  let button: VoiceLikeButtonComponent;

  const settle = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    voice = jasmine.createSpyObj('VoiceService', {
      getLikeCount: of(2),
      hasLiked: Promise.resolve(false),
      setLiked: Promise.resolve()
    });
    user$ = new BehaviorSubject<any>({ uid: 'alice' });
    analytics = jasmine.createSpyObj('AnalyticsService', ['logVoiceLiked']);
    uiUtil = jasmine.createSpyObj('UiUtilService', { presentToast: Promise.resolve() });
    button = new VoiceLikeButtonComponent(voice, { currentUser$: user$, signInWithGoogle: async () => undefined } as any, analytics, uiUtil);
    button.itemId = 'p1';
    button.ngOnChanges();
    await settle();
  });

  afterEach(() => button.ngOnDestroy());

  it('shows the count and whether the member has liked it', () => {
    expect([button.count, button.liked]).toEqual([2, false]);
    expect(voice.hasLiked).toHaveBeenCalledWith('p1', 'alice');
  });

  it('likes and unlikes at once, saving each change', async () => {
    await button.toggle();
    expect([button.count, button.liked]).toEqual([3, true]);
    expect(voice.setLiked).toHaveBeenCalledWith('p1', 'alice', true);
    expect(analytics.logVoiceLiked).toHaveBeenCalledWith('p1', true);
    await button.toggle();
    expect([button.count, button.liked]).toEqual([2, false]);
    expect(voice.setLiked).toHaveBeenCalledWith('p1', 'alice', false);
  });

  it('puts the count back when saving fails', async () => {
    voice.setLiked.and.rejectWith(new Error('denied'));
    await button.toggle();
    expect([button.count, button.liked]).toEqual([2, false]);
    expect(uiUtil.presentToast).toHaveBeenCalled();
    expect(analytics.logVoiceLiked).not.toHaveBeenCalled();
  });

  it('offers sign-in to a guest instead of liking', async () => {
    user$.next(null);
    await settle();
    await button.toggle();
    expect(button.showSignIn).toBeTrue();
    expect(voice.setLiked).not.toHaveBeenCalled();
  });
});
