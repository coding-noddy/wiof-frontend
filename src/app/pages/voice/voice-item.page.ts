import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { FeedbackDialogComponent } from 'src/app/components/feedback-dialog/feedback-dialog.component';
import { JOURNEY_ELEMENTS } from 'src/app/models/Journey';
import { newsVideoFrom } from 'src/app/models/NewsVideo';
import {
  VOICE_ELEMENT_PATTERNS,
  VOICE_TYPE_LABELS,
  VoiceItem,
  closingDay,
  isVoiceClosed,
  linkHost,
  voiceEmailText,
  voiceMailto,
  voicePublishedDate
} from 'src/app/models/VoiceItem';
import { AnalyticsService } from 'src/app/services/analytics.service';
import { PageTrackingService } from 'src/app/services/page-tracking.service';
import { VoiceService } from 'src/app/services/voice.service';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { shareLink } from 'src/app/util/share-link';

const ELEMENT_NAMES: Record<string, string> = Object.fromEntries(JOURNEY_ELEMENTS.map((e) => [e.slug, e.name]));

interface VoiceView {
  item: VoiceItem;
  typeLabel: string;
  elementName: string;
  publishedOn: Date | null;
  closesOn: Date | null;
  closed: boolean;
  /** Where the petition link and the source link go, named before the tap. */
  actionHost: string;
  sourceHost: string;
  mailto: string;
  /** The element's brand pattern, the art when there is no image. */
  pattern: string;
  /** 9.4.0: the item has a video link the page can show (it takes the image's place). */
  hasVideo: boolean;
}

/** "More from Voice": other open items, the same element first, at most three. */
export function moreFromVoice(current: VoiceItem, items: VoiceItem[], now: Date = new Date()): VoiceItem[] {
  const others = items.filter((i) => i.id !== current.id && !isVoiceClosed(i, now));
  const same = others.filter((i) => current.element && i.element === current.element);
  const rest = others.filter((i) => !same.includes(i));
  return [...same, ...rest].slice(0, 3);
}

/**
 * One WIOF Voice item (9.1.0): what is happening, and what you can do about
 * it. A petition's button names the site it opens, or opens the visitor's
 * own email app with the text filled in ("Copy the text" for people without
 * one). Shared links get a proper preview: socialMetaTags serves /voice/* to
 * crawlers. Admins can open a draft here to check it before publishing.
 */
@Component({
  selector: 'app-voice-item',
  templateUrl: './voice-item.page.html',
  styleUrls: ['./voice-item.page.scss'],
  standalone: false
})
export class VoiceItemPage implements OnInit {
  view$: Observable<VoiceView | 'missing' | null> = of(null);
  more$: Observable<VoiceItem[]> = of([]);
  likes: Record<string, number> = {};

  constructor(
    private route: ActivatedRoute,
    private voice: VoiceService,
    private analytics: AnalyticsService,
    private pageTracking: PageTrackingService,
    private uiUtil: UiUtilService,
    private modalCtrl: ModalController
  ) {}

  ngOnInit(): void {
    this.view$ = this.route.paramMap.pipe(
      map((params) => params.get('id') || ''),
      switchMap((id) => (id ? this.voice.getItem(id) : of(null))),
      map((item): VoiceView | 'missing' => (item ? this.toView(item) : 'missing')),
      tap((view) => this.pageTracking.setContentTitle(view !== 'missing' ? view.item.title : null)),
      catchError(() => of('missing' as const)),
      shareReplay(1)
    );
    this.more$ = this.view$.pipe(
      switchMap((view) =>
        view && view !== 'missing' && view.item.published
          ? this.voice.getPublishedItems().pipe(map((items) => moreFromVoice(view.item, items)), catchError(() => of([])))
          : of([])
      )
    );
    this.voice.getLikeCounts().subscribe((likes) => (this.likes = likes));
  }

  private toView(item: VoiceItem): VoiceView {
    return {
      item,
      typeLabel: VOICE_TYPE_LABELS[item.type],
      elementName: ELEMENT_NAMES[item.element] || '',
      publishedOn: voicePublishedDate(item),
      closesOn: closingDay(item),
      closed: isVoiceClosed(item),
      actionHost: item.actionKind === 'link' ? linkHost(item.actionUrl) : '',
      sourceHost: linkHost(item.sourceUrl),
      mailto: item.actionKind === 'email' ? voiceMailto(item) : '',
      pattern: VOICE_ELEMENT_PATTERNS[item.element] || (item.type === 'petition' ? 'rays' : 'circles'),
      hasVideo: !!newsVideoFrom(item.videoLink)
    };
  }

  async share(view: VoiceView): Promise<void> {
    this.analytics.logVoiceShared(view.item.id || '');
    await shareLink({ title: view.item.title, text: `${view.item.title} | World is One Family`, url: window.location.href }, this.uiUtil);
  }

  onAction(view: VoiceView): void {
    this.analytics.logVoiceAction(view.item.id || '', view.item.actionKind === 'email' ? 'email' : 'link');
  }

  onSource(view: VoiceView): void {
    this.analytics.logVoiceSourceOpened(view.item.id || '');
  }

  async copyEmail(view: VoiceView): Promise<void> {
    this.analytics.logVoiceAction(view.item.id || '', 'copy');
    try {
      await navigator.clipboard.writeText(voiceEmailText(view.item));
      void this.uiUtil.presentToast('Email copied. Paste it into your email and send it.', 'success', 3000);
    } catch {
      void this.uiUtil.presentToast('Could not copy. Please select the text and copy it.', 'error');
    }
  }

  suggest(event: MouseEvent): void {
    void FeedbackDialogComponent.present(this.modalCtrl, event);
  }
}
