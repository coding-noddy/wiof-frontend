import { of } from 'rxjs';
import { SiteSettingsPage } from './site-settings.page';

describe('Admin → Site Settings', () => {
  let settings: any;
  let role: string;
  let page: SiteSettingsPage;

  beforeEach(async () => {
    role = 'confirm';
    settings = jasmine.createSpyObj('SiteSettingsService', {
      passportAwardsEnabled: Promise.resolve(true), setPassportAwardsEnabled: Promise.resolve(),
      communityMinMembers: Promise.resolve(20), setCommunityMinMembers: Promise.resolve(), refreshCommunity: Promise.resolve(),
      voiceMenuEnabled: Promise.resolve(false), setVoiceMenuEnabled: Promise.resolve()
    });
    const alerts: any = { create: async () => ({ present: async () => undefined, onDidDismiss: async () => ({ role }) }) };
    page = new SiteSettingsPage({ getSetting: () => of({ enabled: false, ribbonLocked: false }) } as any, settings, alerts);
    await page.loadData();
  });

  it('loads every setting', () => {
    expect([page.setting?.enabled, page.awardsEnabled, page.minMembers, page.voiceMenu, page.isLoading]).toEqual([false, true, 20, false, false]);
  });

  it('switches the Voice menu link, and keeps the real state when saving fails', async () => {
    await page.toggleVoiceMenu();
    expect(settings.setVoiceMenuEnabled).toHaveBeenCalledOnceWith(true);
    expect(page.voiceMenu).toBeTrue();
    settings.setVoiceMenuEnabled.and.rejectWith(new Error('denied'));
    await page.toggleVoiceMenu();
    expect(page.voiceMenu).toBeTrue();
    expect(page.voiceError).toContain("Couldn't save");
  });

  it('changes the awards only after a yes', async () => {
    role = 'cancel';
    await page.toggleAwards();
    expect(settings.setPassportAwardsEnabled).not.toHaveBeenCalled();
    role = 'confirm';
    await page.toggleAwards();
    expect(settings.setPassportAwardsEnabled).toHaveBeenCalledOnceWith(false);
    expect(page.awardsEnabled).toBeFalse();
  });

  it('keeps showing the real state when saving fails', async () => {
    settings.setPassportAwardsEnabled.and.rejectWith(new Error('denied'));
    await page.toggleAwards();
    expect(page.awardsEnabled).toBeTrue();
    expect(page.awardsError).toContain("Couldn't save");
  });

  it('saves only a whole number of members from 1 to 1000', async () => {
    for (const bad of [0, 1001, 2.5, null]) {
      page.minMembers = bad;
      await page.saveMinMembers();
    }
    expect(settings.setCommunityMinMembers).not.toHaveBeenCalled();
    page.minMembers = 30;
    settings.refreshCommunity.and.rejectWith(new Error('slow'));
    await page.saveMinMembers();
    expect(settings.setCommunityMinMembers).toHaveBeenCalledOnceWith(30);
    expect(page.membersMessage).toContain('Saved');
  });
});
