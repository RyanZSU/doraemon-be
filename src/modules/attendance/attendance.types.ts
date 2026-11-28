/**
 * Daily office-attendance states. Weekdays without a stored record default to
 * `home`; weekends default to `holiday`. All dates are plain `YYYY-MM-DD`
 * strings so no timezone conversion is involved.
 */
export const ATTENDANCE_STATUSES = [
  'office',
  'home',
  'holiday',
  'leave_full',
  'leave_half_office',
  'leave_half_home',
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export interface AttendanceDayView {
  date: string;
  status: AttendanceStatus;
  /** True when the day follows the weekday/weekend default, not a stored choice. */
  isDefault: boolean;
}

export interface AttendanceSummary {
  totalDays: number;
  /** Effective working days: office + home days + 0.5 per half-day leave. */
  workDays: number;
  officeDays: number;
  /** Office-equivalent days: full office days + 0.5 when the worked half was in office. */
  officeEquivalentDays: number;
  homeDays: number;
  holidayDays: number;
  leaveFullDays: number;
  leaveHalfDays: number;
  leaveHalfOfficeDays: number;
  leaveHalfHomeDays: number;
  /** officeEquivalentDays / workDays; null when the month has no working days. */
  ratio: number | null;
}

export interface AttendanceMonthView {
  month: string;
  days: AttendanceDayView[];
  summary: AttendanceSummary;
}

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export interface ParsedMonth {
  year: number;
  /** 0-based, JavaScript-style month index. */
  monthIndex: number;
}

export function parseMonth(month: string): ParsedMonth | null {
  const match = MONTH_PATTERN.exec(month);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  if (year < MIN_YEAR || year > MAX_YEAR) {
    return null;
  }
  return { year, monthIndex: Number(match[2]) - 1 };
}

export function isValidDate(date: string): boolean {
  const match = DATE_PATTERN.exec(date);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (year < MIN_YEAR || year > MAX_YEAR) {
    return false;
  }
  const parsed = new Date(Date.UTC(year, monthIndex, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === monthIndex &&
    parsed.getUTCDate() === day
  );
}

/** All `YYYY-MM-DD` dates in the month, in order. Invalid months yield []. */
export function monthDates(month: string): string[] {
  const parsed = parseMonth(month);
  if (!parsed) {
    return [];
  }
  const total = new Date(
    Date.UTC(parsed.year, parsed.monthIndex + 1, 0),
  ).getUTCDate();
  const monthPart = String(parsed.monthIndex + 1).padStart(2, '0');
  return Array.from(
    { length: total },
    (_, index) =>
      `${parsed.year}-${monthPart}-${String(index + 1).padStart(2, '0')}`,
  );
}

/** 0 = Sunday … 6 = Saturday, evaluated in UTC to avoid server-timezone drift. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function isWeekend(date: string): boolean {
  const weekday = weekdayOf(date);
  return weekday === 0 || weekday === 6;
}

export function defaultStatus(date: string): AttendanceStatus {
  return isWeekend(date) ? 'holiday' : 'home';
}

export function summarize(
  days: ReadonlyArray<Pick<AttendanceDayView, 'status'>>,
): AttendanceSummary {
  let officeDays = 0;
  let homeDays = 0;
  let holidayDays = 0;
  let leaveFullDays = 0;
  let leaveHalfDays = 0;
  let leaveHalfOfficeDays = 0;
  let leaveHalfHomeDays = 0;

  for (const { status } of days) {
    switch (status) {
      case 'office':
        officeDays += 1;
        break;
      case 'home':
        homeDays += 1;
        break;
      case 'holiday':
        holidayDays += 1;
        break;
      case 'leave_full':
        leaveFullDays += 1;
        break;
      case 'leave_half_office':
        leaveHalfDays += 1;
        leaveHalfOfficeDays += 1;
        break;
      case 'leave_half_home':
        leaveHalfDays += 1;
        leaveHalfHomeDays += 1;
        break;
    }
  }

  const workDays = officeDays + homeDays + leaveHalfDays * 0.5;
  const officeEquivalentDays = officeDays + leaveHalfOfficeDays * 0.5;

  return {
    totalDays: days.length,
    workDays,
    officeDays,
    officeEquivalentDays,
    homeDays,
    holidayDays,
    leaveFullDays,
    leaveHalfDays,
    leaveHalfOfficeDays,
    leaveHalfHomeDays,
    ratio: workDays > 0 ? officeEquivalentDays / workDays : null,
  };
}