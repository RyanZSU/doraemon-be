import { describe, expect, it } from 'vitest';
import {
  defaultStatus,
  isValidDate,
  monthDates,
  parseMonth,
  summarize,
  weekdayOf,
  type AttendanceStatus,
} from './attendance.types.js';

describe('attendance calendar helpers', () => {
  it('parses valid months only', () => {
    expect(parseMonth('2026-11')).toEqual({ year: 2026, monthIndex: 10 });
    expect(parseMonth('2026-01')).toEqual({ year: 2026, monthIndex: 0 });
    for (const invalid of ['2026-13', '2026-00', '26-11', '2026-1', 'abc']) {
      expect(parseMonth(invalid)).toBeNull();
    }
  });

  it('lists every date of a month', () => {
    const dates = monthDates('2026-11');
    expect(dates).toHaveLength(30);
    expect(dates[0]).toBe('2026-11-01');
    expect(dates[29]).toBe('2026-11-30');
    expect(monthDates('2024-02')).toHaveLength(29);
    expect(monthDates('2026-13')).toEqual([]);
  });

  it('rejects impossible calendar dates', () => {
    expect(isValidDate('2026-11-30')).toBe(true);
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-11-31')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('2026-11-1')).toBe(false);
  });

  it('derives weekday and default status', () => {
    expect(weekdayOf('2026-11-01')).toBe(0); // Sunday
    expect(weekdayOf('2026-11-02')).toBe(1); // Monday
    expect(defaultStatus('2026-11-01')).toBe('holiday');
    expect(defaultStatus('2026-11-07')).toBe('holiday'); // Saturday
    expect(defaultStatus('2026-11-02')).toBe('home');
  });
});

describe('summarize', () => {
  const statuses: AttendanceStatus[] = [
    'office',
    'home',
    'holiday',
    'leave_full',
    'leave_half_office',
    'leave_half_home',
  ];

  it('counts colors and office equivalents', () => {
    const summary = summarize(statuses.map((status) => ({ status })));

    expect(summary).toMatchObject({
      totalDays: 6,
      workDays: 3,
      officeDays: 1,
      officeEquivalentDays: 1.5,
      homeDays: 1,
      holidayDays: 1,
      leaveFullDays: 1,
      leaveHalfDays: 2,
      leaveHalfOfficeDays: 1,
      leaveHalfHomeDays: 1,
    });
    expect(summary.ratio).toBeCloseTo(0.5);
  });

  it('returns a null ratio for a month without working days', () => {
    const summary = summarize([{ status: 'holiday' }]);
    expect(summary.workDays).toBe(0);
    expect(summary.ratio).toBeNull();
  });
});