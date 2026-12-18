/**
 * Days visited and the visit streak (recordUserVisit).
 *
 * The last *counted visit* is `lastVisitAt`, written only by recordUserVisit
 * (and when the profile is created or reset). It used to be read from
 * `lastLogin`, which recordLoginMetrics also sets: when a sign-in's metrics
 * call landed first, the day already looked visited and was never counted,
 * so members lost days and streaks. Profiles from before this have no
 * lastVisitAt yet and fall back to lastLogin.
 */

/** YYYY-MM-DD of a date in an IANA time zone. */
function toCalendarDay(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const part = (type) => parts.find((p) => p.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Whole days from lastDay to today (both YYYY-MM-DD). */
function diffCalendarDays(today, lastDay) {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastDay}T00:00:00Z`)) / 86400000);
}

/** When the member's last counted visit was. */
function lastVisitDate(profile) {
  const value = (profile && (profile.lastVisitAt || profile.lastLogin)) || 0;
  return value.toDate ? value.toDate() : new Date(value);
}

/**
 * What a visit now does to the counters.
 * @returns {{ today: string, newDay: boolean, currentStreak?: number, longestStreak?: number }}
 *   the streak fields only on a new day.
 */
function visitOutcome(profile, now, timezone) {
  const today = toCalendarDay(now, timezone);
  const lastDay = toCalendarDay(lastVisitDate(profile), timezone);
  if (today === lastDay) return { today, newDay: false };
  const currentStreak = diffCalendarDays(today, lastDay) === 1 ? (profile.currentStreak || 0) + 1 : 1;
  return { today, newDay: true, currentStreak, longestStreak: Math.max(profile.longestStreak || 0, currentStreak) };
}

module.exports = { toCalendarDay, diffCalendarDays, lastVisitDate, visitOutcome };
