import { describe, it, expect } from 'vitest';
import { toDateKey } from '../lib/date';

describe('toDateKey', () => {
  it('uses the local calendar date rather than the UTC date', () => {
    // 11:30pm local can already be the next day in UTC for negative offsets.
    expect(toDateKey(new Date(2026, 0, 15, 23, 30))).toBe('2026-01-15');
  });

  it('pads single-digit months and days', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
