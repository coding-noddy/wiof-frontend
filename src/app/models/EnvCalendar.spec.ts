import { EnvDay } from './env-cal-data';
import { cellLabel, monthGrid, occasionsOn, weekAgenda } from './EnvCalendar';

const occ = (month: number, day: number, name: string) => ({ id: name, month, day: String(day), occasion: name } as EnvDay);

describe('Environment Calendar dates', () => {
  const december = [occ(11, 10, 'Animal Rights Day'), occ(11, 11, 'Mountain Day'), occ(11, 11, 'UNICEF Day'), occ(10, 10, 'November thing')];

  it('lays the month out Sunday first, with each day\'s occasions and today marked', () => {
    // 1 December 2026 is a Tuesday: two blanks first.
    const cells = monthGrid(2026, 11, december, new Date(2026, 11, 7, 15, 0));
    expect(cells.length).toBe(2 + 31);
    expect(cells.slice(0, 2).every((c) => c.day === 0 && !c.date)).toBeTrue();
    expect(cells[2].day).toBe(1);
    const tenth = cells.find((c) => c.day === 10)!;
    expect(tenth.occasions.map((o) => o.occasion)).toEqual(['Animal Rights Day']);
    expect(cells.find((c) => c.day === 11)!.occasions.length).toBe(2);
    expect(cells.filter((c) => c.isToday).map((c) => c.day)).toEqual([7]);
  });

  it('matches occasions by month and day only (they are annual)', () => {
    expect(occasionsOn(december, new Date(2031, 11, 10)).map((o) => o.occasion)).toEqual(['Animal Rights Day']);
    expect(occasionsOn(december, new Date(2026, 10, 10)).map((o) => o.occasion)).toEqual(['November thing']);
  });

  it('builds Today, Tomorrow and Later this week, leaving out empty days after today', () => {
    const today = new Date(2026, 11, 9);
    const sections = weekAgenda(today, [], [
      { date: new Date(2026, 11, 10), days: [december[0]] },
      { date: new Date(2026, 11, 11), days: [december[1], december[2]] },
      { date: new Date(2026, 11, 12), days: [] }
    ]);
    expect(sections.map((s) => s.kind)).toEqual(['today', 'tomorrow', 'later']);
    expect(sections[0].entries[0].occasions).toEqual([]);
    expect(sections[2].entries.length).toBe(1);
    expect(sections[2].entries[0].occasions.length).toBe(2);
  });

  it('leaves out Tomorrow and Later when nothing is on', () => {
    expect(weekAgenda(new Date(2026, 11, 1), [], []).map((s) => s.kind)).toEqual(['today']);
  });

  it('names a grid day for screen readers', () => {
    const cells = monthGrid(2026, 11, december, new Date(2026, 11, 10));
    expect(cellLabel(cells.find((c) => c.day === 10)!)).toBe('Thursday 10 December, today: Animal Rights Day');
    expect(cellLabel(cells.find((c) => c.day === 3)!)).toBe('Thursday 3 December');
    expect(cellLabel(cells[0])).toBe('');
  });
});
