import { shortDate, peruToday, addDays } from './dates';

describe('dates in Peru time', () => {
  it('today is counted in Peru (UTC−5)', () => {
    // 13/11/2026 a las 03:00 UTC todavía es 12/11 en Lima.
    expect(peruToday(new Date('2026-11-13T03:00:00Z'))).toBe('2026-11-12');
    expect(peruToday(new Date('2026-11-13T06:00:00Z'))).toBe('2026-11-13');
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('shows the date as dd/mm/yyyy', () => {
    expect(shortDate('2026-11-09')).toBe('09/11/2026');
  });
});
