import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Transaction } from '../types';
import { aggregateByCategory, parseCSV, summarizeErrors } from '../lib/csv';
import { isValidDateKey } from '../lib/date';

/** Storage key for the persisted budget statement. */
export const BUDGET_STORAGE_KEY = 'cc-budget';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeTransaction(value: unknown): Transaction | null {
  if (!isRecord(value)) return null;

  const { date, description, amount, category } = value;
  if (!isValidDateKey(date)) return null;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  if (typeof description !== 'string' || typeof category !== 'string') return null;

  return { date, description, amount, category };
}

function normalizePersistedTransactions(value: unknown): Transaction[] {
  const rows = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.transactions)
      ? value.transactions
      : [];

  return rows
    .map((row) => normalizeTransaction(row))
    .filter((row): row is Transaction => row !== null);
}

export const useBudgetStore = defineStore(
  'budget',
  () => {
    const transactions = ref<Transaction[]>([]);
    const csvErrors = ref<string[]>([]);
    const csvError = computed(() => summarizeErrors(csvErrors.value));

    // Derived from the same transaction list so the table and summary can
    // never disagree, even when some CSV rows were skipped.
    const spendingCategories = computed(() => aggregateByCategory(transactions.value));
    const totalSpending = computed(() =>
      Object.values(spendingCategories.value).reduce((sum, value) => sum + value, 0),
    );
    const categoryCount = computed(() => Object.keys(spendingCategories.value).length);
    const spendingEntries = computed(() =>
      (Object.entries(spendingCategories.value) as [string, number][]).sort(
        ([, a], [, b]) => b - a,
      ),
    );

    /**
     * Replace the current statement with the result of parsing CSV text.
     * Valid rows are kept and every skipped row is reported.
     */
    function loadFromText(text: string): void {
      const { data, errors } = parseCSV(text);
      transactions.value = data;
      csvErrors.value = errors;
    }

    function clear(): void {
      transactions.value = [];
      csvErrors.value = [];
    }

    return {
      transactions,
      csvErrors,
      csvError,
      spendingCategories,
      totalSpending,
      categoryCount,
      spendingEntries,
      loadFromText,
      clear,
    };
  },
  {
    persist: {
      key: BUDGET_STORAGE_KEY,
      // Persist only the transactions; totals are derived and errors are
      // transient. Also tolerate a wrapped `{ transactions: [...] }` shape.
      serializer: {
        serialize: (state) => JSON.stringify(state.transactions ?? []),
        deserialize: (value) => {
          const parsed: unknown = JSON.parse(value);
          return {
            transactions: normalizePersistedTransactions(parsed),
          };
        },
      },
    },
  },
);
