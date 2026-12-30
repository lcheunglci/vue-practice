import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Transaction } from '../types';
import {
  aggregateByCategory,
  parseCSV,
  summarizeErrors,
  UNCATEGORIZED_CATEGORY,
  type ParseResult,
} from '../lib/csv';
import { isValidDateKey } from '../lib/date';
import { normalizePersistedTransactions, normalizeTransaction } from '../lib/validation';

/** Storage key for the persisted budget statement. */
export const BUDGET_STORAGE_KEY = 'cc-budget';

export type CsvImportMode = 'replace' | 'append';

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

    /** Validate and normalize a manually entered or edited transaction. */
    function normalizeTransactionInput(transaction: Transaction): Transaction {
      const normalized = normalizeTransaction({
        date: transaction.date,
        description: transaction.description.trim(),
        amount: transaction.amount,
        category: transaction.category.trim(),
      });
      if (!normalized) {
        throw new Error('Invalid transaction.');
      }
      return normalized;
    }

    /** Add a single manually entered transaction to the current statement. */
    function addTransaction(transaction: Transaction): Transaction {
      const normalized = normalizeTransactionInput(transaction);
      transactions.value.push(normalized);
      // Make sure the new entry is immediately visible even if filters were active.
      resetFilters();
      return normalized;
    }

    /**
     * Update an existing transaction, matching it by its current object
     * reference since transactions have no persisted id. Resets filters so the
     * edited row remains visible and clears derived totals through reactivity.
     */
    function updateTransaction(
      original: Transaction,
      transaction: Transaction,
    ): Transaction | null {
      const index = transactions.value.indexOf(original);
      if (index === -1) return null;

      const normalized = normalizeTransactionInput(transaction);
      transactions.value = transactions.value.map((row, rowIndex) =>
        rowIndex === index ? normalized : row,
      );
      resetFilters();
      return normalized;
    }

    /**
     * Delete a single existing transaction by its current object reference.
     * Returns false when the row is no longer part of the statement.
     */
    function deleteTransaction(transaction: Transaction): boolean {
      const index = transactions.value.indexOf(transaction);
      if (index === -1) return false;

      transactions.value = transactions.value.filter((_, rowIndex) => rowIndex !== index);
      return true;
    }

    /**
     * Commit a parsed CSV import. Replace swaps the statement for the valid
     * rows; append keeps existing rows and adds the valid rows at the end.
     * Every skipped row from the import is reported.
     */
    function importParsed(result: ParseResult, mode: CsvImportMode): void {
      const incoming = normalizePersistedTransactions(result.data);
      transactions.value = mode === 'append' ? [...transactions.value, ...incoming] : incoming;
      csvErrors.value = [...result.errors];
      resetFilters();
    }

    /**
     * Replace the current statement with the result of parsing CSV text.
     * Valid rows are kept and every skipped row is reported.
     */
    function loadFromText(text: string): void {
      importParsed(parseCSV(text), 'replace');
    }

    /** Replace all transactions, e.g. when restoring a validated backup. */
    function replaceTransactions(nextTransactions: Transaction[]): void {
      transactions.value = normalizePersistedTransactions(nextTransactions);
      csvErrors.value = [];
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
      addTransaction,
      updateTransaction,
      deleteTransaction,
      importParsed,
      loadFromText,
      replaceTransactions,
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
