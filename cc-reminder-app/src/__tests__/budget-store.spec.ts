import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { BUDGET_STORAGE_KEY, useBudgetStore } from '../stores/budget';
import { createTestPinia } from './helpers';

const transaction = {
  date: '2026-01-01',
  description: 'Groceries',
  amount: 150.5,
  category: 'Food',
};

describe('Budget store', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('parses CSV text and derives totals', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities`);

    expect(store.transactions).toHaveLength(2);
    expect(store.csvError).toBe('');
    expect(store.spendingCategories).toEqual({ Food: 150.5, Utilities: 89.99 });
    expect(store.totalSpending).toBeCloseTo(240.49);
    expect(store.categoryCount).toBe(2);
  });

  it('keeps totals in sync with valid rows when another row is invalid', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
not-a-date,Broken,10.00,Other`);

    expect(store.csvErrors).toHaveLength(1);
    expect(store.csvErrors[0]).toContain('Invalid date');
    expect(store.csvError).toBe('1 row was skipped');
    expect(store.transactions).toHaveLength(1);
    expect(store.spendingCategories).toEqual({ Food: 150.5 });
  });

  it('reports every skipped row and summarizes the count', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
not-a-date,Broken,10.00,Other
2026-01-03,Broken amount,abc,Other
2026-01-04,Too,few`);

    expect(store.transactions).toHaveLength(1);
    expect(store.csvErrors).toHaveLength(3);
    expect(store.csvError).toBe('3 rows were skipped');
  });

  it('persists only the transaction array under the budget key', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,Food');
    store.$persist();

    const raw = localStorage.getItem(BUDGET_STORAGE_KEY);
    expect(raw).toBeTruthy();

    const parsed = JSON.parse(raw as string);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].description).toBe('Groceries');
    expect(parsed[0].amount).toBe(150.5);
  });

  it('hydrates transactions from the legacy array format', () => {
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify([transaction]));

    createTestPinia();
    const store = useBudgetStore();

    expect(store.transactions).toHaveLength(1);
    expect(store.transactions[0]!.description).toBe('Groceries');
    expect(store.spendingCategories).toEqual({ Food: 150.5 });
  });

  it('hydrates transactions from a wrapped state object', () => {
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ transactions: [transaction] }));

    createTestPinia();
    const store = useBudgetStore();

    expect(store.transactions).toHaveLength(1);
    expect(store.totalSpending).toBe(150.5);
  });

  it('drops malformed transactions during hydration', () => {
    localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify([
        transaction,
        null,
        { ...transaction, amount: undefined },
        { ...transaction, amount: '150.5' },
        { ...transaction, date: '2026-02-31' },
        { ...transaction, description: 42 },
        { ...transaction, category: null },
        'not a transaction',
      ]),
    );

    createTestPinia();
    const store = useBudgetStore();

    expect(store.transactions).toEqual([transaction]);
    expect(store.spendingCategories).toEqual({ Food: 150.5 });
    expect(store.totalSpending).toBe(150.5);
  });

  it('drops non-finite amounts and tolerates invalid wrapped state shapes', () => {
    const raw = `{"transactions":[${JSON.stringify(transaction)},{"date":"2026-01-02","description":"Huge","amount":1e999,"category":"Other"}]}`;
    localStorage.setItem(BUDGET_STORAGE_KEY, raw);

    createTestPinia();
    const store = useBudgetStore();

    expect(store.transactions).toEqual([transaction]);
    expect(store.totalSpending).toBe(150.5);
  });

  it('hydrates an empty list when the persisted budget shape is not a list', () => {
    localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ transactions: 'nope' }));

    createTestPinia();
    const store = useBudgetStore();

    expect(store.transactions).toEqual([]);
    expect(store.totalSpending).toBe(0);
  });

  it('buckets transactions without a category and keeps totals in sync', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-02,Mystery,25.00,`);

    expect(store.spendingCategories).toEqual({ Food: 150.5, Uncategorized: 25 });
    expect(store.totalSpending).toBe(175.5);
    expect(store.categoryCount).toBe(2);
  });

  it('sorts spending entries by amount descending', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,10.00,Food
2026-01-02,Utilities,100.00,Utilities
2026-01-03,Dinner,50.00,Dining`);

    expect(store.spendingEntries).toEqual([
      ['Utilities', 100],
      ['Dining', 50],
      ['Food', 10],
    ]);
    expect(store.spendingCategories).toEqual({ Food: 10, Utilities: 100, Dining: 50 });
    expect(store.categoryCount).toBe(3);
  });

  it('clears transactions and errors', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,Food');
    store.clear();

    expect(store.transactions).toHaveLength(0);
    expect(store.csvError).toBe('');
    expect(store.spendingCategories).toEqual({});
    expect(store.totalSpending).toBe(0);
  });
});
