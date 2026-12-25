import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Transaction } from '../types';
import { aggregateByCategory, parseCSV, summarizeErrors, UNCATEGORIZED_CATEGORY } from '../lib/csv';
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
    const descriptionFilter = ref('');
    const categoryFilter = ref<string | null>(null);
    const startDateFilter = ref<string | null>(null);
    const endDateFilter = ref<string | null>(null);
    const csvError = computed(() => summarizeErrors(csvErrors.value));

    const normalizedDescriptionFilter = computed(() =>
      descriptionFilter.value.trim().toLowerCase(),
    );
    const normalizedCategoryFilter = computed(() => {
      const category = categoryFilter.value?.trim();
      return category ? category : null;
    });
    const normalizedStartDate = computed(() =>
      isValidDateKey(startDateFilter.value) ? startDateFilter.value : null,
    );
    const normalizedEndDate = computed(() =>
      isValidDateKey(endDateFilter.value) ? endDateFilter.value : null,
    );

    const availableCategories = computed(() =>
      Array.from(
        new Set(transactions.value.map((row) => row.category.trim() || UNCATEGORIZED_CATEGORY)),
      ).sort((a, b) => a.localeCompare(b)),
    );

    const hasActiveFilters = computed(
      () =>
        normalizedDescriptionFilter.value !== '' ||
        normalizedCategoryFilter.value !== null ||
        normalizedStartDate.value !== null ||
        normalizedEndDate.value !== null,
    );

    const filteredTransactions = computed(() => {
      const query = normalizedDescriptionFilter.value;
      const category = normalizedCategoryFilter.value;
      const startDate = normalizedStartDate.value;
      const endDate = normalizedEndDate.value;

      return transactions.value.filter((row) => {
        if (query && !row.description.toLowerCase().includes(query)) return false;
        if (category && (row.category.trim() || UNCATEGORIZED_CATEGORY) !== category) {
          return false;
        }
        if (startDate && row.date < startDate) return false;
        if (endDate && row.date > endDate) return false;
        return true;
      });
    });

    // Derived from the filtered transaction list so the table, chart, and
    // summary can never disagree, even when some CSV rows were skipped.
    const spendingCategories = computed(() => aggregateByCategory(filteredTransactions.value));
    const totalSpending = computed(() =>
      Object.values(spendingCategories.value).reduce((sum, value) => sum + value, 0),
    );
    const categoryCount = computed(() => Object.keys(spendingCategories.value).length);
    const spendingEntries = computed(() =>
      (Object.entries(spendingCategories.value) as [string, number][]).sort(
        ([, a], [, b]) => b - a,
      ),
    );

    function resetFilters(): void {
      descriptionFilter.value = '';
      categoryFilter.value = null;
      startDateFilter.value = null;
      endDateFilter.value = null;
    }

    /**
     * Replace the current statement with the result of parsing CSV text.
     * Valid rows are kept and every skipped row is reported.
     */
    function loadFromText(text: string): void {
      const { data, errors } = parseCSV(text);
      transactions.value = data;
      csvErrors.value = errors;
      resetFilters();
    }

    function clear(): void {
      transactions.value = [];
      csvErrors.value = [];
      resetFilters();
    }

    return {
      transactions,
      csvErrors,
      csvError,
      descriptionFilter,
      categoryFilter,
      startDateFilter,
      endDateFilter,
      filteredTransactions,
      availableCategories,
      hasActiveFilters,
      spendingCategories,
      totalSpending,
      categoryCount,
      spendingEntries,
      resetFilters,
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
