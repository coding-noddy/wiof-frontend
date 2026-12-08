//Schema for the News

import { SafeResourceUrl } from '@angular/platform-browser';
import { Observable } from 'rxjs';
import { NewsVideo } from './NewsVideo';

export class News {
  newsId: string;
  headline: string;
  content: string;
  category: string;
  date: number;
  mediaLink: string;
  mediaType: string;
  sanitizedLink: SafeResourceUrl;
  image$: Observable<any>;
  newsSource: string;
  /** For a photo from elsewhere (e.g. Wikimedia Commons): who took it, where it's from, its licence. */
  imageCredit?: { caption?: string; author: string; source: string; license: string; licenseUrl?: string | null };
  /** 9.4.0: a video for a story with a photo: any link (YouTube, Vimeo, a video file, or a page to open). */
  videoLink?: string;
  /** Worked out in the browser, never saved: the story's video and whether it was started from the photo. */
  video?: NewsVideo | null;
  playing?: boolean;
  //tags: string[]
  //subcategory: string[]
  //indicator: string

  constructor(
    newsId,
    headline,
    content,
    category,
    date,
    mediaLink,
    mediaType,
    newsSource
  ) {
    this.newsId = newsId;
    this.headline = headline;
    this.category = category;
    this.content = content;
    this.date = date;
    this.mediaLink = mediaLink;
    this.mediaType = mediaType;
    this.newsSource = newsSource;
  }
}
