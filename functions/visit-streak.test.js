/**
 * Unit tests for visit-streak.js.
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { diffCalendarDays, lastVisitDate, visitOutcome } = require('./visit-streak');

const IST = 'Asia/Kolkata';
const ts = (iso) => ({ toDate: () => new Date(iso) });
const now = new Date('2027-01-02T10:00:00Z');

describe('visit streak', () => {
  it('counts the day even when the sign-in metrics were written first (lastLogin is already now)', () => {
    const profile = { lastVisitAt: ts('2027-01-01T10:00:00Z'), lastLogin: ts('2027-01-02T09:59:59Z'), currentStreak: 4, longestStreak: 4 };
    assert.deepEqual(visitOutcome(profile, now, IST), { today: '2027-01-02', newDay: true, currentStreak: 5, longestStreak: 5 });
  });

  it('counts a day once', () => {
    assert.deepEqual(visitOutcome({ lastVisitAt: ts('2027-01-02T03:00:00Z'), currentStreak: 4 }, now, IST), { today: '2027-01-02', newDay: false });
  });

  it('starts again at 1 after a missed day and keeps the longest streak', () => {
    const r = visitOutcome({ lastVisitAt: ts('2026-12-30T10:00:00Z'), currentStreak: 6, longestStreak: 9 }, now, IST);
    assert.equal(r.currentStreak, 1);
    assert.equal(r.longestStreak, 9);
  });

  it('falls back to lastLogin on profiles from before lastVisitAt', () => {
    assert.equal(visitOutcome({ lastLogin: ts('2027-01-01T10:00:00Z'), currentStreak: 2 }, now, IST).currentStreak, 3);
    assert.equal(lastVisitDate({}).getTime(), 0);
  });

  it('uses the local day: just after midnight in India is a new day', () => {
    const r = visitOutcome({ lastVisitAt: ts('2027-01-01T18:00:00Z'), currentStreak: 1 }, new Date('2027-01-01T18:31:00Z'), IST);
    assert.equal(r.newDay, true);
    assert.equal(r.currentStreak, 2);
  });

  it('counts days across a month and a leap day', () => {
    assert.equal(diffCalendarDays('2028-03-01', '2028-02-28'), 2);
  });
});
