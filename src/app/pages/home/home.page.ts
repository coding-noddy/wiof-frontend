import { Component, OnInit, ViewChild } from '@angular/core';
import { ViewWillEnter } from '@ionic/angular';
import { CoffeeConversationService } from 'src/app/services/coffee-conversation.service';
import { NgoInFocusService } from 'src/app/services/ngo-in-focus.service';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import {
  COFFEE_CONVERSATION_HOME_CATEGORY,
  HOME_BREAKING_NEWS_LIMIT
} from 'src/app/app.constants';
import { CoffeeConversation } from 'src/app/models/CoffeeConversation';
import { NgoInFocus } from 'src/app/models/NgoInFocus';
import { CourseInFocusService } from 'src/app/services/course-in-focus.service';
import { CourseInFocus } from 'src/app/models/CourseInFocus';
import { NewsService } from 'src/app/services/news.service';
import { News } from 'src/app/models/News';
import { AuthService } from 'src/app/services/auth.service';
import { HomeJourneyPanelComponent } from 'src/app/components/home-journey-panel/home-journey-panel.component';

@Component({
    selector: 'app-home',
    templateUrl: './home.page.html',
    styleUrls: ['./home.page.scss'],
    standalone: false
})
export class HomePage implements OnInit, ViewWillEnter {
  coffeeConversations$: Observable<CoffeeConversation[]>;
  ngosInFocus$: Observable<NgoInFocus[]>;
  coursesInFocus$: Observable<CourseInFocus[]>;
  newsList$: Observable<News[]>;
  /**
   * Members see "Welcome back" (their streak, Passport and picks) near the
   * top (9.3.0); guests keep the sign-in invite further down, so it doesn't
   * push the day's content away.
   */
  signedIn$: Observable<boolean>;

  // Static: false. The panel is in one of two places (members near the top,
  // guests further down), always exactly one of them; a newly placed panel
  // loads on its own init, and this reaches whichever is there on return.
  @ViewChild(HomeJourneyPanelComponent) journeyPanel?: HomeJourneyPanelComponent;

  constructor(
    private newsService: NewsService,
    private coffeeConversationService: CoffeeConversationService,
    private ngoService: NgoInFocusService,
    private courseService: CourseInFocusService,
    private authService: AuthService
  ) {
    this.signedIn$ = this.authService.currentUser$.pipe(map((user) => !!user));
  }

  ngOnInit(): void {
    this.newsList$ = this.newsService.getLatestNews(HOME_BREAKING_NEWS_LIMIT);
    // The home page features the newest conversation in the 'Home' category.
    // Falls back to the newest overall (the behaviour before the category
    // existed) while no Home conversation is set, so the section is never
    // empty, e.g. if Hosting deploys before the data migration runs.
    this.coffeeConversations$ = this.coffeeConversationService
      .getCoffeeConversations(COFFEE_CONVERSATION_HOME_CATEGORY)
      .pipe(
        switchMap((homeList) =>
          homeList.length ? of(homeList) : this.coffeeConversationService.getCoffeeConversations()
        )
      );
    this.ngosInFocus$ = this.ngoService.getActiveNgosInFocus();
    this.coursesInFocus$ = this.courseService.getCoursesInFocus();
  }

  /**
   * Ionic keeps this page alive in the nav stack rather than destroying it
   * on back-navigation, so ngOnInit doesn't re-run on return — without this,
   * saving a blog elsewhere and coming back to home showed a stale saved
   * count until a full page reload. ionViewWillEnter fires every time this
   * page becomes active again, including the very first entry (same
   * pattern as my-library.page.ts's own ionViewWillEnter).
   */
  ionViewWillEnter(): void {
    this.journeyPanel?.refresh();
  }

  scrollToElements(): void {
    const el = document.querySelector('app-life-elements');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
