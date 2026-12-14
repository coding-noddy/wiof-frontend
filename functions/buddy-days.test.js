const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { DEFAULT_BUDDY_DAY, buddyDayDate, buddyDaysOf, buddyDayOn, buddyDayVisitUpdate } = require('./buddy-days');

const FieldValue = { increment: (n) => ({ inc: n }), serverTimestamp: () => 'now' };

describe('buddy special days', () => {
  it('works out fixed dates and weekday rules', () => {
    assert.equal(buddyDayDate({ month: 7, day: 29 }, 2027), '2027-07-29');
    // World Pangolin Day: third Saturday of February.
    assert.equal(buddyDayDate({ month: 2, weekday: 6, nth: 3 }, 2027), '2027-02-20');
    assert.equal(buddyDayDate({ month: 2, weekday: 6, nth: 3 }, 2026), '2026-02-21');
    // World Otter Day: last Wednesday of May (26 May 2027, 27 May 2026).
    assert.equal(buddyDayDate({ month: 5, weekday: 3, nth: -1 }, 2027), '2027-05-26');
    assert.equal(buddyDayDate({ month: 5, weekday: 3, nth: -1 }, 2026), '2026-05-27');
    // Vulture Awareness Day: first Saturday of September (5 Sep 2026, 4 Sep 2027).
    assert.equal(buddyDayDate({ month: 9, weekday: 6, nth: 1 }, 2026), '2026-09-05');
    assert.equal(buddyDayDate({ month: 9, weekday: 6, nth: 1 }, 2027), '2027-09-04');
    // Red Panda Day 2025 was Saturday 20 September; Manatee Appreciation Day 2026 was 25 March; World Lemur Day 2026 was 30 October.
    assert.equal(buddyDayDate({ month: 9, weekday: 6, nth: 3 }, 2025), '2025-09-20');
    assert.equal(buddyDayDate({ month: 3, weekday: 3, nth: -1 }, 2026), '2026-03-25');
    assert.equal(buddyDayDate({ month: 10, weekday: 5, nth: -1 }, 2026), '2026-10-30');
  });

  it('refuses rules that are not real dates', () => {
    assert.equal(buddyDayDate({ month: 2, day: 30 }, 2027), null);
    assert.equal(buddyDayDate({ month: 13, day: 1 }, 2027), null);
    assert.equal(buddyDayDate({ month: 2, weekday: 6, nth: 5 }, 2027), null);
    assert.equal(buddyDayDate({ month: 2, weekday: 6, nth: 0 }, 2027), null);
    assert.equal(buddyDayDate(null, 2027), null);
  });

  it('gives every buddy a day: its own, or World Wildlife Day', () => {
    const tiger = { days: [{ id: 'international-tiger-day', when: { month: 7, day: 29 } }] };
    assert.equal(buddyDayOn(buddyDaysOf(tiger), '2027-07-29').id, 'international-tiger-day');
    assert.equal(buddyDayOn(buddyDaysOf(tiger), '2027-03-03'), null);
    assert.equal(buddyDayOn(buddyDaysOf({}), '2027-03-03').id, DEFAULT_BUDDY_DAY.id);
    assert.equal(buddyDayOn(buddyDaysOf(null), '2027-03-04'), null);
  });

  it('the reviewed data file has valid rules, real founders and no species twice', () => {
    const data = require(path.resolve(__dirname, '../scripts/data/buddy-days.json'));
    const seen = new Set();
    for (const d of data.days) {
      assert.ok(buddyDayDate(d.when, 2027), d.id);
      assert.ok(d.founder && /^https:\/\//.test(d.url), d.id);
      for (const s of d.species) { assert.ok(!seen.has(s), `${s} twice`); seen.add(s); }
    }
    assert.deepEqual(data.default.when, DEFAULT_BUDDY_DAY.when);
  });

  it("records a visit on the buddy's day once a day, and only with a buddy", () => {
    const tiger = { days: [{ id: 'international-tiger-day', when: { month: 7, day: 29 } }] };
    const member = { buddy: { slug: 'bengal-tiger' } };
    assert.deepEqual(buddyDayVisitUpdate(member, tiger, '2027-07-29', FieldValue), {
      'buddyDays.count': { inc: 1 }, 'buddyDays.last': '2027-07-29', 'buddyDays.dayId': 'international-tiger-day', 'buddyDays.firstAt': 'now'
    });
    const again = { ...member, buddyDays: { last: '2027-07-29', firstAt: 'then' } };
    assert.equal(buddyDayVisitUpdate(again, tiger, '2027-07-29', FieldValue), null);
    const nextYear = buddyDayVisitUpdate({ ...member, buddyDays: { last: '2027-07-29', firstAt: 'then' } }, tiger, '2028-07-29', FieldValue);
    assert.ok(nextYear && !('buddyDays.firstAt' in nextYear));
    assert.equal(buddyDayVisitUpdate(member, tiger, '2027-07-30', FieldValue), null);
    assert.equal(buddyDayVisitUpdate({}, tiger, '2027-07-29', FieldValue), null);
    assert.equal(buddyDayVisitUpdate(member, {}, '2027-03-03', FieldValue)['buddyDays.dayId'], 'world-wildlife-day');
  });
});
