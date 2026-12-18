import { describe, it, expect } from 'vitest';
import { isValidDateKey, toDateKey } from '../lib/date';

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
