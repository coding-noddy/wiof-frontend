import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { Subject, Subscription, fromEvent, merge } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { SingleVideoPlaybackService } from './single-video-playback.service';
import { UserProfileService } from './user-profile.service';
import { UiUtilService } from '../util/UiUtilService';

/**
 * Signs out anyone who has been inactive for a while, warning them a minute
 * before: admins after 10 minutes, members after 1 hour.
 */
@Injectable({
  providedIn: 'root'
})
export class IdleTimeoutService implements OnDestroy {
  private readonly ADMIN_IDLE_MS = 10 * 60 * 1000;
  private readonly MEMBER_IDLE_MS = 60 * 60 * 1000;
  private readonly WARNING_BEFORE_MS = 60 * 1000; // warn 1 min before logout
  private readonly ACTIVITY_EVENTS = ['mousemove', 'keydown', 'mousedown', 'scroll', 'wheel', 'touchstart'];

  private destroy$ = new Subject<void>();
  private activitySub?: Subscription;
  private warningTimeoutId?: ReturnType<typeof setTimeout>;
  private logoutTimeoutId?: ReturnType<typeof setTimeout>;
  private warningShown = false;
  private started = false;
  private idleLimitMs = this.ADMIN_IDLE_MS;
  private uid: string | null = null;

  constructor(
    private authService: AuthService,
    private uiUtil: UiUtilService,
    private zone: NgZone,
    private playback: SingleVideoPlaybackService,
    private profiles: UserProfileService
  ) {}

  /**
   * Starts watching auth state so idle monitoring only runs while someone is logged in.
   * Safe to call multiple times — only wires up the subscription once.
   */
  init(): void {
    if (this.started) return;
    this.started = true;

    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe(user => {
        if (user) {
          // The same person again (a new avatar, say) keeps their limit.
          if (user.uid !== this.uid) {
            this.uid = user.uid;
            void this.applyLimitFor(user.uid);
          }
          this.startMonitoring();
        } else {
          this.uid = null;
          this.stopMonitoring();
        }
      });
  }

  /** The short admin limit applies until we know this is an ordinary member. */
  private async applyLimitFor(uid: string): Promise<void> {
    this.idleLimitMs = this.ADMIN_IDLE_MS;
    const role = await this.profiles.getRole(uid);
    if (role === 'admin' || this.uid !== uid) return;
    this.idleLimitMs = this.MEMBER_IDLE_MS;
    this.zone.runOutsideAngular(() => this.resetTimers());
  }

  private startMonitoring(): void {
    this.stopActivityListeners();
    this.resetTimers();

    // Activity listeners are high-frequency (mousemove/scroll) — keep them outside
    // Angular's change detection zone so they don't trigger needless digest cycles.
    this.zone.runOutsideAngular(() => {
      this.activitySub = merge(
        ...this.ACTIVITY_EVENTS.map(evt => fromEvent(document, evt))
      ).subscribe(() => this.resetTimers());
    });
  }

  private resetTimers(): void {
    clearTimeout(this.warningTimeoutId);
    clearTimeout(this.logoutTimeoutId);
    this.warningShown = false;

    this.warningTimeoutId = setTimeout(() => {
      this.zone.run(() => this.showWarning());
    }, this.idleLimitMs - this.WARNING_BEFORE_MS);

    this.logoutTimeoutId = setTimeout(() => {
      this.zone.run(() => this.handleIdleLogout());
    }, this.idleLimitMs);
  }

  /**
   * Watching a video is not being idle: the player is a YouTube frame, so
   * none of its mouse, touch or key events reach this page. While one
   * plays, the clock starts again.
   */
  private keepAliveWhileWatching(): boolean {
    if (!this.playback.videoPlaying) return false;
    this.zone.runOutsideAngular(() => this.resetTimers());
    return true;
  }

  private showWarning(): void {
    if (this.keepAliveWhileWatching() || this.warningShown) return;
    this.warningShown = true;
    this.uiUtil.presentToast(
      'You will be logged out in 1 minute due to inactivity.',
      'warning',
      8000
    );
  }

  private async handleIdleLogout(): Promise<void> {
    if (this.keepAliveWhileWatching()) return;
    this.stopMonitoring();
    await this.authService.logout();
    await this.uiUtil.presentToast('You were logged out due to inactivity.', 'warning', 4000);
  }

  private stopActivityListeners(): void {
    this.activitySub?.unsubscribe();
    this.activitySub = undefined;
  }

  private stopMonitoring(): void {
    this.stopActivityListeners();
    clearTimeout(this.warningTimeoutId);
    clearTimeout(this.logoutTimeoutId);
  }

  ngOnDestroy(): void {
    this.uid = null;
    this.destroy$.next();
    this.destroy$.complete();
    this.stopMonitoring();
  }
}
