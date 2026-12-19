import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Subject, of } from 'rxjs';
import { catchError, distinctUntilChanged, filter, first, map, switchMap, takeUntil } from 'rxjs/operators';
import { TakeActionDetailComponent } from 'src/app/components/take-action-detail/take-action-detail.component';
import { ActionItem } from 'src/app/models/ActionItem';
import { elementList, preferredElements } from 'src/app/models/Journey';
import { UserAction } from 'src/app/models/UserAction';
import { ActionService } from 'src/app/services/action.service';
import { UserActionService } from 'src/app/services/user-action.service';
import { AuthService } from 'src/app/services/auth.service';
import { UserProfile, UserProfileService } from 'src/app/services/user-profile.service';
import { searchItems, searchTerms } from 'src/app/util/text-search';

interface ElementTab {
  element: string;
  actions: ActionItem[];
}

/** Same order as LifeElementsComponent (home page / element page switcher),
 *  which now also drives the "Browse by Element" pills here — kept in sync
 *  manually since LifeElementsComponent's order is a literal array, not an
 *  exported constant. */
const ELEMENT_TAB_ORDER = ['air', 'energy', 'water', 'earth', 'spirit'];

/** "Picked for your elements": a guest, a member who hasn't chosen elements, or the member's picks. */
export type ActionsForYou =
  | { kind: 'guest' }
  | { kind: 'choose' }
  | { kind: 'picks'; elements: string[]; actions: ActionItem[] };

/**
 * Up to `limit` actions in the member's elements that they haven't done yet,
 * taking turns across the elements (so each one gets a place), featured
 * actions first within an element. Each action appears once.
 */
export function actionsForElements(actions: ActionItem[], elements: string[], doneIds: Set<string>, limit = 4): ActionItem[] {
  const open = actions.filter((a) => !doneIds.has(a.id!));
  const byElement = elements.map((el) =>
    open.filter((a) => (a.elementIds || []).includes(el)).sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured))
  );
  const picked: ActionItem[] = [];
  for (let round = 0; picked.length < limit && byElement.some((list) => list.length > round); round++) {
    for (const list of byElement) {
      const action = list[round];
      if (action && !picked.includes(action) && picked.length < limit) picked.push(action);
    }
  }
  return picked;
}

@Component({
    selector: 'app-take-action',
    templateUrl: './take-action.page.html',
    styleUrls: ['./take-action.page.scss'],
    standalone: false
})
export class TakeActionPage implements OnInit, OnDestroy {
  destroy$: Subject<boolean> = new Subject();

  isLoading = true;
  /** The catalogue could not be loaded (no connection): say so and offer another try. */
  loadFailed = false;
  allActions: ActionItem[] = [];
  featuredActions: ActionItem[] = [];
  elementTabs: ElementTab[] = [];
  categories: string[] = [];
  selectedCategory = '';
  categoryFilteredActions: ActionItem[] = [];

  // Client-side search over the already-loaded catalogue — no extra
  // Firestore reads. While a query is active, results replace the
  // Featured/Browse sections.
  searchQuery = '';
  searchResults: ActionItem[] = [];

  // Air is first in the canonical element order (ELEMENT_TAB_ORDER, same as
  // LifeElementsComponent's order) — default the tab to it, not Earth.
  selectedElement = ELEMENT_TAB_ORDER[0];

  isAuthenticated = false;
  private userId: string | null = null;
  myActionsLoading = false;
  recentlyCompleted: UserAction[] = [];
  /** Every action the member has completed (the hero's "You've done N"). */
  myCompletedTotal = 0;
  /** "Picked for your elements"; null until sign-in state is known. */
  forYou: ActionsForYou | null = null;
  private profile: UserProfile | null = null;
  private doneIds = new Set<string>();

  constructor(
    private route: ActivatedRoute,
    private actionService: ActionService,
    private userActionService: UserActionService,
    private authService: AuthService,
    private modalCtrl: ModalController,
    private router: Router,
    private profiles: UserProfileService
  ) {
    const urlArray = this.route.snapshot['_routerState'].url.split('/');
    this.selectedElement = urlArray[2] || ELEMENT_TAB_ORDER[0];
  }

  ngOnInit() {
    this.loadActions();

    this.authService.currentUser$.pipe(takeUntil(this.destroy$)).subscribe((user) => {
      this.isAuthenticated = !!user;
      this.userId = user?.uid || null;
      this.profile = null;
      this.doneIds = new Set();
      this.loadMyActions();
      this.loadProfile();
    });

    // ?action={id} (Explore next links) opens that action's details.
    this.route.queryParamMap.pipe(
      map((params) => params.get('action')),
      distinctUntilChanged(),
      filter((id): id is string => !!id),
      switchMap((id) => this.actionService.getAction(id)),
      takeUntil(this.destroy$)
    ).subscribe((action) => {
      if (action?.isActive) {
        this.openActionDetails(action);
      } else {
        this.clearActionParam();
      }
    });
  }

  loadActions(): void {
    this.isLoading = true;
    this.loadFailed = false;
    this.actionService.getActiveActions().pipe(takeUntil(this.destroy$)).subscribe({
      next: (actions) => {
        this.allActions = actions;
        this.featuredActions = actions.filter((a) => a.isFeatured).slice(0, 4);
        this.buildElementTabs(actions);
        this.buildCategories(actions);
        this.applySearch();
        this.isLoading = false;
        // With no connection Firestore answers with an empty list, not an error. The catalogue is never empty.
        this.loadFailed = !actions.length;
        this.updateForYou();
      },
      error: (err) => {
        console.warn('Actions could not be loaded:', err);
        this.isLoading = false;
        this.loadFailed = true;
      }
    });
  }

  private async openActionDetails(action: ActionItem): Promise<void> {
    const modal = await this.modalCtrl.create({
      component: TakeActionDetailComponent,
      componentProps: { action, element: this.selectedElement },
      cssClass: 'take-action-detail-modal',
      backdropDismiss: true
    });
    modal.onDidDismiss().then(() => {
      // Only while the URL still shows this action: a link inside the modal
      // may already have moved on (another action, or another page, where
      // this page's route snapshot still holds the old param).
      if (this.router.parseUrl(this.router.url).queryParams['action'] === action.id) {
        this.clearActionParam();
      }
    });
    await modal.present();
  }

  /** Drops ?action= once its details close, so the same link opens them again. */
  private clearActionParam(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { action: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private buildElementTabs(actions: ActionItem[]): void {
    this.elementTabs = ELEMENT_TAB_ORDER.map((element) => ({
      element,
      actions: actions.filter((a) => (a.elementIds || []).includes(element))
    }));
  }

  private buildCategories(actions: ActionItem[]): void {
    const set = new Set<string>();
    actions.forEach((a) => (a.categories || []).forEach((c) => set.add(c)));
    this.categories = Array.from(set).sort();
    this.applyCategory();
  }

  selectCategory(category: string): void {
    this.selectedCategory = this.selectedCategory === category ? '' : category;
    this.applyCategory();
  }

  private applyCategory(): void {
    this.categoryFilteredActions = this.selectedCategory
      ? this.allActions.filter((a) => (a.categories || []).includes(this.selectedCategory))
      : this.allActions;
  }

  onSearchChange(query: string): void {
    this.searchQuery = query;
    this.applySearch();
  }

  get isSearching(): boolean {
    return searchTerms(this.searchQuery).length > 0;
  }

  /** Every query word must appear in the action's title, short description,
   *  tags, categories, or elements. Title matches sort first. */
  private applySearch(): void {
    this.searchResults = searchItems(
      this.allActions,
      this.searchQuery,
      (a) => a.title,
      (a) => [a.shortDescription, ...(a.tags || []), ...(a.categories || []), ...(a.elementIds || [])]
    );
  }

  selectElement(element: string): void {
    this.selectedElement = element;
  }

  get activeElementTab(): ElementTab | undefined {
    return this.elementTabs.find((t) => t.element === this.selectedElement);
  }

  private loadMyActions(): void {
    if (!this.isAuthenticated || !this.userId) {
      this.recentlyCompleted = [];
      this.myCompletedTotal = 0;
      this.updateForYou();
      return;
    }
    this.myActionsLoading = true;
    let firstHistory = true;
    this.userActionService
      .getUserActionHistory(this.userId)
      .pipe(
        // Their history is extra: the page still works without it.
        catchError((err) => {
          console.warn('Your actions could not be loaded:', err);
          return of([] as UserAction[]);
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((history) => {
        this.myActionsLoading = false;
        const completed = history.filter((h) => h.status === 'COMPLETE');
        this.myCompletedTotal = completed.length;
        this.recentlyCompleted = completed.slice(0, 6);
        // The picks leave out what was done before the visit, and stay put
        // while the member marks one done here (no card vanishing mid-tap).
        if (firstHistory) {
          firstHistory = false;
          this.doneIds = new Set(completed.map((c) => c.actionId));
          this.updateForYou();
        }
      });
  }

  /** The member's elements (Settings) decide "Picked for your elements". */
  private loadProfile(): void {
    if (!this.userId) return;
    this.profiles
      .getProfile(this.userId)
      .pipe(first(), catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((profile) => {
        this.profile = profile;
        this.updateForYou();
      });
  }

  private updateForYou(): void {
    if (!this.isAuthenticated) {
      this.forYou = { kind: 'guest' };
      return;
    }
    if (!this.profile) return; // still loading
    const elements = preferredElements(this.profile);
    this.forYou = elements.length
      ? { kind: 'picks', elements, actions: actionsForElements(this.allActions, elements, this.doneIds) }
      : { kind: 'choose' };
  }

  elementNames(slugs: string[]): string {
    return elementList(slugs);
  }

  async signIn(): Promise<void> {
    try {
      await this.authService.signInWithGoogle();
    } catch {
      // Closing the sign-in window is not an error.
    }
  }

  getActionTitle(actionId: string): string {
    return this.allActions.find((a) => a.id === actionId)?.title || actionId;
  }

  get completedCount(): number {
    return this.recentlyCompleted.length;
  }

  ngOnDestroy(): void {
    this.destroy$.next(true);
    this.destroy$.unsubscribe();
  }
}
