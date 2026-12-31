import { describe, it, expect } from 'vitest';
import { addDaysToDateKey, addMonthsToDateKey, isValidDateKey, toDateKey } from '../lib/date';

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
