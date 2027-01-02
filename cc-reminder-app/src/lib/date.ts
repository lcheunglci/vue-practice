const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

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

function buildDateKey(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || year < 1000 || year > 9999) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;

  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidDateKey(key) ? key : null;
}

function expandYear(value: string): number {
  const year = Number(value);
  if (value.length !== 2) return year;
  return year >= 70 ? 1900 + year : 2000 + year;
}

/**
 * Parse common CSV date text into a local YYYY-MM-DD date key.
 * Supports YYYY-MM-DD, YYYY/MM/DD, compact YYYYMMDD, month-first and day-first
 * numeric dates (month-first when ambiguous), and month-name formats such as
 * "Jan 5, 2026" and "5-Jan-2026". Returns null for invalid or impossible dates.
 */
export function parseDateText(value: string): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (isValidDateKey(text)) return text;

  const yearFirst = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(text);
  if (yearFirst) {
    return buildDateKey(Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3]));
  }

  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (compact) {
    return buildDateKey(Number(compact[1]), Number(compact[2]), Number(compact[3]));
  }

  const numeric = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(text);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    const year = expandYear(numeric[3]!);
    const month = first > 12 && second <= 12 ? second : first;
    const day = first > 12 && second <= 12 ? first : second;
    return buildDateKey(year, month, day);
  }

  const monthFirst = /^([A-Za-z]{3,9})\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?,?[\s-]+(\d{4})$/.exec(
    text,
  );
  if (monthFirst) {
    const month = MONTH_NAMES[monthFirst[1]!.toLowerCase()];
    return month ? buildDateKey(Number(monthFirst[3]), month, Number(monthFirst[2])) : null;
  }

  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/.exec(text);
  if (dayFirst) {
    const month = MONTH_NAMES[dayFirst[2]!.toLowerCase()];
    return month ? buildDateKey(Number(dayFirst[3]), month, Number(dayFirst[1])) : null;
  }

  return null;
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
