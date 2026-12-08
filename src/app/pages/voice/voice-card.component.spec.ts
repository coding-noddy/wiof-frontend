import { VoiceCardComponent } from './voice-card.component';

describe('Voice card share (9.5.0)', () => {
  let analytics: any;
  let uiUtil: any;
  let card: VoiceCardComponent;

  beforeEach(() => {
    analytics = jasmine.createSpyObj('AnalyticsService', ['logVoiceShared', 'logVoiceAction']);
    uiUtil = jasmine.createSpyObj('UiUtilService', { presentToast: Promise.resolve() });
    card = new VoiceCardComponent(analytics, uiUtil);
    card.item = { id: 'petition-1', type: 'petition', title: 'Save the forest' } as any;
  });

  afterEach(() => delete (navigator as any).share);

  it("shares the item's own page, not the list it is on", async () => {
    const share = jasmine.createSpy('share').and.resolveTo();
    Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true });
    await card.share();
    expect(share).toHaveBeenCalledWith({
      title: 'Save the forest',
      text: 'Save the forest | World is One Family',
      url: `${window.location.origin}/voice/petition-1`
    });
    expect(analytics.logVoiceShared).toHaveBeenCalledWith('petition-1');
  });

  it('does nothing for an item without an id', async () => {
    card.item = { type: 'post', title: 'Draft' } as any;
    await card.share();
    expect(analytics.logVoiceShared).not.toHaveBeenCalled();
  });
});
