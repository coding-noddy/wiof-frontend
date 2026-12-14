import { Component, OnInit, OnDestroy } from '@angular/core';
import { EnvDay } from 'src/app/models/env-cal-data';
import { Subject, Observable, throwError } from 'rxjs';
import { UiUtilService } from 'src/app/util/UiUtilService';
import { Router, ActivatedRoute } from '@angular/router';
import { EnvcalService } from 'src/app/services/envcal-service';
import { takeUntil, switchMap, map, catchError } from 'rxjs/operators';
import { Months, UI_MESSAGES, ITEMS } from 'src/app/app.constants';

import { movesLabel, occasionDayIn } from 'src/app/models/EnvCalendar';
@Component({
    selector: 'app-manage-calendar',
    templateUrl: './manage-calendar.page.html',
    styleUrls: ['./manage-calendar.page.scss'],
    standalone: false
})
export class ManageCalendarPage implements OnInit, OnDestroy {
  destroy$: Subject<boolean> = new Subject();
  occasionsList$: Observable<EnvDay[]>;
  selectedMonth: number;
  months = Months;

  constructor(
    private calendarService: EnvcalService,
    private uiUtil: UiUtilService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    this.selectedMonth = new Date().getMonth();
    this.initPage();
  }

  refreshData() {
    this.initPage();
  }

  onSelectMonth(month: number) {
    this.selectedMonth = +month; // ensure it's a number
    this.initPage();
  }

  readonly thisYear = new Date().getFullYear();
  readonly movesLabel = movesLabel;
  readonly dayIn = occasionDayIn;

  initPage() {
    this.occasionsList$ = this.calendarService
      .getEnvCal(this.selectedMonth)
      .pipe(
        takeUntil(this.destroy$),
        map((occasionList) => {
          // This year's dates, so a day that moves each year sits where it falls now.
          const year = new Date().getFullYear();
          return occasionList.sort((a, b) => (occasionDayIn(a, year) || 0) - (occasionDayIn(b, year) || 0));
        }),
        catchError((err) => {
          return throwError(err);
        })
      );
  }

  addNewOccasion() {
    this.router.navigate(['occasion', 'new'], { relativeTo: this.route });
  }

  viewOccasionDetails(occasion: EnvDay) {
    this.calendarService.setViewEditModeOccasion(occasion);
    this.router.navigate(['occasion', 'edit'], {
      relativeTo: this.route,
      queryParams: { id: occasion.id }
    });
  }

  public async deleteOccasion(
    occasionList: EnvDay[],
    index: number,
    occasionId: string,
    occasionImage: string
  ) {
    this.uiUtil.presentAlert(
      UI_MESSAGES.CONFIRM_HEADER,
      UI_MESSAGES.CONFIRM_DELETE_ITEM_DESC.replace(
        UI_MESSAGES.PLACEHOLDER,
        ITEMS.OCCASION
      ),
      [
        {
          text: UI_MESSAGES.CONFIRM_DELETE_PRIMARY_CTA,
          handler: async () => {
            await this.delOccasion(
              occasionList,
              index,
              occasionId,
              occasionImage
            );
          }
        },
        {
          text: UI_MESSAGES.CONFIRM_DELETE_SECONDARY_CTA,
          role: 'cancel'
        }
      ]
    );
  }

  private async delOccasion(
    occasionList: EnvDay[],
    index: number,
    occasionId: string,
    occasionImage: string
  ) {
    const loader = await this.uiUtil.showLoader(
      UI_MESSAGES.DELETE_IN_PROGRESS.replace(
        UI_MESSAGES.PLACEHOLDER,
        ITEMS.OCCASION
      )
    );
    this.calendarService
      .deleteOccasionImage(occasionImage)
      .pipe(
        takeUntil(this.destroy$),
        switchMap((data) => {
          return this.calendarService.deleteOccasion(occasionId);
        })
      )
      .subscribe(
        (response) => {
          console.log(response);
          loader.dismiss();
          this.uiUtil.presentToast(
            UI_MESSAGES.SUCCESS_DELETE_ITEM_DESC.replace(
              UI_MESSAGES.PLACEHOLDER,
              ITEMS.OCCASION
            ),
            'success'
          );
          occasionList.splice(index, 1);
        },
        (error) => {
          console.log(error);
          loader.dismiss();
          this.uiUtil.presentToast(
            UI_MESSAGES.FAILURE_DELETE_ITEM_DESC.replace(
              UI_MESSAGES.PLACEHOLDER,
              ITEMS.OCCASION
            ),
            'error'
          );
        }
      );
  }

  ngOnDestroy(): void {
    this.destroy$.next(true);
    this.destroy$.unsubscribe();
  }
}
