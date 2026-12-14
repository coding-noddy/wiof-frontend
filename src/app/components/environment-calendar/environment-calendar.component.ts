import { Component, OnDestroy, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { BuddyDay, BuddySpecies, buddyDayOnDate } from 'src/app/models/Buddy';
import { EnvDay } from 'src/app/models/env-cal-data';
import { BuddyService } from 'src/app/services/buddy.service';
import { AgendaSection, CalendarCell, WEEKDAYS_SHORT, cellLabel, longDay, monthGrid, shortDay, weekAgenda } from 'src/app/models/EnvCalendar';
import { dialogOccasion } from 'src/app/models/TodayOnWiof';
import { EnvcalService } from 'src/app/services/envcal-service';
import { buildModalZoomAnimation } from 'src/app/util/modal-zoom-animation';
import { EnvCalDialogComponent } from '../env-cal-dialog/env-cal-dialog.component';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * The home page's Environment Calendar (9.2.0): one card. The month on the
 * left, each day that has an occasion showing its picture; the agenda on the
 * right: Today, Tomorrow and Later this week, or the day picked on the
 * month. An occasion opens the calendar's own modal (fact, source, matches).
 * On phones the agenda comes first and the month folds away.
 *
 * Replaces app-env-calender + app-env-calendar-agenda. "See the full
 * calendar" (Today on WIOF) still flashes `.agenda-today` here.
 */
@Component({
  selector: 'app-environment-calendar',
  templateUrl: './environment-calendar.component.html',
  styleUrls: ['./environment-calendar.component.scss'],
  standalone: false
})
export class EnvironmentCalendarComponent implements OnInit, OnDestroy {
  readonly weekdays = WEEKDAYS_SHORT;
  readonly today = new Date();

  year = this.today.getFullYear();
  month = this.today.getMonth();
  cells: CalendarCell[] = [];
  monthLoading = true;

  week: AgendaSection[] = [];
  weekLoading = true;

  /** A day picked on the month: the agenda shows it instead of this week. */
  picked: CalendarCell | null = null;
  /** Phones: the month is folded away until asked for. */
  monthOpen = false;

  /** The member's buddy, once revealed: its special day is marked (docs/SPECIES_PROPOSAL.md §12). */
  buddy: BuddySpecies | null = null;
  private upcoming: { today: EnvDay[]; upcoming: { date: Date; days: EnvDay[] }[] } | null = null;
  private buddySub?: Subscription;

  constructor(private envcal: EnvcalService, private modalCtrl: ModalController, private buddies: BuddyService) {}

  ngOnInit(): void {
    this.loadMonth();
    this.buddySub = this.buddies.state.subscribe((state) => {
      const species = state?.available && state.species ? state.species : null;
      if (species?.slug === this.buddy?.slug && species?.days === this.buddy?.days) return;
      this.buddy = species;
      if (this.upcoming) this.buildWeek();
    });
    this.envcal.getUpcomingOccasions(this.today, 7).subscribe({
      next: (r) => {
        this.upcoming = r;
        this.buildWeek();
        this.weekLoading = false;
      },
      error: () => {
        this.week = weekAgenda(this.today, [], []);
        this.weekLoading = false;
      }
    });
  }

  ngOnDestroy(): void {
    this.buddySub?.unsubscribe();
  }

  private buildWeek(): void {
    const r = this.upcoming!;
    this.week = weekAgenda(this.today, r.today, r.upcoming, (date) => !!this.buddyDayOn(date));
  }

  /** The buddy's special day on this date, if any. */
  buddyDayOn(date: Date | null): BuddyDay | null {
    return date && this.buddy ? buddyDayOnDate(this.buddy, date) : null;
  }

  /** "Your Bengal Tiger's special day". */
  get buddyTitle(): string {
    return this.buddy ? `Your ${this.buddy.commonName}'s special day` : '';
  }

  get monthTitle(): string {
    return `${MONTHS[this.month]} ${this.year}`;
  }

  get isThisMonth(): boolean {
    return this.year === this.today.getFullYear() && this.month === this.today.getMonth();
  }

  changeMonth(delta: number): void {
    const next = new Date(this.year, this.month + delta, 1);
    this.year = next.getFullYear();
    this.month = next.getMonth();
    this.loadMonth();
  }

  thisMonth(): void {
    this.year = this.today.getFullYear();
    this.month = this.today.getMonth();
    this.loadMonth();
  }

  private loadMonth(): void {
    const year = this.year;
    const month = this.month;
    this.monthLoading = true;
    this.envcal.getEnvCal(month).subscribe({
      next: (days) => {
        if (year !== this.year || month !== this.month) return; // the reader moved on
        this.cells = monthGrid(year, month, days, this.today);
        this.monthLoading = false;
      },
      error: () => {
        this.cells = monthGrid(year, month, [], this.today);
        this.monthLoading = false;
      }
    });
  }

  /** A day on the month: the agenda shows it; picking it again goes back to this week. */
  pick(cell: CalendarCell): void {
    if (!cell.date) return;
    this.picked = this.picked?.date && cell.date.getTime() === this.picked.date.getTime() ? null : cell;
  }

  backToWeek(): void {
    this.picked = null;
  }

  isPicked(cell: CalendarCell): boolean {
    return !!cell.date && !!this.picked?.date && cell.date.getTime() === this.picked.date.getTime();
  }

  label(cell: CalendarCell): string {
    const day = this.buddyDayOn(cell.date);
    return cellLabel(cell) + (day ? `. ${this.buddyTitle}: ${day.name}` : '');
  }

  long(date: Date): string {
    return longDay(date);
  }

  short(date: Date): string {
    return shortDay(date);
  }

  /** The calendar's modal for one day's occasions, opening at the one tapped. */
  async open(occasions: EnvDay[], index: number, event?: Event, date?: Date): Promise<void> {
    const originRect = (event?.currentTarget as HTMLElement | null)?.getBoundingClientRect();
    // Start the slider at the tapped occasion: put it first, the rest after it in order.
    const ordered = [...occasions.slice(index), ...occasions.slice(0, index)];
    // The modal's slider needs Swiper (instant where a page already loaded it).
    await import('../../util/swiper-elements');
    const modal = await this.modalCtrl.create({
      component: EnvCalDialogComponent,
      componentProps: { occasionDetails: { occasion: ordered.map((o) => dialogOccasion(o, (date || this.today).getFullYear())) } },
      cssClass: 'env-cal-modal',
      backdropDismiss: true,
      enterAnimation: (baseEl: HTMLElement) => buildModalZoomAnimation(baseEl, originRect, false),
      leaveAnimation: (baseEl: HTMLElement) => buildModalZoomAnimation(baseEl, originRect, true)
    });
    await modal.present();
  }
}
