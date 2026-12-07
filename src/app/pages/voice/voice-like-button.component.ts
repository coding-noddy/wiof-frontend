import { Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { AnalyticsService } from 'src/app/services/analytics.service';
import { AuthService } from 'src/app/services/auth.service';
import { VoiceService } from 'src/app/services/voice.service';
import { UiUtilService } from 'src/app/util/UiUtilService';

/**
 * "Like" on a Voice post (9.1.0). Signed-in members only; a guest's tap
 * offers sign-in. A thumbs-up, because the heart already means "save" across
 * the site. The count updates on the spot; the server's recount follows.
 */
@Component({
  selector: 'app-voice-like-button',
  templateUrl: './voice-like-button.component.html',
  styleUrls: ['./voice-like-button.component.scss'],
  standalone: false
})
export class VoiceLikeButtonComponent implements OnChanges, OnDestroy {
  @Input() itemId = '';
  @Input() itemTitle = '';

  count = 0;
  liked = false;
  busy = false;
  showSignIn = false;
  private uid: string | null = null;
  private subs: Subscription[] = [];

  constructor(
    private voice: VoiceService,
    private auth: AuthService,
    private analytics: AnalyticsService,
    private uiUtil: UiUtilService
  ) {}

  ngOnChanges(): void {
    this.subs.forEach((s) => s.unsubscribe());
    if (!this.itemId) return;
    this.subs = [
      this.voice.getLikeCount(this.itemId).subscribe((count) => (this.count = count)),
      this.auth.currentUser$.subscribe(async (user) => {
        this.uid = user?.uid || null;
        if (this.uid) this.showSignIn = false;
        this.liked = this.uid ? await this.voice.hasLiked(this.itemId, this.uid) : false;
      })
    ];
  }

  get label(): string {
    const people = this.count === 1 ? '1 person likes this' : `${this.count} people like this`;
    return `${this.liked ? 'Unlike' : 'Like'} "${this.itemTitle}". ${people}.`;
  }

  async toggle(): Promise<void> {
    if (this.busy) return;
    if (!this.uid) {
      this.showSignIn = true;
      return;
    }
    const next = !this.liked;
    this.busy = true;
    this.liked = next;
    this.count = Math.max(0, this.count + (next ? 1 : -1));
    try {
      await this.voice.setLiked(this.itemId, this.uid, next);
      this.analytics.logVoiceLiked(this.itemId, next);
    } catch {
      this.liked = !next;
      this.count = Math.max(0, this.count + (next ? -1 : 1));
      void this.uiUtil.presentToast("Couldn't save your like. Please try again.", 'error');
    } finally {
      this.busy = false;
    }
  }

  async signIn(): Promise<void> {
    try {
      await this.auth.signInWithGoogle();
    } catch {
      // Closing the sign-in window is not an error.
    }
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }
}
