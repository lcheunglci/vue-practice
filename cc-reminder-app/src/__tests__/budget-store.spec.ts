import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { parseCSV, transactionsToCSV } from '../lib/csv';
import { serializeBackup } from '../lib/backup';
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

  it('adds a trimmed manual transaction and updates totals', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');

    const added = store.addTransaction({
      date: '2026-01-03',
      description: '  Coffee  ',
      amount: 4.5,
      category: '  Food  ',
    });

    expect(added).toEqual({
      date: '2026-01-03',
      description: 'Coffee',
      amount: 4.5,
      category: 'Food',
    });
    expect(store.transactions).toHaveLength(2);
    expect(store.totalSpending).toBe(14.5);
    expect(store.spendingCategories).toEqual({ Food: 14.5 });
    store.$persist();
    const persisted = JSON.parse(localStorage.getItem(BUDGET_STORAGE_KEY) as string);
    expect(persisted).toHaveLength(2);
    expect(persisted[1].description).toBe('Coffee');
  });

  it('buckets a manual transaction with no category under Uncategorized', () => {
    createTestPinia();
    const store = useBudgetStore();

    store.addTransaction({
      date: '2026-01-03',
      description: 'Mystery',
      amount: 5,
      category: '   ',
    });

    expect(store.transactions[0]!.category).toBe('');
    expect(store.spendingCategories).toEqual({ Uncategorized: 5 });
    expect(store.totalSpending).toBe(5);
  });

  it('clears active filters when adding a manual transaction', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    store.descriptionFilter = 'no-match';
    store.categoryFilter = 'Food';
    store.startDateFilter = '2026-02-01';

    store.addTransaction({
      date: '2026-01-03',
      description: 'Coffee',
      amount: 4.5,
      category: 'Food',
    });

    expect(store.hasActiveFilters).toBe(false);
    expect(store.filteredTransactions.map((row) => row.description)).toEqual([
      'Existing',
      'Coffee',
    ]);
  });

  it('rejects an invalid manual transaction without changing data', () => {
    createTestPinia();
    const store = useBudgetStore();

    expect(() =>
      store.addTransaction({
        date: '2026-02-31',
        description: 'Broken date',
        amount: 5,
        category: '',
      }),
    ).toThrow('Invalid transaction.');
    expect(() =>
      store.addTransaction({
        date: '2026-01-03',
        description: 'Broken amount',
        amount: Number.NaN,
        category: '',
      }),
    ).toThrow('Invalid transaction.');
    expect(store.transactions).toHaveLength(0);
  });

  it('updates an existing transaction, resets filters, and reflects it in persistence, CSV, and backups', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities`);
    const original = store.transactions[0]!;
    const untouched = store.transactions[1]!;
    store.descriptionFilter = 'groceries';
    store.categoryFilter = 'Food';

    const updated = store.updateTransaction(original, {
      date: '2026-01-02',
      description: '  Groceries run  ',
      amount: 120.25,
      category: '  Household  ',
    });

    expect(updated).toEqual({
      date: '2026-01-02',
      description: 'Groceries run',
      amount: 120.25,
      category: 'Household',
    });
    expect(store.transactions).toEqual([updated, untouched]);
    expect(store.hasActiveFilters).toBe(false);
    expect(store.spendingCategories).toEqual({ Household: 120.25, Utilities: 89.99 });
    expect(store.totalSpending).toBeCloseTo(210.24);

    store.$persist();
    const persisted = JSON.parse(localStorage.getItem(BUDGET_STORAGE_KEY) as string);
    expect(persisted[0]).toEqual(updated);
    expect(transactionsToCSV(store.transactions)).toContain(
      '2026-01-02,Groceries run,120.25,Household',
    );
    const backup = JSON.parse(serializeBackup([], store.transactions));
    expect(backup.transactions[0]).toEqual(updated);
  });

  it('rejects invalid updates and reports missing transactions without changing data', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,Food');
    const original = store.transactions[0]!;
    const snapshot = JSON.stringify(store.transactions);

    expect(() =>
      store.updateTransaction(original, {
        date: '2026-02-31',
        description: 'Broken date',
        amount: 10,
        category: 'Food',
      }),
    ).toThrow('Invalid transaction.');
    expect(() =>
      store.updateTransaction(original, {
        date: '2026-01-01',
        description: 'Broken amount',
        amount: Number.NaN,
        category: 'Food',
      }),
    ).toThrow('Invalid transaction.');
    expect(JSON.stringify(store.transactions)).toBe(snapshot);

    expect(
      store.updateTransaction({ ...original }, { ...original, description: 'Stale row' }),
    ).toBeNull();
    expect(store.deleteTransaction({ ...original })).toBe(false);
    expect(store.transactions).toEqual([original]);
  });

  it('deletes a single transaction by reference and leaves identical rows intact', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Coffee,4.50,Food
2026-01-01,Coffee,4.50,Food
2026-01-02,Lunch,10.00,Food`);
    const first = store.transactions[0]!;
    const second = store.transactions[1]!;
    const third = store.transactions[2]!;
    store.descriptionFilter = 'coffee';

    expect(store.filteredTransactions).toHaveLength(2);
    expect(store.deleteTransaction(store.filteredTransactions[0]!)).toBe(true);

    expect(store.transactions).toHaveLength(2);
    expect(store.transactions[0]).toEqual(second);
    expect(store.transactions[1]).toEqual(third);
    expect(store.hasActiveFilters).toBe(true);
    expect(store.filteredTransactions).toHaveLength(1);
    expect(store.totalSpending).toBeCloseTo(4.5);
    store.resetFilters();
    expect(store.totalSpending).toBeCloseTo(14.5);
    expect(store.deleteTransaction(first)).toBe(false);
    expect(store.transactions[0]).toEqual(second);

    store.$persist();
    const persisted = JSON.parse(localStorage.getItem(BUDGET_STORAGE_KEY) as string);
    expect(persisted).toHaveLength(2);
    expect(persisted.map((row: { amount: number }) => row.amount)).toEqual([4.5, 10]);
  });

  it('appends a parsed CSV import, resets filters, and reports skipped rows', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    store.descriptionFilter = 'existing';
    store.categoryFilter = 'Food';

    store.importParsed(
      parseCSV(`Date,Description,Amount,Category
2026-01-02,Coffee,4.50,Food
not-a-date,Broken,5.00,Food`),
      'append',
    );

    expect(store.transactions.map((row) => row.description)).toEqual(['Existing', 'Coffee']);
    expect(store.transactions).toHaveLength(2);
    expect(store.hasActiveFilters).toBe(false);
    expect(store.totalSpending).toBe(14.5);
    expect(store.csvErrors).toHaveLength(1);
    expect(store.csvError).toBe('1 row was skipped');
  });

  it('replaces the statement with a parsed CSV import', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');

    store.importParsed(
      parseCSV('Date,Description,Amount,Category\n2026-02-01,Replacement,25.00,Utilities'),
      'replace',
    );

    expect(store.transactions).toEqual([
      { date: '2026-02-01', description: 'Replacement', amount: 25, category: 'Utilities' },
    ]);
    expect(store.csvErrors).toEqual([]);
    expect(store.totalSpending).toBe(25);
  });

  it('replaces transactions from a backup and resets filters and errors', () => {
    createTestPinia();
    const store = useBudgetStore();
    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Old row,10.00,Food
not-a-date,Broken,5.00,Food`);
    store.descriptionFilter = 'old';
    store.categoryFilter = 'Food';

    const restored = [
      { date: '2026-02-01', description: 'Restored row', amount: 42.5, category: 'Utilities' },
    ];
    store.replaceTransactions(restored);

    expect(store.transactions).toEqual(restored);
    expect(store.csvErrors).toEqual([]);
    expect(store.csvError).toBe('');
    expect(store.hasActiveFilters).toBe(false);
    expect(store.totalSpending).toBe(42.5);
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

  describe('filters', () => {
    const statement = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Power Bill,89.99,Utilities
2026-02-10,Grocery Store,45.00,Food
2026-02-15,Mystery,25.00,
2026-03-01,Train Ticket,30.00,Transport`;

    function createStoreWithStatement() {
      createTestPinia();
      const store = useBudgetStore();
      store.loadFromText(statement);
      return store;
    }

    it('filters by an inclusive date range and derives filtered totals', () => {
      const store = createStoreWithStatement();

      store.startDateFilter = '2026-01-05';
      store.endDateFilter = '2026-02-15';

      expect(store.filteredTransactions.map((row) => row.description)).toEqual([
        'Power Bill',
        'Grocery Store',
        'Mystery',
      ]);
      expect(store.totalSpending).toBeCloseTo(159.99);
      expect(store.categoryCount).toBe(3);
      expect(store.transactions).toHaveLength(5);
      expect(store.hasActiveFilters).toBe(true);
    });

    it('filters by category, including uncategorized transactions', () => {
      const store = createStoreWithStatement();

      store.categoryFilter = 'Food';
      expect(store.filteredTransactions.map((row) => row.description)).toEqual([
        'Groceries',
        'Grocery Store',
      ]);
      expect(store.totalSpending).toBeCloseTo(195.5);
      expect(store.spendingEntries).toEqual([['Food', 195.5]]);

      store.categoryFilter = 'Uncategorized';
      expect(store.filteredTransactions.map((row) => row.description)).toEqual(['Mystery']);
      expect(store.totalSpending).toBe(25);
    });

    it('searches descriptions case-insensitively and trims the query', () => {
      const store = createStoreWithStatement();

      store.descriptionFilter = '  GROC ';

      expect(store.filteredTransactions.map((row) => row.description)).toEqual([
        'Groceries',
        'Grocery Store',
      ]);
      expect(store.hasActiveFilters).toBe(true);

      store.descriptionFilter = '   ';
      expect(store.filteredTransactions).toHaveLength(5);
      expect(store.hasActiveFilters).toBe(false);
    });

    it('combines description, category, and date filters without mutating transactions', () => {
      const store = createStoreWithStatement();
      const originalTransactions = [...store.transactions];
      const originalRaw = JSON.stringify(store.transactions);

      store.descriptionFilter = 'grocery';
      store.categoryFilter = 'Food';
      store.startDateFilter = '2026-02-01';
      store.endDateFilter = '2026-12-31';

      expect(store.filteredTransactions.map((row) => row.description)).toEqual(['Grocery Store']);
      expect(store.totalSpending).toBe(45);
      expect(store.transactions).toEqual(originalTransactions);
      expect(JSON.stringify(store.transactions)).toBe(originalRaw);
    });

    it('lists available categories sorted and ignores invalid date filters', () => {
      const store = createStoreWithStatement();

      expect(store.availableCategories).toEqual([
        'Food',
        'Transport',
        'Uncategorized',
        'Utilities',
      ]);

      store.startDateFilter = 'not-a-date';
      store.endDateFilter = '';
      expect(store.hasActiveFilters).toBe(false);
      expect(store.filteredTransactions).toHaveLength(5);
    });

    it('resets all filters and restores the full statement totals', () => {
      const store = createStoreWithStatement();

      store.descriptionFilter = 'train';
      store.categoryFilter = 'Transport';
      store.startDateFilter = '2026-03-01';
      store.endDateFilter = '2026-03-31';
      store.resetFilters();

      expect(store.descriptionFilter).toBe('');
      expect(store.categoryFilter).toBeNull();
      expect(store.startDateFilter).toBeNull();
      expect(store.endDateFilter).toBeNull();
      expect(store.hasActiveFilters).toBe(false);
      expect(store.filteredTransactions).toHaveLength(5);
      expect(store.totalSpending).toBeCloseTo(340.49);
    });

    it('resets filters when loading or clearing the statement', () => {
      const store = createStoreWithStatement();

      store.descriptionFilter = 'train';
      store.categoryFilter = 'Transport';
      store.startDateFilter = '2026-03-01';
      store.endDateFilter = '2026-03-31';
      store.loadFromText('Date,Description,Amount,Category\n2026-04-01,Snacks,5.00,Food');

      expect(store.hasActiveFilters).toBe(false);
      expect(store.filteredTransactions).toHaveLength(1);

      store.descriptionFilter = 'snacks';
      store.clear();

      expect(store.hasActiveFilters).toBe(false);
      expect(store.filteredTransactions).toEqual([]);
    });

    it('does not persist active filters alongside transactions', () => {
      const store = createStoreWithStatement();

      store.descriptionFilter = 'train';
      store.categoryFilter = 'Transport';
      store.startDateFilter = '2026-03-01';
      store.endDateFilter = '2026-03-31';
      store.$persist();

      const parsed = JSON.parse(localStorage.getItem(BUDGET_STORAGE_KEY) as string);
      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed).toHaveLength(5);
      expect(parsed[0].description).toBe('Groceries');
    });
  });
});
