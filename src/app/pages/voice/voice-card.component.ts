import { Component, Input, OnChanges } from '@angular/core';
import { JOURNEY_ELEMENTS } from 'src/app/models/Journey';
import { newsVideoFrom } from 'src/app/models/NewsVideo';
import {
  VOICE_ELEMENT_PATTERNS,
  VOICE_TYPE_LABELS,
  VoiceItem,
  closingDay,
  daysLeft,
  daysLeftLabel,
  isVoiceClosed,
  linkHost,
  voiceMailto,
  voicePublishedDate
} from 'src/app/models/VoiceItem';
import { AnalyticsService } from 'src/app/services/analytics.service';
import { shareLink } from 'src/app/util/share-link';
import { UiUtilService } from 'src/app/util/UiUtilService';

const ELEMENT_NAMES: Record<string, string> = Object.fromEntries(JOURNEY_ELEMENTS.map((e) => [e.slug, e.name]));

/**
 * One Voice item as a card (9.1.0). Without an image, the element's brand
 * pattern is the art. The title is the card's link; save, likes and a
 * petition's own button sit above that link so they work on their own.
 * 9.5.0: every card can be shared straight from the list.
 */
@Component({
  selector: 'app-voice-card',
  templateUrl: './voice-card.component.html',
  styleUrls: ['./voice-card.component.scss'],
  standalone: false
})
export class VoiceCardComponent implements OnChanges {
  @Input({ required: true }) item!: VoiceItem;
  @Input() likes = 0;
  /** 'feature': the big first card of Latest. 'petition': with its sign button. */
  @Input() variant: 'default' | 'feature' | 'petition' = 'default';

  typeLabel = '';
  elementName = '';
  pattern = '';
  /** 9.4.0: the item has a video; a YouTube one lends its thumbnail when there is no image. */
  hasVideo = false;
  videoThumb = '';
  closed = false;
  closesOn: Date | null = null;
  publishedOn: Date | null = null;
  left: number | null = null;
  leftLabel = '';
  actionHost = '';
  mailto = '';

  constructor(
    private analytics: AnalyticsService,
    private uiUtil: UiUtilService
  ) {}

  ngOnChanges(): void {
    const item = this.item;
    this.typeLabel = VOICE_TYPE_LABELS[item.type];
    this.elementName = ELEMENT_NAMES[item.element] || '';
    this.pattern = VOICE_ELEMENT_PATTERNS[item.element] || (item.type === 'petition' ? 'rays' : 'circles');
    const video = newsVideoFrom(item.videoLink);
    this.hasVideo = !!video;
    this.videoThumb = video?.kind === 'youtube' ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : '';
    this.closed = isVoiceClosed(item);
    this.closesOn = closingDay(item);
    this.publishedOn = voicePublishedDate(item);
    this.left = daysLeft(item);
    this.leftLabel = this.left === null ? '' : daysLeftLabel(this.left);
    this.actionHost = item.actionKind === 'link' ? linkHost(item.actionUrl) : '';
    this.mailto = item.actionKind === 'email' ? voiceMailto(item) : '';
  }

  /** A week or less: the days-left tag stands out. */
  get urgent(): boolean {
    return this.left !== null && this.left <= 7;
  }

  onAction(): void {
    this.analytics.logVoiceAction(this.item.id || '', this.item.actionKind === 'email' ? 'email' : 'link');
  }

  /** 9.5.0: share the item's own page (share sheet, or copy the link). */
  async share(): Promise<void> {
    if (!this.item.id) return;
    this.analytics.logVoiceShared(this.item.id);
    const url = `${window.location.origin}/voice/${this.item.id}`;
    await shareLink({ title: this.item.title, text: `${this.item.title} | World is One Family`, url }, this.uiUtil);
  }
}
