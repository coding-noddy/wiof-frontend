/**
 * WIOF Buddy special days (docs/SPECIES_PROPOSAL.md §12). A species may have
 * days of its own (buddy_species/{slug}.days, from scripts/data/buddy-days.json);
 * every other buddy celebrates World Wildlife Day.
 *
 * A day's `when` is a fixed date { month, day } (month 1-12), or a weekday rule
 * { month, weekday (0 Sunday … 6 Saturday), nth (1 = first … , -1 = last) }.
 * Mirrored in src/app/models/Buddy.ts (buddyDayDate).
 */

const DEFAULT_BUDDY_DAY = Object.freeze({
  id: 'world-wildlife-day',
  name: 'World Wildlife Day',
  when: { month: 3, day: 3 },
  founder: 'the UN General Assembly (2013)',
  url: 'https://www.un.org/en/observances/world-wildlife-day'
});

const pad = (n) => String(n).padStart(2, '0');

/** The day's date in a year, as YYYY-MM-DD; null if the rule is not valid. */
function buddyDayDate(when, year) {
  if (!when || !Number.isInteger(when.month) || when.month < 1 || when.month > 12) return null;
  const m = when.month;
  if (Number.isInteger(when.day)) {
    const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
    return when.day >= 1 && when.day <= last ? `${year}-${pad(m)}-${pad(when.day)}` : null;
  }
  if (!Number.isInteger(when.weekday) || when.weekday < 0 || when.weekday > 6 || !Number.isInteger(when.nth) || when.nth === 0) return null;
  const daysIn = new Date(Date.UTC(year, m, 0)).getUTCDate();
  if (when.nth > 0) {
    const first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
    const day = 1 + ((when.weekday - first + 7) % 7) + (when.nth - 1) * 7;
    return day <= daysIn ? `${year}-${pad(m)}-${pad(day)}` : null;
  }
  const lastDow = new Date(Date.UTC(year, m - 1, daysIn)).getUTCDay();
  const day = daysIn - ((lastDow - when.weekday + 7) % 7) + (when.nth + 1) * 7;
  return day >= 1 ? `${year}-${pad(m)}-${pad(day)}` : null;
}

/** A species' days: its own, or the default. */
function buddyDaysOf(species) {
  const own = species && Array.isArray(species.days) ? species.days.filter((d) => d && d.id && d.when) : [];
  return own.length ? own : [DEFAULT_BUDDY_DAY];
}

/** The buddy day that falls on a calendar day (YYYY-MM-DD), or null. */
function buddyDayOn(days, ymd) {
  const year = Number(String(ymd || '').slice(0, 4));
  if (!year) return null;
  return (days || []).find((d) => buddyDayDate(d.when, year) === ymd) || null;
}

/**
 * recordUserVisit: the profile fields to set when today (the member's own
 * calendar day, worked out on the server) is their buddy's special day, or
 * null. Counted once a day; firstAt dates the Buddy's Day stamp.
 * users/{uid}.buddyDays = { count, last: 'YYYY-MM-DD', dayId, firstAt }.
 */
function buddyDayVisitUpdate(profile, species, today, FieldValue) {
  const p = profile || {};
  if (!p.buddy || !p.buddy.slug || !species) return null;
  const seen = p.buddyDays || {};
  if (seen.last === today) return null;
  const day = buddyDayOn(buddyDaysOf(species), today);
  if (!day) return null;
  const update = {
    'buddyDays.count': FieldValue.increment(1),
    'buddyDays.last': today,
    'buddyDays.dayId': day.id
  };
  if (!seen.firstAt) update['buddyDays.firstAt'] = FieldValue.serverTimestamp();
  return update;
}

module.exports = { DEFAULT_BUDDY_DAY, buddyDayDate, buddyDaysOf, buddyDayOn, buddyDayVisitUpdate };
