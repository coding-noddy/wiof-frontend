import { Component, OnInit, Input, OnDestroy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subject } from 'rxjs';
import { Subscriber } from '../../models/Subscriber';
import { SubscriptionService } from '../../services/subscription.service';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { UI_MESSAGES } from 'src/app/app.constants';
import { SubscribePanelService } from 'src/app/services/subscribe-panel.service';
import { BuddyService } from 'src/app/services/buddy.service';
import { filter, take, takeUntil } from 'rxjs/operators';

@Component({
    selector: 'app-subscribe',
    templateUrl: './subscribe.component.html',
    styleUrls: ['./subscribe.component.scss'],
    standalone: false
})
export class SubscribeComponent implements OnInit, OnDestroy {
  @Input() page: string;
  addSubscriberForm: FormGroup;
  subscribeButton: boolean;
  error: string;
  loader;
  destroy$: Subject<boolean> = new Subject();

  constructor(
    private subscribeService: SubscriptionService,
    private uiUtil: UiUtilService,
    private subscribePanel: SubscribePanelService,
    private buddies: BuddyService
  ) {}

  ngOnInit() {
    this.subscribeButton = true;
    this.addSubscriberForm = new FormGroup({
      firstName: new FormControl('', [Validators.required]),
      lastName: new FormControl('', [Validators.required]),
      email: new FormControl('', [
        Validators.required,
        Validators.pattern('^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,4}$')
      ])
    });
    this.openSubscriptionForm();
    this.subscribePanel.open$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.onSubscribeButtonClick());
  }

  getElement(element) {
    if (element === this.page) {
      return true;
    } else {
      return false;
    }
  }

  async onSubmit() {
    if (this.addSubscriberForm.valid) {
      this.loader = await this.uiUtil.showLoader(
        UI_MESSAGES.SAVE_IN_PROGRESS.replace(
          UI_MESSAGES.PLACEHOLDER,
          'subscription'
        )
      );
      const subscriber = Subscriber.createByForm(this.addSubscriberForm);
      this.subscribeService
        .subscribe(subscriber)
        .pipe(takeUntil(this.destroy$))
        .subscribe(
          () => {
            this.subscribeButton = true;
            this.setSubscribedFlag();

            this.loader.dismiss();
            this.addSubscriberForm.reset();
            this.uiUtil.presentToast(UI_MESSAGES.SUCCESS_SUBSCRIPTION, 'success');
          },
          () => {
            this.loader.dismiss();
            this.uiUtil.presentToast(
              UI_MESSAGES.FAILURE_ADD_ITEM_DESC.replace(
                UI_MESSAGES.PLACEHOLDER,
                'subscription'
              ),
              'error'
            );
          }
        );
    }
  }

  setSubscribedFlag() {
    localStorage.setItem('subscribed', 'true');
  }

  setSubscriptionOpenedFlag() {
    sessionStorage.setItem('subscriptionBoxOpened', 'true');
  }

  getSubscriptionOpenedFlag() {
    return Boolean(sessionStorage.getItem('subscriptionBoxOpened'));
  }

  getSubscribedFlag() {
    return Boolean(localStorage.getItem('subscribed'));
  }

  openSubscriptionForm() {
    if (!this.getSubscribedFlag()) {
      setTimeout(() => {
        this.triggerOpen();
      }, 10000);
    }
  }

  triggerOpen() {
    // Never on top of the WIOF Buddy reveal: wait until it closes, then a breath more.
    if (this.buddies.revealOpen$.value) {
      this.buddies.revealOpen$.pipe(filter((open) => !open), take(1), takeUntil(this.destroy$))
        .subscribe(() => setTimeout(() => this.triggerOpen(), 4000));
      return;
    }
    if (!this.getSubscriptionOpenedFlag()) {
      this.subscribeButton = false;
      this.setSubscriptionOpenedFlag();
    }
  }

  onSubscribeButtonClick() {
    this.subscribeButton = false;
  }

  onBack() {
    this.subscribeButton = true;
  }

  ngOnDestroy(): void {
    this.destroy$.next(true);
    this.destroy$.unsubscribe();
  }
}
