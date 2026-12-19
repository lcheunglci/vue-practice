import { describe, it, expect } from 'vitest';
import { formatCurrency } from '../lib/format';

const expected = (amount: number) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(amount);

describe('formatCurrency', () => {
  it('formats positive amounts as USD', () => {
    expect(formatCurrency(1234.5)).toBe(expected(1234.5));
  });

  it('formats negative amounts as USD', () => {
    expect(formatCurrency(-45)).toBe(expected(-45));
  });

  it('formats zero as USD', () => {
    expect(formatCurrency(0)).toBe(expected(0));
  });
});
