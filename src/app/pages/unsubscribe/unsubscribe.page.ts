import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SubscriptionService } from 'src/app/services/subscription.service';

/**
 * /unsubscribe?s=…&t=…: the link in newsletter emails (docs/EMAIL.md). It
 * asks for one click rather than unsubscribing on opening, because some
 * email programs open links by themselves to scan them.
 */
@Component({
  selector: 'app-unsubscribe',
  templateUrl: './unsubscribe.page.html',
  styleUrls: ['../privacy-policy/privacy-policy.page.scss', '../delete-account/delete-account.page.scss'],
  standalone: false
})
export class UnsubscribePage {
  state: 'ask' | 'working' | 'done' | 'invalid' | 'error' = 'ask';
  private readonly s: string;
  private readonly t: string;

  constructor(route: ActivatedRoute, private subscriptions: SubscriptionService) {
    const q = route.snapshot.queryParamMap;
    this.s = q.get('s') || '';
    this.t = q.get('t') || '';
    if (!this.s || !this.t) this.state = 'invalid';
  }

  confirm(): void {
    if (this.state !== 'ask' && this.state !== 'error') return;
    this.state = 'working';
    this.subscriptions.unsubscribe(this.s, this.t).subscribe({
      next: () => (this.state = 'done'),
      error: (e) => (this.state = e?.code === 'functions/not-found' ? 'invalid' : 'error')
    });
  }
}
