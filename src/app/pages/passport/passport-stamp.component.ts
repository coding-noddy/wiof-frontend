import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { Stamp, stampDateText } from 'src/app/models/Passport';

let nextId = 0;

/** Shape outlines depend only on their numbers, so each is worked out once per session. */
const outlineCache = new Map<string, string>();

/** "6 November 2026" for the spoken label; one formatter, made once (making one is the slow part). */
const LABEL_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * One Passport stamp, drawn as SVG: an inked, slightly tilted stamp when
 * earned (the ink texture is the page's #wiof-ink filter), a faint dashed
 * outline with the progress when not.
 *
 * Shapes carry meaning (docs/PLANET_PASSPORT_DESIGN.md §3a): milestones are
 * polygons with as many corners as the number they count (circle for
 * Earthrise), travel stamps are ovals and rectangles, streak stamps rosettes.
 */
@Component({
  selector: 'app-passport-stamp',
  templateUrl: './passport-stamp.component.html',
  styleUrls: ['./passport-stamp.component.scss'],
  standalone: false,
  // 9.3.2: a stamp redraws only when its inputs change. Stamps are rebuilt
  // as new objects whenever their data changes (never edited in place), so
  // this is safe; before, all ~57 stamps re-ran their labels (two slow
  // toLocaleDateString calls each) on every change detection, which froze
  // page turns for about half a second on mid-range phones.
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PassportStampComponent implements OnChanges {
  /** What a screen reader hears; worked out when the stamp changes, not on every check. */
  label = '';
  /** The middle line of an earned stamp: its date, or the override. */
  dateText = '';

  @Input({ required: true }) stamp!: Stamp;
  /** Overrides the middle line of an earned stamp (the desk decorations use "★ ★ ★"). */
  @Input() date: string | null = null;
  /** Order on the page, so stamps land one after another. */
  @Input() index = 0;
  /** The booklet: tapping the stamp opens its details (why it was earned, or how to earn it). */
  @Input() interactive = false;
  @Output() open = new EventEmitter<Stamp>();

  readonly uid = `stamp-${nextId++}`;

  ngOnChanges(): void {
    this.label = this.makeLabel();
    this.dateText = this.date || stampDateText(this.stamp);
  }

  /** A regular polygon's corners around (80, cy): a vertex on top, except the square, hexagon and octagon, which sit flat. */
  polygonPoints(sides: number, r: number, cy = 80): string {
    const key = `p${sides},${r},${cy}`;
    const cached = outlineCache.get(key);
    if (cached) return cached;
    const offset = sides === 4 ? Math.PI / 4 : sides === 6 ? 0 : sides === 8 ? Math.PI / 8 : -Math.PI / 2;
    const points = Array.from({ length: sides }, (_, i) => {
      const a = offset + (2 * Math.PI * i) / sides;
      return `${(80 + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
    outlineCache.set(key, points);
    return points;
  }

  /** A scalloped rosette edge: 18 small arcs around a circle. */
  rosettePath(r: number): string {
    const key = `r${r}`;
    const cached = outlineCache.get(key);
    if (cached) return cached;
    const count = 18;
    const pt = (i: number) => {
      const a = (2 * Math.PI * i) / count - Math.PI / 2;
      return `${(80 + r * Math.cos(a)).toFixed(1)},${(80 + r * Math.sin(a)).toFixed(1)}`;
    };
    const bump = (r * Math.PI / count) * 1.05;
    let d = `M ${pt(0)}`;
    for (let i = 1; i <= count; i++) d += ` A ${bump.toFixed(1)} ${bump.toFixed(1)} 0 0 1 ${pt(i)}`;
    outlineCache.set(key, `${d} Z`);
    return `${d} Z`;
  }

  /** The triangle's text sits lower, where it's wide enough. */
  get isTriangle(): boolean {
    return this.stamp.shape === 'triangle';
  }

  /** y of each title line, centred around the middle (lower in a triangle). */
  lineY(i: number): number {
    const lines = this.stamp.title.length;
    const lineGap = this.isTriangle ? 16 : 19;
    // Lower in a triangle and a pentagon, where those shapes are widest.
    const base = this.isTriangle ? 98 : this.stamp.shape === 'pentagon' ? 90 : this.stamp.shape === 'heptagon' ? 86 : 80;
    return base + (i - (lines - 1) / 2) * lineGap - (this.stamp.earned ? 6 : 8);
  }

  private makeLabel(): string {
    const s = this.stamp;
    const name = s.name;
    if (s.earned) {
      const when = s.dateKnown && s.earnedAt ? `, ${LABEL_DATE.format(s.earnedAt)}` : s.dateKnown ? '' : ', before launch';
      return `${name} stamp, earned${when}. ${s.meaning}`;
    }
    return `${name} stamp, not yet earned: ${s.hint} (${s.progress} of ${s.target})`;
  }
}
