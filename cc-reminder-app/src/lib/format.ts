const usdFormatter = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'USD',
});

/** Format an amount as USD using the user's locale. */
export function formatCurrency(amount: number): string {
  return usdFormatter.format(amount);
}
