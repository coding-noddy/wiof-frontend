import { Component, OnInit } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { JOURNEY_ELEMENTS } from 'src/app/models/Journey';
import { VOICE_TYPE_LABELS, VoiceItem, daysLeft, daysLeftLabel, isVoiceClosed } from 'src/app/models/VoiceItem';
import { SiteSettingsService } from 'src/app/services/site-settings.service';
import { VoiceService } from 'src/app/services/voice.service';

const ELEMENT_NAMES: Record<string, string> = Object.fromEntries(JOURNEY_ELEMENTS.map((e) => [e.slug, e.name]));

/** How many items the home page shows. */
export const VOICE_HIGHLIGHTS = 3;

/** The newest open items: closed petitions are left out. */
export function voiceHighlights(items: VoiceItem[], now: Date = new Date(), limit = VOICE_HIGHLIGHTS): VoiceItem[] {
  return items.filter((i) => !isVoiceClosed(i, now)).slice(0, limit);
}

/**
 * "From Voice" on the home page (9.1.0; a card beside the poll under "Have
 * your say" since 9.2.0): the newest few Voice items, so members see them
 * without visiting /voice. Shown only
 * while Voice is switched on in Admin → Site Settings, and only when there
 * is something to show; Voice is read only then.
 */
@Component({
  selector: 'app-voice-highlights',
  templateUrl: './voice-highlights.component.html',
  styleUrls: ['./voice-highlights.component.scss'],
  standalone: false
})
export class VoiceHighlightsComponent implements OnInit {
  items$: Observable<VoiceItem[]> = of([]);

  constructor(private siteSettings: SiteSettingsService, private voice: VoiceService) {}

  ngOnInit(): void {
    this.items$ = this.siteSettings.voiceMenuEnabled$.pipe(
      switchMap((on) => (on ? this.voice.getPublishedItems() : of([]))),
      map((items) => voiceHighlights(items)),
      catchError(() => of([]))
    );
  }

  typeLabel(item: VoiceItem): string {
    return VOICE_TYPE_LABELS[item.type];
  }

  elementName(item: VoiceItem): string {
    return ELEMENT_NAMES[item.element] || '';
  }

  /** "12 days left" on an open petition with a closing date, else ''. */
  left(item: VoiceItem): string {
    const days = item.type === 'petition' ? daysLeft(item) : null;
    return days === null ? '' : daysLeftLabel(days);
  }

  /** The last week of a petition. */
  urgent(item: VoiceItem): boolean {
    const days = daysLeft(item);
    return days !== null && days <= 7;
  }
}
