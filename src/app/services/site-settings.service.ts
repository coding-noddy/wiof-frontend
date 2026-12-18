import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { httpsCallable } from 'firebase/functions';
import { Observable, firstValueFrom, from, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { FIREBASE_COLLECTION } from '../app.constants';
import { getWiofFunctions } from '../util/cloud-functions.util';
import { AdminWriteGuardService } from './admin-write-guard.service';
import { EmailSettings, EmailType, withEmailDefaults } from '../models/EmailSettings';

/** functions/community-impact.js MIN_MEMBERS: used until an admin sets another number. */
export const DEFAULT_MIN_MEMBERS = 20;

/**
 * The site_settings switches behind Admin → Site Settings, except the launch
 * ceremony, which has its own service (visitors' pages watch it live).
 * Admins only: checked here, and enforced by firestore.rules.
 */
@Injectable({
  providedIn: 'root'
})
export class SiteSettingsService {
  private voiceMenu$?: Observable<boolean>;

  constructor(private firestore: AngularFirestore, private adminWriteGuard: AdminWriteGuardService) {}

  /** Whether the server awards Passport stamps. No document means off (functions/index.js). */
  async passportAwardsEnabled(): Promise<boolean> {
    return (await this.read('passport'))?.awardsEnabled === true;
  }

  async setPassportAwardsEnabled(awardsEnabled: boolean): Promise<void> {
    await this.write('passport', { awardsEnabled });
  }

  /**
   * Whether the header and mobile menu link to /voice (WIOF Voice, 9.1.0).
   * Read once per visit; no document means off. The page itself is
   * reachable either way, so admins can check it before switching the link on.
   */
  get voiceMenuEnabled$(): Observable<boolean> {
    return (this.voiceMenu$ ??= from(this.read('voice')).pipe(
      map((data) => data?.menuEnabled === true),
      catchError(() => of(false)),
      shareReplay(1)
    ));
  }

  /** The saved value, read fresh (Admin → Site Settings). */
  async voiceMenuEnabled(): Promise<boolean> {
    return (await this.read('voice'))?.menuEnabled === true;
  }

  async setVoiceMenuEnabled(menuEnabled: boolean): Promise<void> {
    await this.write('voice', { menuEnabled });
    this.voiceMenu$ = of(menuEnabled);
  }

  /** From how many members "Together this month" shows on Take Action. */
  async communityMinMembers(): Promise<number> {
    const n = (await this.read('community_impact'))?.minMembers;
    return Number.isInteger(n) ? n : DEFAULT_MIN_MEMBERS;
  }

  async setCommunityMinMembers(minMembers: number): Promise<void> {
    await this.write('community_impact', { minMembers });
  }

  /** Rebuilds today's summary, and with it this month's community numbers (otherwise every 3 hours). */
  async refreshCommunity(): Promise<void> {
    await httpsCallable(getWiofFunctions(), 'refreshDailyStats')({ days: 1 });
  }

  /** Which emails go, and through which service (admins only can read it). */
  async emailSettings(): Promise<EmailSettings> {
    return withEmailDefaults(await this.read('email'));
  }

  async setEmailSettings(settings: EmailSettings): Promise<void> {
    await this.write('email', settings);
  }

  /** Sends one email of this type to the signed-in admin, through the saved service. */
  async sendTestEmail(type: EmailType): Promise<string> {
    const res = await httpsCallable<{ type: EmailType }, { ok: boolean; to: string }>(getWiofFunctions(), 'sendTestEmail')({ type });
    return res.data.to;
  }

  private async read(id: string): Promise<any> {
    return (await firstValueFrom(this.firestore.collection(FIREBASE_COLLECTION.SITE_SETTINGS).doc(id).get())).data();
  }

  private async write(id: string, data: object): Promise<void> {
    await this.adminWriteGuard.assertAdmin();
    await this.firestore.collection(FIREBASE_COLLECTION.SITE_SETTINGS).doc(id).set(data);
  }
}
