import {
  HostListener,
  Component,
  OnInit,
  OnDestroy,
  Output,
  Input,
  EventEmitter,
  ElementRef,
  ViewChild
} from '@angular/core';
import { ModalController } from '@ionic/angular';
import { BREAKING_NEWS_SLIDER_OPTIONS } from 'src/app/app.constants';

@Component({
    selector: 'app-env-cal-dialog',
    templateUrl: './env-cal-dialog.component.html',
    styleUrls: ['./env-cal-dialog.component.scss'],
    standalone: false
})
export class EnvCalDialogComponent implements OnInit, OnDestroy {
  @Input() occasionDetails: any;
  /** Opened from Today on WIOF: end with a pointer to the full calendar. */
  @Input() calendarHint = false;
  @Output() close: EventEmitter<any> = new EventEmitter();
  width: number;
  slideOpts = BREAKING_NEWS_SLIDER_OPTIONS;
  showNavigation: boolean = false;
  activeIndex: number = 0;
  imageLoadState: { [key: number]: { loaded: boolean; error: boolean } } = {};
  @ViewChild('swiperCal') swiperRef?: ElementRef;
  private resizeObserver?: ResizeObserver;

  @HostListener('window:resize', [])
  public onResize() {
    this.detectScreenSize();
  }
  months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];
  constructor(private modalCtrl: ModalController) {}

  ngAfterViewInit() {
    this.detectScreenSize();
    this.fitHeightToSlide();
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
  }

  /**
   * With several occasions on one day, the slider was as tall as its tallest
   * slide, so a short day showed a large empty area below it. auto-height
   * sizes it to the slide on show; the cards change height after opening
   * (the modal animates in, images load, Explore next arrives), so re-measure
   * whenever a card resizes.
   */
  private fitHeightToSlide() {
    const el = this.swiperRef?.nativeElement;
    if (!el || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => el.swiper?.updateAutoHeight(0));
    el.querySelectorAll('ion-card').forEach((card: Element) => this.resizeObserver!.observe(card));
  }

  ngOnInit() {
    this.resetNavigation();
  }

  ngDestroy() {
    this.showNavigation = false;
  }

  getMonth(month) {
    this.resetNavigation();
    return this.months[month];
  }

  resetNavigation() {
    this.showNavigation = false;
    if (this.occasionDetails.occasion.length > 1) {
      this.showNavigation = true;
    }
  }

  detectScreenSize() {
    this.width = window.innerWidth;
  }

  onImageLoad(index: number) {
    this.imageLoadState[index] = { loaded: true, error: false };
  }

  onImageError(index: number) {
    this.imageLoadState[index] = { loaded: false, error: true };
  }

  isImageLoaded(index: number) {
    return this.imageLoadState[index]?.loaded === true;
  }

  isImageError(index: number) {
    return this.imageLoadState[index]?.error === true;
  }

  /** Closes with role "calendar"; the opener scrolls to the Environment Calendar. */
  openCalendar() {
    this.modalCtrl.dismiss(null, 'calendar');
  }

  closeDialog() {
    this.close.emit('close');
    this.modalCtrl.dismiss();
  }
}
