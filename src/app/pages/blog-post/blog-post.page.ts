import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { catchError, first, map, shareReplay, tap } from 'rxjs/operators';
import { of } from 'rxjs';
import { Blog } from 'src/app/models/Blog';
import { BlogService } from 'src/app/services/blog.service';
import { ExploreSource } from 'src/app/services/related-content.service';
import { ActivityService } from 'src/app/services/activity.service';
import { AuthService } from 'src/app/services/auth.service';
import { BlogReadCompleteEvent } from 'src/app/directives/blog-read-tracker.directive';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { shareLink } from 'src/app/util/share-link';
import { PageTrackingService } from 'src/app/services/page-tracking.service';

@Component({
    selector: 'app-blog-post',
    templateUrl: './blog-post.page.html',
    styleUrls: ['./blog-post.page.scss'],
    standalone: false
})
export class BlogPostPage implements OnInit {
  public blogDetails: Observable<Blog>;
  public exploreSource$: Observable<ExploreSource | null>;
  /** No such blog, or it was unpublished (9.7.0): show "not found", not an endless skeleton. */
  notFound = false;
  expandedImageSrc: string | null = null;
  expandedImageAlt = '';
  // Each element ('air', 'earth', ...) is its own literal top-level route
  // (element/air, element/earth, ...), not a shared element/:element param
  // route — there is no route param to read here. Parsed straight from the
  // URL instead, the same approach take-action.page.ts already uses for
  // this exact situation.
  element = '';

  constructor(
    private route: ActivatedRoute,
    private blogService: BlogService,
    private activityService: ActivityService,
    private authService: AuthService,
    private uiUtil: UiUtilService,
    private pageTracking: PageTrackingService
  ) {}

  ngOnInit() {
    const urlSegments = this.route.snapshot['_routerState'].url.split('/');
    this.element = urlSegments[2] || '';

    this.route.paramMap.subscribe((params) => {
      if (params.has('blogId')) {
        const blogParam = params.get('blogId');
        // If it looks like a Firebase ID (alphanumeric, 20+ chars), fetch by ID
        // Otherwise treat as slug
        if (blogParam.length >= 20 && /^[a-zA-Z0-9]+$/.test(blogParam)) {
          this.blogDetails = this.blogService.getBlog(blogParam);
        } else {
          this.blogDetails = this.blogService.getBlogBySlug(blogParam);
        }
        this.notFound = false;
        this.blogDetails = this.blogDetails.pipe(
          map((blog) => (blog && !blog.unpublished ? blog : null)),
          catchError(() => of(null)),
          tap((blog) => (this.notFound = !blog)),
          shareReplay(1)
        );
        this.blogDetails.pipe(first()).subscribe((blog) => {
          this.pageTracking.setContentTitle(blog?.title);
          // Log activity for authenticated users (fire-and-forget), only for a blog that is shown.
          if (blog) this.logBlogRead(blogParam);
        });
        this.exploreSource$ = this.blogDetails.pipe(
          map((blog) => blog && {
            type: 'blog' as const,
            id: blog.id,
            links: blog.relatedContent,
            element: String(blog.category || this.element).toLowerCase(),
            subCategory: blog.subCategory
          })
        );

      }
    });
  }

  openImage(src: string, alt: string): void {
    this.expandedImageSrc = src;
    this.expandedImageAlt = alt;
  }

  closeImage(): void {
    this.expandedImageSrc = null;
  }

  /**
   * Delegated click handler for blog body content (HTML or Quill-rendered).
   * Opens the image modal when the clicked element is an <img>.
   */
  onContentClick(event: MouseEvent, blogTitle: string): void {
    const target = event.target as HTMLElement;
    if (target?.tagName === 'IMG') {
      const img = target as HTMLImageElement;
      this.openImage(img.src, img.alt || blogTitle);
    }
  }

  private logBlogRead(contentId: string): void {
    this.authService.isAuthenticated$.pipe(first()).subscribe(isAuth => {
      if (!isAuth) return;
      this.authService.currentUser$.pipe(first()).subscribe(user => {
        if (!user) return;
        this.activityService.logActivity({
          activityType: 'blog_read',
          contentId,
          userId: user.uid
        }).catch(err => console.warn('Blog read activity logging failed:', err));
      });
    });
  }

  async shareBlog(blog: any) {
    const shareData = {
      title: blog.title,
      text: `${blog.title} — by ${blog.author || 'WIOF'} | World is One Family`,
      url: window.location.href
    };
    await shareLink(shareData, this.uiUtil);
  }

  /**
   * Computes the word count from the blog's content.
   * Strips HTML tags and counts words separated by whitespace.
   * Defaults to 1000 words if content is unavailable.
   */
  getWordCount(blog: Blog): number {
    const htmlContent = blog.content || '';
    if (!htmlContent) {
      return 1000; // Default per design: 5-minute estimated read
    }
    // Split on tags rather than deleting them: the text between tags is only
    // counted, never rendered, and treating each tag as a word boundary keeps
    // "<p>one</p><p>two</p>" from collapsing into a single word.
    const words = htmlContent
      .split(/<[^>]*>/)
      .join(' ')
      .split(/\s+/)
      .filter(word => word.length > 0);
    return words.length || 1000;
  }

  /**
   * Handles the qualityReadComplete event from BlogReadTrackerDirective.
   * Logs the blog read completion via ActivityService for authenticated users.
   */
  onReadComplete(event: BlogReadCompleteEvent, blogTitle?: string): void {
    this.authService.currentUser$.pipe(first()).subscribe(user => {
      if (!user) return;
      this.activityService.logBlogReadComplete(
        user.uid,
        event.contentId,
        event.scrollDepth,
        event.timeSpent,
        blogTitle
      ).catch(err => console.warn('Blog read complete logging failed:', err));
    });
  }
}
