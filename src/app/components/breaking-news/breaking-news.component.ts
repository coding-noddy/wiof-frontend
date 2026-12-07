import { Component, Input, OnChanges } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { YOUTUBE_EMBED_VIDEO_LINK } from 'src/app/app.constants';
import { News } from 'src/app/models/News';

/** How many headlines "More this week" lists before "More stories". */
export const NEWS_LIST_STEP = 4;

/**
 * Breaking News (9.2.0): a lead story and a "More this week" headline list,
 * the way news sites lay out a front page, instead of a carousel whose later
 * slides few people ever reached. Picking a headline makes it the lead; only
 * the lead's image or video loads.
 */
@Component({
  selector: 'app-breaking-news',
  templateUrl: './breaking-news.component.html',
  styleUrls: ['./breaking-news.component.scss'],
  standalone: false
})
export class BreakingNewsComponent implements OnChanges {
  @Input() newsList: Array<News>;

  /** Index of the lead story in newsList (newest first). */
  lead = 0;
  /** How many of the other headlines are listed. */
  shown = NEWS_LIST_STEP;

  constructor(private sanitizer: DomSanitizer) {}

  ngOnChanges(): void {
    this.lead = 0;
    this.shown = NEWS_LIST_STEP;
    if (!this.newsList) return;
    this.newsList.sort((a, b) => (a.date > b.date ? -1 : 1));
    this.newsList.forEach((news) => {
      if (news.mediaType === 'video') {
        news.sanitizedLink = this.sanitizer.bypassSecurityTrustResourceUrl(YOUTUBE_EMBED_VIDEO_LINK.replace('VIDEO_ID', news.mediaLink));
      }
    });
  }

  get leadStory(): News | null {
    return this.newsList?.[this.lead] || null;
  }

  /** The other stories, newest first, as many as are shown. */
  get others(): { news: News; index: number }[] {
    return (this.newsList || [])
      .map((news, index) => ({ news, index }))
      .filter((n) => n.index !== this.lead)
      .slice(0, this.shown);
  }

  get moreLeft(): number {
    return Math.max(0, (this.newsList?.length || 0) - 1 - this.shown);
  }

  pick(index: number): void {
    this.lead = index;
  }

  showMore(): void {
    this.shown += NEWS_LIST_STEP;
  }
}
