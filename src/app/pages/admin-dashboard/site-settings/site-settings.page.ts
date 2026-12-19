import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { SiteSettingsService } from '../../../services/site-settings.service';
import { BuddyService } from 'src/app/services/buddy.service';
import { CEREMONY_ENABLED_KEY, LaunchCeremonyService, LaunchCeremonySetting, RIBBON_CUT_KEY } from '../../../services/launch-ceremony.service';
import { firstValueFrom } from 'rxjs';

const SAVE_ERROR = "Couldn't save. Check you're signed in as an admin and try again.";

/** Admin → Site Settings: every site_settings switch in one place. */

@Component({
    selector: 'app-site-settings',
    templateUrl: './site-settings.page.html',
    styleUrls: ['./site-settings.page.scss'],
    standalone: false
})
export class SiteSettingsPage implements OnInit {
  setting: LaunchCeremonySetting | null = null;
  isLoading = true;
  loadError = false;
  saving = false;
  saveError = '';
  previewReady = false;

  awardsEnabled = false;
  savingAwards = false;
  awardsError = '';

  voiceMenu = false;
  savingVoice = false;
  voiceError = '';

  buddyOpen = false;
  savingBuddy = false;
  buddyError = '';
  buddyPool: { total: number; claimed: number; inactive: number; kept: number } | null = null;

  minMembers: number | null = null;
  savingMembers = false;
  membersMessage = '';

  constructor(
    private launchCeremony: LaunchCeremonyService,
    private settings: SiteSettingsService,
    private alerts: AlertController,
    private buddies: BuddyService
  ) {}

  ngOnInit(): void {
    void this.loadData();
  }

  async loadData(): Promise<void> {
    this.isLoading = true;
    this.loadError = false;
    this.awardsError = this.membersMessage = this.saveError = this.voiceError = '';
    try {
      [this.setting, this.awardsEnabled, this.minMembers, this.voiceMenu] = await Promise.all([
        firstValueFrom(this.launchCeremony.getSetting()),
        this.settings.passportAwardsEnabled(),
        this.settings.communityMinMembers(),
        this.settings.voiceMenuEnabled()
      ]);
      this.buddyOpen = await this.buddies.isOpenNow();
      this.buddyPool = await this.buddies.poolCounts().catch(() => null);
    } catch {
      this.loadError = true;
    } finally {
      this.isLoading = false;
    }
  }

  /** Confirmed first: it changes what every member earns. */
  async toggleAwards(): Promise<void> {
    if (this.savingAwards) {
      return;
    }
    const next = !this.awardsEnabled;
    const alert = await this.alerts.create({
      header: next ? 'Turn Passport awards on?' : 'Turn Passport awards off?',
      message: next
        ? 'Members start earning stamps within a minute.'
        : 'Members keep their stamps but earn no new ones until you turn this on again.',
      buttons: [{ text: 'Cancel', role: 'cancel' }, { text: next ? 'Turn on' : 'Turn off', role: 'confirm' }]
    });
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'confirm') {
      return;
    }
    this.savingAwards = true;
    this.awardsError = '';
    try {
      await this.settings.setPassportAwardsEnabled(next);
      this.awardsEnabled = next;
    } catch {
      this.awardsError = SAVE_ERROR;
    } finally {
      this.savingAwards = false;
    }
  }

  /** The Voice link in the header and mobile menu. No confirmation: it only shows or hides a link. */
  async toggleVoiceMenu(): Promise<void> {
    if (this.savingVoice) {
      return;
    }
    const next = !this.voiceMenu;
    this.savingVoice = true;
    this.voiceError = '';
    try {
      await this.settings.setVoiceMenuEnabled(next);
      this.voiceMenu = next;
    } catch {
      this.voiceError = SAVE_ERROR;
    } finally {
      this.savingVoice = false;
    }
  }

  /** Buddies left for new members: active and not yet taken. */
  get buddiesLeft(): number {
    const p = this.buddyPool;
    return p ? Math.max(0, p.total - p.inactive - p.claimed) : 0;
  }

  async toggleBuddy(): Promise<void> {
    if (this.savingBuddy) return;
    const next = !this.buddyOpen;
    if (next) {
      const alert = await this.alerts.create({
        header: 'Open WIOF Buddy to every member?',
        message: 'Every signed-in member will see the reveal pop-up on the home page and can get a buddy. Buddies already given stay with their members if you close it again.',
        buttons: [{ text: 'Cancel', role: 'cancel' }, { text: 'Open it', role: 'confirm' }]
      });
      await alert.present();
      if ((await alert.onDidDismiss()).role !== 'confirm') return;
    }
    this.savingBuddy = true;
    this.buddyError = '';
    try {
      await this.buddies.setOpen(next);
      this.buddyOpen = next;
    } catch {
      this.buddyError = SAVE_ERROR;
    } finally {
      this.savingBuddy = false;
    }
  }

  async saveMinMembers(): Promise<void> {
    const n = Number(this.minMembers);
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      this.membersMessage = 'Enter a whole number from 1 to 1000.';
      return;
    }
    this.savingMembers = true;
    this.membersMessage = '';
    try {
      await this.settings.setCommunityMinMembers(n);
      const saved = `Saved: Take Action shows it from ${n} member${n === 1 ? '' : 's'}.`;
      // The number is saved either way; without the refresh, the site picks it up on the next 3-hourly run.
      this.membersMessage = await this.settings.refreshCommunity().then(() => saved, () => `${saved} The site updates within 3 hours.`);
    } catch {
      this.membersMessage = SAVE_ERROR;
    } finally {
      this.savingMembers = false;
    }
  }

  toggle(): void {
    if (!this.setting || this.saving) {
      return;
    }
    const next = !this.setting.enabled;
    this.saving = true;
    this.saveError = '';
    this.launchCeremony.setEnabled(next).subscribe({
      next: () => {
        this.setting = { ...this.setting!, enabled: next, updatedAt: new Date(), updatedBy: 'you' };
        this.saving = false;
      },
      error: () => {
        this.saveError = SAVE_ERROR;
        this.saving = false;
      }
    });
  }

  /** Locked: visitors see the curtain but can't cut the ribbon yet.
   *  Unlocking reaches every open page live. */
  toggleLock(): void {
    if (!this.setting || this.saving) {
      return;
    }
    const next = !this.setting.ribbonLocked;
    this.saving = true;
    this.saveError = '';
    this.launchCeremony.setRibbonLocked(next).subscribe({
      next: () => {
        this.setting = { ...this.setting!, ribbonLocked: next, updatedAt: new Date(), updatedBy: 'you' };
        this.saving = false;
      },
      error: () => {
        this.saveError = SAVE_ERROR;
        this.saving = false;
      }
    });
  }

  /** Lets an admin see the ceremony again in this browser (it normally shows
   *  once per visitor). Opens the home page in a new tab. */
  previewOnThisBrowser(): void {
    try {
      localStorage.removeItem(RIBBON_CUT_KEY);
      localStorage.setItem(CEREMONY_ENABLED_KEY, 'true');
    } catch {
      // ignore — preview just won't show if storage is blocked
    }
    this.previewReady = true;
    window.open('/home', '_blank', 'noopener');
  }

  updatedAtDate(): Date | null {
    const value = this.setting?.updatedAt;
    if (!value) {
      return null;
    }
    if (value instanceof Date) {
      return value;
    }
    return typeof value.toDate === 'function' ? value.toDate() : null;
  }
}
