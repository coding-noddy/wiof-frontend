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

const ELEMENT_NAMES: Record<string, string> = Object.fromEntries(JOURNEY_ELEMENTS.map((e) => [e.slug, e.name]));

/**
 * One Voice item as a card (9.1.0). Without an image, the element's brand
 * pattern is the art. The title is the card's link; save, likes and a
 * petition's own button sit above that link so they work on their own.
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

  constructor(private analytics: AnalyticsService) {}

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
}
