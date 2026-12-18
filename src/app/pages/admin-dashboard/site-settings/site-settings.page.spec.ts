import { withEmailDefaults } from 'src/app/models/EmailSettings';
import { of } from 'rxjs';
import { SiteSettingsPage } from './site-settings.page';

describe('Admin → Site Settings', () => {
  let settings: any;
  let role: string;
  let page: SiteSettingsPage;
  let buddies: any;

  beforeEach(async () => {
    role = 'confirm';
    settings = jasmine.createSpyObj('SiteSettingsService', {
      passportAwardsEnabled: Promise.resolve(true), setPassportAwardsEnabled: Promise.resolve(),
      communityMinMembers: Promise.resolve(20), setCommunityMinMembers: Promise.resolve(), refreshCommunity: Promise.resolve(),
      voiceMenuEnabled: Promise.resolve(false), setVoiceMenuEnabled: Promise.resolve(),
      emailSettings: Promise.resolve(withEmailDefaults(null)), setEmailSettings: Promise.resolve(),
      sendTestEmail: Promise.resolve('admin@example.com')
    });
    const alerts: any = { create: async () => ({ present: async () => undefined, onDidDismiss: async () => ({ role }) }) };
    buddies = jasmine.createSpyObj('BuddyService', {
      isOpenNow: Promise.resolve(false), setOpen: Promise.resolve(),
      poolCounts: Promise.resolve({ total: 498, claimed: 5, inactive: 2 })
    });
    page = new SiteSettingsPage({ getSetting: () => of({ enabled: false, ribbonLocked: false }) } as any, settings, alerts, buddies);
    await page.loadData();
  });

  it('loads every setting', () => {
    expect([page.setting?.enabled, page.awardsEnabled, page.minMembers, page.voiceMenu, page.isLoading]).toEqual([false, true, 20, false, false]);
  });

  it('switches one kind of email at a time, keeping the rest', async () => {
    expect(page.email?.types).toEqual({ signup: false, newsletter: true, certificate: true });
    await page.toggleEmailType('signup');
    expect(settings.setEmailSettings).toHaveBeenCalledOnceWith(jasmine.objectContaining({ types: { signup: true, newsletter: true, certificate: true } }));
    expect(page.email?.types.signup).toBeTrue();
  });

  it('saves the sending service after checking it, never with a password', async () => {
    page.usePreset('Brevo');
    expect(page.service).toEqual(jasmine.objectContaining({ host: 'smtp-relay.brevo.com', port: 587, secure: false }));
    page.service!.fromAddress = 'not an email';
    await page.saveService();
    expect(settings.setEmailSettings).not.toHaveBeenCalled();
    expect(page.emailError).toContain('valid email');
    page.service!.fromAddress = 'hello@example.org';
    page.service!.user = 'login@example.org';
    await page.saveService();
    const saved = settings.setEmailSettings.calls.mostRecent().args[0];
    expect(saved.smtp).toEqual({ host: 'smtp-relay.brevo.com', port: 587, secure: false, user: 'login@example.org' });
    expect(saved.fromAddress).toBe('hello@example.org');
    expect(JSON.stringify(saved)).not.toContain('password');
  });

  it('sends a test email and says where it went', async () => {
    page.testType = 'signup';
    await page.sendTest();
    expect(settings.sendTestEmail).toHaveBeenCalledOnceWith('signup');
    expect(page.emailMessage).toContain('admin@example.com');
  });

  it('shows how many buddies are left, and opens WIOF Buddy only after confirming', async () => {
    expect(page.buddiesLeft).toBe(491);
    role = 'cancel';
    await page.toggleBuddy();
    expect(buddies.setOpen).not.toHaveBeenCalled();
    role = 'confirm';
    await page.toggleBuddy();
    expect(buddies.setOpen).toHaveBeenCalledOnceWith(true);
    expect(page.buddyOpen).toBeTrue();
    await page.toggleBuddy();
    expect(buddies.setOpen).toHaveBeenCalledWith(false);
    expect(page.buddyOpen).toBeFalse();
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
