const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Format a Date as a local YYYY-MM-DD calendar date. */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Whether a value is a real calendar date in YYYY-MM-DD format. */
export function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_REGEX.test(value)) return false;

  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }

  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Add calendar days to a valid YYYY-MM-DD date key using local calendar math. */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year!, month! - 1, day!);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/**
 * Add calendar months to a valid YYYY-MM-DD date key using local calendar
 * math. If the target month is shorter, clamp to its last day (for example,
 * January 31 plus one month becomes February 28 or 29).
 */
export function addMonthsToDateKey(dateKey: string, months: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const targetMonthIndex = month! - 1 + months;
  const targetYear = year! + Math.floor(targetMonthIndex / 12);
  const normalizedMonthIndex = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfMonth = new Date(targetYear, normalizedMonthIndex + 1, 0).getDate();
  const targetDay = Math.min(day!, lastDayOfMonth);
  return toDateKey(new Date(targetYear, normalizedMonthIndex, targetDay));
}
