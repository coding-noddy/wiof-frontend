import { buddyDayOfMonth } from './Buddy';
import { EnvDay } from './env-cal-data';

/**
 * The home page's Environment Calendar (9.2.0): one card with the month on
 * the left and an agenda on the right. These are the date rules, kept apart
 * from the component so they can be tested.
 *
 * Occasions are annual: an EnvDay has a month (0-11) and a day ("1"-"31"),
 * no year, so any year's month shows the same days.
 */

/** One square of the month grid: a blank before the 1st, or a day with its occasions. */
export interface CalendarCell {
  /** 0 for the blanks before the 1st. */
  day: number;
  date: Date | null;
  occasions: EnvDay[];
  isToday: boolean;
}

export interface AgendaSection {
  /** 'today' | 'tomorrow' | 'later' (later this week) | 'day' (a day picked on the grid). */
  kind: 'today' | 'tomorrow' | 'later' | 'day';
  title: string;
  entries: { date: Date; occasions: EnvDay[] }[];
}

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Which one of the month's weekdays a moving day is on (Admin → Calendar). */
export const NTH_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: 'First' },
  { value: 2, label: 'Second' },
  { value: 3, label: 'Third' },
  { value: 4, label: 'Fourth' },
  { value: -1, label: 'Last' }
];

/** A usable "moves each year" rule, or null. */
export function movesRule(d: Pick<EnvDay, 'moves'>): { weekday: number; nth: number } | null {
  const m = d.moves;
  if (!m) return null;
  const weekday = Number(m.weekday), nth = Number(m.nth);
  return Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 && [1, 2, 3, 4, -1].includes(nth) ? { weekday, nth } : null;
}

/**
 * The day of the month an occasion falls on in a year: worked out from its
 * rule when it moves each year (the third Saturday of February), otherwise
 * its fixed day. Null when neither gives a date.
 */
export function occasionDayIn(d: Pick<EnvDay, 'month' | 'day' | 'moves'>, year: number): number | null {
  const rule = movesRule(d);
  if (rule) {
    const dom = buddyDayOfMonth({ month: Number(d.month) + 1, ...rule }, year);
    if (dom) return dom;
  }
  const n = Number(d.day);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** "Third Saturday of February" for a moving day, or null. */
export function movesLabel(d: Pick<EnvDay, 'month' | 'moves'>): string | null {
  const rule = movesRule(d);
  if (!rule) return null;
  const nth = NTH_OPTIONS.find((o) => o.value === rule.nth)!.label;
  return `${nth} ${WEEKDAYS_LONG[rule.weekday]} of ${MONTHS_LONG[Number(d.month)] || ''}`.trim();
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** The occasions on one date, from one month's EnvDays. */
export function occasionsOn(days: EnvDay[], date: Date): EnvDay[] {
  return days.filter((d) => Number(d.month) === date.getMonth() && occasionDayIn(d, date.getFullYear()) === date.getDate());
}

/** The month as rows of a Sunday-first grid: blanks, then each day with its occasions. */
export function monthGrid(year: number, month: number, days: EnvDay[], today: Date = new Date()): CalendarCell[] {
  const first = new Date(year, month, 1);
  const count = new Date(year, month + 1, 0).getDate();
  const cells: CalendarCell[] = Array.from({ length: first.getDay() }, () => ({ day: 0, date: null, occasions: [], isToday: false }));
  for (let d = 1; d <= count; d++) {
    const date = new Date(year, month, d);
    cells.push({ day: d, date, occasions: occasionsOn(days, date), isToday: sameDay(date, today) });
  }
  return cells;
}

/**
 * The agenda for this week: Today (always, even when empty), Tomorrow, and
 * the rest of the week, from `upcoming` (each date after today with its
 * occasions, as EnvcalService.getUpcomingOccasions gives them). Days with
 * nothing on are left out after Today, unless `keep` says otherwise.
 */
export function weekAgenda(
  today: Date,
  todays: EnvDay[],
  upcoming: { date: Date; days: EnvDay[] }[],
  /** Keeps a day with nothing on the calendar (the member's buddy's special day). */
  keep: (date: Date) => boolean = () => false
): AgendaSection[] {
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const withEvents = upcoming.filter((u) => u.days.length || keep(u.date));
  const sections: AgendaSection[] = [{ kind: 'today', title: 'Today', entries: [{ date: today, occasions: todays }] }];
  const tomorrows = withEvents.filter((u) => sameDay(u.date, tomorrow));
  if (tomorrows.length) {
    sections.push({ kind: 'tomorrow', title: 'Tomorrow', entries: tomorrows.map((u) => ({ date: u.date, occasions: u.days })) });
  }
  const later = withEvents.filter((u) => !sameDay(u.date, tomorrow));
  if (later.length) {
    sections.push({ kind: 'later', title: 'Later this week', entries: later.map((u) => ({ date: u.date, occasions: u.days })) });
  }
  return sections;
}

/** "Thursday 10 December" for a picked day's heading. */
export function longDay(date: Date): string {
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "Thu 10 Dec" for an agenda row. */
export function shortDay(date: Date): string {
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** What a screen reader hears for a grid day: "Thursday 10 December: World Animal Day". */
export function cellLabel(cell: CalendarCell): string {
  if (!cell.date) return '';
  const names = cell.occasions.map((o) => o.occasion).join(', ');
  return `${longDay(cell.date)}${cell.isToday ? ', today' : ''}${names ? `: ${names}` : ''}`;
}
