import { Component, Input, OnChanges } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { YOUTUBE_EMBED_VIDEO_LINK } from 'src/app/app.constants';
import { NewsVideo, newsVideoFrom } from 'src/app/models/NewsVideo';

/**
 * A video from any link (9.4.0), in a 16:9 box: YouTube (click to play) and
 * Vimeo play here, a video file plays in the browser's own player, and any
 * other page shows a "Watch the video on {site}" tile that opens it in a new tab.
 * Used by Voice posts; Breaking News has its own layout over a photo.
 */
@Component({
  selector: 'app-video-embed',
  templateUrl: './video-embed.component.html',
  styleUrls: ['./video-embed.component.scss'],
  standalone: false
})
export class VideoEmbedComponent implements OnChanges {
  @Input() link: string | null | undefined;
  /** What the video is about, for screen readers. */
  @Input() label = 'Video';

  video: NewsVideo | null = null;
  embedUrl: SafeResourceUrl | null = null;

  constructor(private sanitizer: DomSanitizer) {}

  ngOnChanges(): void {
    this.video = newsVideoFrom(this.link);
    const v = this.video;
    let url: string | null = null;
    if (v?.kind === 'youtube') url = YOUTUBE_EMBED_VIDEO_LINK.replace('VIDEO_ID', v.id);
    if (v?.kind === 'vimeo') url = `https://player.vimeo.com/video/${v.id}?dnt=1`;
    // Only YouTube and Vimeo player addresses are trusted as frame sources.
    this.embedUrl = url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  }
}
