import { describe, it, expect } from 'vitest';
import {
  addDaysToDateKey,
  addMonthsToDateKey,
  isValidDateKey,
  parseDateText,
  toDateKey,
} from '../lib/date';

describe('toDateKey', () => {
  it('uses the local calendar date rather than the UTC date', () => {
    // 11:30pm local can already be the next day in UTC for negative offsets.
    expect(toDateKey(new Date(2026, 0, 15, 23, 30))).toBe('2026-01-15');
  });

  it('pads single-digit months and days', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('isValidDateKey', () => {
  it('accepts real YYYY-MM-DD calendar dates including leap days', () => {
    expect(isValidDateKey('2026-01-15')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true);
  });

  it('rejects malformed or impossible dates', () => {
    expect(isValidDateKey('2025-02-29')).toBe(false);
    expect(isValidDateKey('2026-02-31')).toBe(false);
    expect(isValidDateKey('2026-1-5')).toBe(false);
    expect(isValidDateKey('not-a-date')).toBe(false);
    expect(isValidDateKey(20260115)).toBe(false);
  });
});

describe('parseDateText', () => {
  it('normalizes common numeric bank date formats to YYYY-MM-DD', () => {
    expect(parseDateText('2026-01-15')).toBe('2026-01-15');
    expect(parseDateText('2026/1/5')).toBe('2026-01-05');
    expect(parseDateText('2026.02.03')).toBe('2026-02-03');
    expect(parseDateText('20260207')).toBe('2026-02-07');
    expect(parseDateText('1/5/2026')).toBe('2026-01-05');
    expect(parseDateText('01/15/2026')).toBe('2026-01-15');
    expect(parseDateText('25/12/2026')).toBe('2026-12-25');
    expect(parseDateText('3/4/26')).toBe('2026-03-04');
  });

  it('supports month-name formats with commas and hyphens', () => {
    expect(parseDateText('Jan 5, 2026')).toBe('2026-01-05');
    expect(parseDateText('September 15 2026')).toBe('2026-09-15');
    expect(parseDateText('5 Jan 2026')).toBe('2026-01-05');
    expect(parseDateText('06-Jan-2026')).toBe('2026-01-06');
  });

  it('rejects invalid and impossible dates', () => {
    expect(parseDateText('02/31/2026')).toBeNull();
    expect(parseDateText('2025-02-29')).toBeNull();
    expect(parseDateText('not-a-date')).toBeNull();
    expect(parseDateText('')).toBeNull();
  });
});

describe('addDaysToDateKey', () => {
  it('adds days across month, year, and leap-day boundaries', () => {
    expect(addDaysToDateKey('2026-01-30', 3)).toBe('2026-02-02');
    expect(addDaysToDateKey('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysToDateKey('2024-02-28', 1)).toBe('2024-02-29');
  });
});

describe('addMonthsToDateKey', () => {
  it('adds calendar months across year boundaries', () => {
    expect(addMonthsToDateKey('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonthsToDateKey('2026-01-15', 12)).toBe('2027-01-15');
  });

  it('clamps month-end dates to the last day of the target month', () => {
    expect(addMonthsToDateKey('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsToDateKey('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsToDateKey('2026-03-31', 1)).toBe('2026-04-30');
  });
});
