import { Component, OnInit } from '@angular/core';
import { Meta, MetaDefinition } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { distinctUntilChanged, filter, map, startWith } from 'rxjs/operators';
import { ActivityService } from './services/activity.service';
import { AuthService } from './services/auth.service';
import { UserProfileService } from './services/user-profile.service';
import { IdleTimeoutService } from './services/idle-timeout.service';
import { SingleVideoPlaybackService } from './services/single-video-playback.service';
import { ChunkLoadRecoveryService } from './services/chunk-load-recovery.service';
import { PageTrackingService } from './services/page-tracking.service';
import { PullToRefreshService } from './services/pull-to-refresh.service';
import { GameScoresService } from './services/game-scores.service';
import { AnalyticsService } from './services/analytics.service';
import { elementOfUrl } from './models/Journey';
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';

@Component({
    selector: 'app-root',
    templateUrl: 'app.component.html',
    styleUrls: ['app.component.scss'],
    standalone: false
})
export class AppComponent implements OnInit {
  constructor(
    private metaService: Meta,
    private authService: AuthService,
    private userProfileService: UserProfileService,
    private activityService: ActivityService,
    private idleTimeoutService: IdleTimeoutService,
    private singleVideoPlayback: SingleVideoPlaybackService,
    private chunkLoadRecovery: ChunkLoadRecoveryService,
    private pageTracking: PageTrackingService,
    private pullToRefresh: PullToRefreshService,
    private analyticsService: AnalyticsService,
    private gameScores: GameScoresService,
    private router: Router
  ) {
    // this.addMetaTags();
  }

  ngOnInit(): void {
    // Auto-logout any authenticated user after 10 minutes of inactivity.
    this.idleTimeoutService.init();

    // Starting one YouTube video pauses any other playing on the page.
    this.singleVideoPlayback.start();

    // A page whose code can't load (old file names after a deploy) reloads once.
    this.chunkLoadRecovery.start();

    // Page titles and one GA page_view per navigation.
    this.pageTracking.start();

    // Pull down from the top of a page to reload it (touch screens).
    this.pullToRefresh.start();

    // ClimaLens games finished while signed out are saved at sign-in.
    this.gameScores.start();

    // GA user type, so reports can leave out the team's own visits.
    this.authService.currentUser$.pipe(
      distinctUntilChanged((previous, current) => previous?.uid === current?.uid)
    ).subscribe(user => {
      if (!user) {
        this.analyticsService.setUserType('guest');
        return;
      }
      this.userProfileService.getRole(user.uid)
        .then(role => this.analyticsService.setUserType(role === 'admin' ? 'admin' : 'member'))
        .catch(() => this.analyticsService.setUserType('member'));
    });

    // Record a visit whenever the authenticated account changes.
    this.authService.currentUser$.pipe(
      filter(user => !!user),
      distinctUntilChanged((previous, current) => previous?.uid === current?.uid)
    ).subscribe(user => {
      this.recordVisitAndRepairProfile(user!).catch(err => {
        console.warn('Visit recording failed:', err);
      });
      // New daily visit activity log
      this.activityService.logDailyVisit(user!.uid).catch(err => {
        console.warn('Daily visit logging failed:', err);
      });
    });

    // Planet Passport Arrival stamps: a signed-in member's first visit to
    // each element (any page under /element/{slug}), once per element.
    combineLatest([
      this.router.events.pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        map((e) => e.urlAfterRedirects),
        startWith(this.router.url)
      ),
      this.authService.currentUser$
    ]).subscribe(([url, user]) => {
      const element = elementOfUrl(url);
      if (user && element) {
        this.activityService.logElementVisit(user.uid, element);
      }
    });
  }

  /**
   * A member whose profile could not be created at first sign-in (a lost
   * connection) had no working Journey, Settings or Buddy until they signed
   * in again. The visit notices and creates it. First sign-in normally does
   * that itself a moment later, so wait before stepping in.
   */
  private async recordVisitAndRepairProfile(user: firebase.User): Promise<void> {
    if (await this.userProfileService.recordVisit(user.uid)) return;
    await new Promise((resolve) => setTimeout(resolve, 8000));
    if (firebase.auth().currentUser?.uid !== user.uid) return;
    await this.userProfileService.createProfile(user);
  }

  addMetaTags() {
    this.metaService.addTag({
      name: 'description',
      content:
        'An ancient Indian idea of Vasudhaiva Kutumbakam (The entire world is one family) is the need of the hour for this planet. We are here with one and only one purpose, to awaken, inform and encourage people to come together to make a difference to their lives and the lives of many others less fortunate so as to add meaning to their lives.'
    });

    this.metaService.addTag({
      property: 'og:title',
      content: 'World Is One Family'
    });
    this.metaService.addTag({
      property: 'og:description',
      content:
        'A socio-environmental platform based on Indian idea of Vasudhaiva Kutumbakam (The entire world is one family).'
    });
    this.metaService.addTag({
      property: 'og:image',
      content: 'https://worldisonefamily.com/wiof_message.jpg'
    });
    this.metaService.addTag({
      property: 'og:url',
      content: 'https://worldisonefamily.com/home'
    });
    this.metaService.addTag({
      property: 'twitter:card',
      content: 'summary_large_image'
    });
  }

  // To do

  // <!--  Non-Essential, But Recommended -->
  // //
  // <meta property="og:site_name" content="European Travel, Inc.">
  // <meta name="twitter:image:alt" content="Alt text for image">

  // <!--  Non-Essential, But Required for Analytics -->

  // <meta property="fb:app_id" content="your_app_id" />
  // <meta name="twitter:site" content="@website-username">

  // <meta property="fb:admins" content="703492,100001554670066">
  // <meta property="fb:page_id" content="21281155105">
  // <meta property="fb:app_id" content="174477382631902">
}
