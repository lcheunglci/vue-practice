<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { storeToRefs } from 'pinia';
import SpendingChart from './components/SpendingChart.vue';
import { parseAmountText, parseCSV, transactionsToCSV, UNCATEGORIZED_CATEGORY } from './lib/csv';
import { isValidDateKey, toDateKey } from './lib/date';
import { formatCurrency } from './lib/format';
import type { Transaction } from './types';
import { useBudgetStore, type CsvImportMode } from './stores/budget';

// Budget store (persisted to localStorage via pinia-plugin-persistedstate)
const budgetStore = useBudgetStore();
const {
  transactions: csvData,
  csvErrors,
  csvError,
  descriptionFilter,
  categoryFilter,
  startDateFilter,
  endDateFilter,
  filteredTransactions,
  availableCategories,
  hasActiveFilters,
  totalSpending,
  categoryCount,
  spendingEntries,
} = storeToRefs(budgetStore);

interface ImportPreview {
  fileName: string;
  data: Transaction[];
  errors: string[];
  warnings: string[];
}

const PREVIEW_ROW_LIMIT = 5;

const showClearDialog = ref(false);
const showLoadSampleDialog = ref(false);
const isImporting = ref(false);
const importError = ref('');
const importStatus = ref('');
const selectedFiles = ref<File | File[] | null>(null);
const importPreview = ref<ImportPreview | null>(null);
const showReplaceImportDialog = ref(false);
const previewTransactions = computed(
  () => importPreview.value?.data.slice(0, PREVIEW_ROW_LIMIT) ?? [],
);
const previewHiddenCount = computed(() =>
  Math.max(0, (importPreview.value?.data.length ?? 0) - PREVIEW_ROW_LIMIT),
);
const previewSummary = computed(() => {
  const preview = importPreview.value;
  if (!preview) return '';
  const valid = preview.data.length;
  const invalid = preview.errors.length;
  const validLabel = `${valid} valid ${valid === 1 ? 'row' : 'rows'}`;
  if (invalid === 0) return validLabel;
  return `${validLabel}, ${invalid} invalid ${invalid === 1 ? 'row' : 'rows'}`;
});
const previewErrorSummary = computed(() => {
  const count = importPreview.value?.errors.length ?? 0;
  return count === 1
    ? '1 row was skipped during parsing'
    : `${count} rows were skipped during parsing`;
});
const previewDuplicateSummary = computed(() => {
  const count = importPreview.value?.warnings.length ?? 0;
  return count === 1
    ? '1 possible duplicate transaction found'
    : `${count} possible duplicate transactions found`;
});

const showTransactionDialog = ref(false);
const transactionDate = ref(toDateKey(new Date()));
const transactionDescription = ref('');
const transactionAmount = ref('');
const transactionCategory = ref('');
const transactionFormError = ref('');
const editingTransaction = ref<Transaction | null>(null);
const deletingTransaction = ref<Transaction | null>(null);
const showDeleteTransactionDialog = ref(false);
const transactionDescriptionInput = ref<{ focus: () => void } | null>(null);
const addTransactionButton = ref<{ $el: HTMLElement } | null>(null);

const isEditingTransaction = computed(() => editingTransaction.value !== null);
const deletingTransactionSummary = computed(() => {
  const transaction = deletingTransaction.value;
  if (!transaction) return '';
  const description = transaction.description.trim() || 'Untitled transaction';
  return `"${description}" (${formatCurrency(transaction.amount)} on ${transaction.date})`;
});

const MAX_CSV_SIZE_BYTES = 5 * 1024 * 1024;

// Sample CSV data for demonstration
const sampleData = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities
2026-01-10,Entertainment,45.00,Entertainment
2026-01-15,Groceries,180.00,Food
2026-01-20,Medical,120.75,Health
2026-01-25,Bill Payment,350.00,Finance
2026-01-30,Groceries,120.00,Food
2026-02-05,Utilities,92.50,Utilities
2026-02-10,Dining Out,75.25,Dining
2026-02-15,Entertainment,60.00,Entertainment
2026-02-20,Groceries,200.00,Food
2026-02-25,Medical,80.50,Health
2026-02-28,Bill Payment,400.00,Finance
2026-03-05,Groceries,150.00,Food
2026-03-10,Entertainment,55.00,Entertainment
2026-03-15,Utilities,88.99,Utilities
2026-03-20,Transportation,30.00,Transport
2026-03-25,Dining Out,85.50,Dining
2026-03-30,Groceries,175.00,Food
2026-04-01,Medical,95.75,Health
2026-04-05,Bill Payment,450.00,Finance
2026-04-10,Entertainment,40.00,Entertainment
2026-04-15,Groceries,130.00,Food
2026-04-20,Utilities,85.00,Utilities
2026-04-25,Transportation,45.00,Transport
2026-04-30,Groceries,160.00,Food
2026-05-05,Medical,110.25,Health
2026-05-10,Bill Payment,500.00,Finance
2026-05-15,Entertainment,65.00,Entertainment
2026-05-20,Groceries,140.00,Food
2026-05-25,Utilities,95.50,Utilities
2026-05-30,Groceries,185.00,Food
2026-06-04,Medical,105.75,Health
2026-06-09,Bill Payment,550.00,Finance
2026-06-14,Entertainment,70.00,Entertainment
2026-06-19,Groceries,155.00,Food
2026-06-24,Utilities,98.50,Utilities
2026-06-29,Groceries,165.00,Food
2026-07-04,Medical,115.25,Health
2026-07-09,Bill Payment,600.00,Finance
2026-07-14,Entertainment,80.00,Entertainment
2026-07-19,Groceries,170.00,Food
2026-07-24,Utilities,102.50,Utilities
2026-07-29,Groceries,190.00,Food
2026-08-03,Medical,125.75,Health
2026-08-08,Bill Payment,650.00,Finance
2026-08-13,Entertainment,90.00,Entertainment
2026-08-18,Groceries,175.00,Food
2026-08-23,Utilities,105.50,Utilities
2026-08-28,Groceries,180.00,Food
2026-09-02,Medical,135.25,Health
2026-09-07,Bill Payment,700.00,Finance
2026-09-12,Entertainment,100.00,Entertainment
2026-09-17,Groceries,185.00,Food
2026-09-22,Utilities,110.50,Utilities
2026-09-27,Groceries,195.00,Food
2026-10-02,Medical,145.75,Health
2026-10-07,Bill Payment,750.00,Finance
2026-10-12,Entertainment,110.00,Entertainment
2026-10-17,Groceries,205.00,Food
2026-10-22,Utilities,115.50,Utilities
2026-10-27,Groceries,210.00,Food
2026-11-01,Medical,155.25,Health
2026-11-06,Bill Payment,800.00,Finance
2026-11-11,Entertainment,120.00,Entertainment
2026-11-16,Groceries,215.00,Food
2026-11-21,Utilities,120.50,Utilities
2026-11-26,Groceries,220.00,Food
2026-12-01,Medical,165.75,Health
2026-12-06,Bill Payment,850.00,Finance
2026-12-11,Entertainment,130.00,Entertainment
2026-12-16,Groceries,225.00,Food
2026-12-21,Utilities,125.50,Utilities
2026-12-26,Groceries,230.00,Food
2026-12-31,Medical,175.25,Health
2026-12-31,Bill Payment,900.00,Finance
2026-12-31,Entertainment,140.00,Entertainment
2026-12-31,Groceries,235.00,Food
2026-12-31,Utilities,130.50,Utilities
2026-12-31,Transportation,50.00,Transport
2026-12-31,Dining Out,95.75,Dining
2026-12-31,Other,75.00,Other
`;

// Methods
const resetFileInput = () => {
  selectedFiles.value = null;
};

const cancelImportPreview = () => {
  importPreview.value = null;
  showReplaceImportDialog.value = false;
};

const applySampleData = () => {
  const replacing = csvData.value.length > 0;
  importError.value = '';
  cancelImportPreview();
  budgetStore.loadFromText(sampleData);

  const count = csvData.value.length;
  const sampleLabel = `Loaded ${count} sample transaction${count === 1 ? '' : 's'}`;
  importStatus.value = replacing
    ? `${sampleLabel}, replacing the previous statement.`
    : `${sampleLabel}.`;
  showLoadSampleDialog.value = false;
};

const loadSampleData = () => {
  // Replacing a non-empty statement discards data, so require confirmation.
  if (csvData.value.length > 0) {
    showLoadSampleDialog.value = true;
    return;
  }
  applySampleData();
};

const cancelLoadSampleData = () => {
  showLoadSampleDialog.value = false;
};

const loadCSVFile = (file: File) => {
  importError.value = '';
  importStatus.value = '';
  cancelImportPreview();

  if (!file.name.toLowerCase().endsWith('.csv')) {
    importError.value = `"${file.name}" is not a CSV file. Please choose a file ending in .csv.`;
    resetFileInput();
    return;
  }

  if (file.size > MAX_CSV_SIZE_BYTES) {
    const sizeInMb = (file.size / (1024 * 1024)).toFixed(1);
    importError.value = `"${file.name}" is too large (${sizeInMb} MB). Maximum CSV size is 5 MB.`;
    resetFileInput();
    return;
  }

  isImporting.value = true;
  const reader = new FileReader();

  reader.onload = (event) => {
    const { data, errors, warnings } = parseCSV(String(event.target?.result ?? ''), {
      existingTransactions: csvData.value,
    });
    isImporting.value = false;
    resetFileInput();
    importPreview.value = { fileName: file.name, data, errors, warnings };
  };

  reader.onerror = () => {
    importError.value = `Could not read "${file.name}". Please try again.`;
    isImporting.value = false;
    resetFileInput();
  };

  reader.onabort = () => {
    importError.value = `Reading "${file.name}" was cancelled.`;
    isImporting.value = false;
    resetFileInput();
  };

  reader.readAsText(file);
};

const onFileUpload = (files: File | File[] | null) => {
  const file = Array.isArray(files) ? files[0] : files;
  if (file) {
    loadCSVFile(file);
  }
};

const downloadCSV = () => {
  if (csvData.value.length === 0) return;
  const csv = transactionsToCSV(csvData.value);

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'budget.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const clearStatement = () => {
  budgetStore.clear();
  importError.value = '';
  importStatus.value = '';
  cancelImportPreview();
  showClearDialog.value = false;
};

const buildImportStatus = (preview: ImportPreview, mode: CsvImportMode) => {
  const count = preview.data.length;
  const rowsLabel = `${count} transaction${count === 1 ? '' : 's'}`;
  const skipped = preview.errors.length;
  const skippedLabel = skipped > 0 ? ` (${skipped} row${skipped === 1 ? '' : 's'} skipped)` : '';

  if (mode === 'append') {
    return `Imported ${rowsLabel} from "${preview.fileName}" into the statement${skippedLabel}.`;
  }

  return `Imported ${rowsLabel} from "${preview.fileName}", replacing the previous statement${skippedLabel}.`;
};

const commitImportPreview = (mode: CsvImportMode) => {
  const preview = importPreview.value;
  if (!preview || preview.data.length === 0) return;

  budgetStore.importParsed(
    { data: preview.data, errors: preview.errors, warnings: preview.warnings },
    mode,
  );
  importStatus.value = buildImportStatus(preview, mode);
  importError.value = '';
  importPreview.value = null;
  showReplaceImportDialog.value = false;
};

const appendImportPreview = () => {
  commitImportPreview('append');
};

const replaceImportPreview = () => {
  const preview = importPreview.value;
  if (!preview || preview.data.length === 0) return;

  // Replacing a non-empty statement discards data, so require confirmation.
  if (csvData.value.length > 0) {
    showReplaceImportDialog.value = true;
    return;
  }

  commitImportPreview('replace');
};

const confirmReplaceImport = () => {
  commitImportPreview('replace');
};

const focusTransactionDescription = async () => {
  await nextTick();
  if (showTransactionDialog.value) {
    transactionDescriptionInput.value?.focus();
  }
};

const focusAddTransactionButton = async () => {
  await nextTick();
  if (!showTransactionDialog.value) {
    const button = addTransactionButton.value?.$el;
    if (button instanceof HTMLElement) {
      button.focus();
    }
  }
};

const openTransactionModal = () => {
  editingTransaction.value = null;
  transactionDate.value = toDateKey(new Date());
  transactionDescription.value = '';
  transactionAmount.value = '';
  transactionCategory.value = '';
  transactionFormError.value = '';
  showTransactionDialog.value = true;
  void focusTransactionDescription();
};

const openEditTransactionModal = (transaction: Transaction) => {
  editingTransaction.value = transaction;
  transactionDate.value = transaction.date;
  transactionDescription.value = transaction.description;
  transactionAmount.value = String(transaction.amount);
  transactionCategory.value = transaction.category;
  transactionFormError.value = '';
  showTransactionDialog.value = true;
  void focusTransactionDescription();
};

const closeTransactionModal = () => {
  showTransactionDialog.value = false;
  editingTransaction.value = null;
  void focusAddTransactionButton();
};

const openDeleteTransactionDialog = (transaction: Transaction) => {
  deletingTransaction.value = transaction;
  showDeleteTransactionDialog.value = true;
};

const cancelDeleteTransaction = () => {
  showDeleteTransactionDialog.value = false;
  deletingTransaction.value = null;
};

const confirmDeleteTransaction = () => {
  const transaction = deletingTransaction.value;
  if (!transaction) return;

  budgetStore.deleteTransaction(transaction);
  showDeleteTransactionDialog.value = false;
  deletingTransaction.value = null;
};

const saveTransaction = () => {
  const description = transactionDescription.value.trim();

  if (!description) {
    transactionFormError.value = 'Please enter a transaction description.';
    return;
  }

  if (!isValidDateKey(transactionDate.value)) {
    transactionFormError.value = 'Please select a valid transaction date.';
    return;
  }

  const amount = parseAmountText(transactionAmount.value);
  if (amount === null) {
    transactionFormError.value = 'Please enter a valid amount (for example, 12.50).';
    return;
  }

  const payload: Transaction = {
    date: transactionDate.value,
    description,
    amount,
    category: transactionCategory.value.trim(),
  };

  try {
    if (editingTransaction.value) {
      const updated = budgetStore.updateTransaction(editingTransaction.value, payload);
      if (!updated) {
        transactionFormError.value = 'This transaction is no longer available.';
        return;
      }
    } else {
      budgetStore.addTransaction(payload);
    }
  } catch {
    transactionFormError.value = `Could not ${isEditingTransaction.value ? 'update' : 'add'} this transaction. Please try again.`;
    return;
  }

  closeTransactionModal();
};

const handleTransactionDialogKeyDown = (event: KeyboardEvent) => {
  if (
    !showTransactionDialog.value ||
    event.key !== 'Enter' ||
    event.isComposing ||
    event.defaultPrevented
  ) {
    return;
  }

  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.closest('button, a, textarea, [contenteditable="true"]')
  ) {
    return;
  }

  event.preventDefault();
  saveTransaction();
};
</script>

<template>
  <v-container class="mt-6">
    <v-card class="mb-6">
      <v-card-title class="d-flex align-center flex-wrap ga-2">
        <h2 class="text-h5">Budget Overview</h2>
        <v-spacer />
        <v-btn
          ref="addTransactionButton"
          color="primary"
          aria-label="Add transaction"
          @click="openTransactionModal"
        >
          <v-icon start aria-hidden="true">$plus</v-icon>
          Add transaction
        </v-btn>
      </v-card-title>
      <v-card-text>
        <div class="d-flex justify-space-around flex-wrap">
          <v-card class="mb-4 pa-4" width="200">
            <h3 class="text-h6 font-weight-light mb-2">Total Spending</h3>
            <p class="text-h4 font-weight-bold text-primary">{{ formatCurrency(totalSpending) }}</p>
          </v-card>

          <v-card class="mb-4 pa-4" width="200">
            <h3 class="text-h6 font-weight-light mb-2">Categories</h3>
            <p class="text-h4 font-weight-bold text-success">
              {{ categoryCount }}
            </p>
          </v-card>

          <v-card class="mb-4 pa-4" width="200">
            <h3 class="text-h6 font-weight-light mb-2">Transactions</h3>
            <p class="text-h4 font-weight-bold text-info">
              {{ filteredTransactions.length }}
            </p>
          </v-card>
        </div>

        <v-card v-if="csvData.length === 0" variant="outlined" class="mt-6 pa-4 text-center">
          <h3 class="text-h6 mb-2">No statement loaded</h3>
          <p class="text-body-2 text-medium-emphasis mb-4">
            Upload a CSV below, add a transaction manually, or try the sample data.
          </p>
          <v-btn color="secondary" @click="loadSampleData">
            <v-icon start aria-hidden="true">$fileDocumentOutline</v-icon>
            Load sample data
          </v-btn>
        </v-card>

        <template v-else>
          <v-card variant="outlined" class="mt-6">
            <v-card-title tag="h2" class="text-h5">Filter Transactions</v-card-title>
            <v-card-text>
              <v-row dense>
                <v-col cols="12" md="4">
                  <v-text-field
                    v-model="descriptionFilter"
                    label="Search descriptions"
                    clearable
                    hide-details
                  />
                </v-col>
                <v-col cols="12" sm="6" md="3">
                  <v-select
                    v-model="categoryFilter"
                    :items="availableCategories"
                    label="Category"
                    clearable
                    hide-details
                  />
                </v-col>
                <v-col cols="6" sm="3" md="2">
                  <v-text-field
                    v-model="startDateFilter"
                    label="From date"
                    type="date"
                    clearable
                    hide-details
                  />
                </v-col>
                <v-col cols="6" sm="3" md="2">
                  <v-text-field
                    v-model="endDateFilter"
                    label="To date"
                    type="date"
                    clearable
                    hide-details
                  />
                </v-col>
              </v-row>
              <div class="d-flex align-center flex-wrap ga-2 mt-4">
                <span class="text-body-2 text-medium-emphasis" role="status" aria-live="polite">
                  Showing {{ filteredTransactions.length }} of {{ csvData.length }} transactions
                </span>
                <v-spacer />
                <v-btn v-if="hasActiveFilters" variant="text" @click="budgetStore.resetFilters()">
                  Clear filters
                </v-btn>
              </div>
            </v-card-text>
          </v-card>

          <v-card
            v-if="filteredTransactions.length === 0"
            variant="outlined"
            class="mt-6 pa-4 text-center"
          >
            <h3 class="text-h6 mb-2">No transactions match your filters</h3>
            <p class="text-body-2 text-medium-emphasis mb-4">
              Try adjusting or clearing the active filters.
            </p>
            <v-btn color="secondary" @click="budgetStore.resetFilters()">Clear filters</v-btn>
          </v-card>

          <template v-else>
            <div class="mt-6">
              <v-card variant="outlined" class="pa-4">
                <h3 class="text-h6 mb-4 text-center">Spending Chart</h3>
                <SpendingChart :entries="spendingEntries" />
              </v-card>
            </div>

            <div class="mt-6">
              <v-card variant="outlined" class="pa-4 text-center">
                <h3 class="text-h6 mb-4">Spending by Category</h3>
                <div class="d-flex flex-wrap justify-center gap-3">
                  <v-chip
                    v-for="[category, amount] in spendingEntries"
                    :key="category"
                    color="primary"
                    variant="outlined"
                    class="ma-1"
                  >
                    {{ category }}: {{ formatCurrency(amount) }}
                  </v-chip>
                </div>
              </v-card>
            </div>
          </template>

          <v-card class="mt-6">
            <v-card-title tag="h2" class="text-h5">Spending Categories</v-card-title>
            <v-card-text v-if="filteredTransactions.length > 0">
              <v-list>
                <v-list-item v-for="[category, amount] in spendingEntries" :key="category">
                  <v-list-item-title>{{ category }}</v-list-item-title>
                  <v-list-item-subtitle>
                    {{ formatCurrency(amount) }} ({{
                      ((amount / (totalSpending || 1)) * 100).toFixed(1)
                    }}%)
                  </v-list-item-subtitle>
                </v-list-item>
              </v-list>
            </v-card-text>
            <v-card-actions>
              <v-btn color="primary" @click="downloadCSV()">Download CSV</v-btn>
              <v-btn color="secondary" @click="loadSampleData">Load sample data</v-btn>
              <v-spacer />
              <v-btn color="error" variant="text" @click="showClearDialog = true">
                Clear statement
              </v-btn>
            </v-card-actions>
          </v-card>
        </template>

        <v-alert
          v-if="csvErrors.length > 0"
          type="warning"
          variant="tonal"
          class="mt-4"
          role="status"
          aria-live="polite"
        >
          <div class="font-weight-medium">CSV import: {{ csvError }}</div>
          <ul class="mt-2">
            <li v-for="issue in csvErrors" :key="issue">{{ issue }}</li>
          </ul>
        </v-alert>
      </v-card-text>
    </v-card>

    <v-card class="mt-6">
      <v-card-title tag="h2" class="text-h5">Upload CSV</v-card-title>
      <v-card-text>
        <v-file-input
          v-model="selectedFiles"
          label="Upload CSV file"
          accept=".csv"
          prepend-inner-icon="$fileCsv"
          :disabled="isImporting"
          @update:model-value="onFileUpload"
        />
        <div
          v-if="isImporting"
          class="d-flex align-center mt-2"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <v-progress-circular indeterminate size="20" color="primary" class="mr-2" />
          <span class="text-body-2">Reading CSV file...</span>
        </div>
        <v-alert
          v-if="importError"
          type="error"
          variant="tonal"
          class="mt-4"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
        >
          {{ importError }}
        </v-alert>
        <v-alert
          v-if="importStatus"
          type="success"
          variant="tonal"
          class="mt-4"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {{ importStatus }}
        </v-alert>
        <v-card v-if="importPreview" variant="outlined" class="mt-4">
          <v-card-title tag="h3" class="text-subtitle-1">
            Import preview: {{ importPreview.fileName }}
          </v-card-title>
          <v-card-text>
            <p class="text-body-2 mb-2" role="status" aria-live="polite">{{ previewSummary }}</p>
            <v-alert
              v-if="importPreview.errors.length > 0"
              type="warning"
              variant="tonal"
              class="mb-3"
              role="status"
              aria-live="polite"
            >
              <div class="font-weight-medium">{{ previewErrorSummary }}</div>
              <ul class="mt-2">
                <li v-for="issue in importPreview.errors" :key="issue">{{ issue }}</li>
              </ul>
            </v-alert>
            <v-alert
              v-if="importPreview.warnings.length > 0"
              type="warning"
              variant="tonal"
              class="mb-3"
              role="status"
              aria-live="polite"
            >
              <div class="font-weight-medium">{{ previewDuplicateSummary }}</div>
              <ul class="mt-2">
                <li v-for="(warning, index) in importPreview.warnings" :key="index">
                  {{ warning }}
                </li>
              </ul>
            </v-alert>
            <template v-if="importPreview.data.length > 0">
              <v-table density="compact">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Category</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, index) in previewTransactions" :key="index">
                    <td>{{ row.date }}</td>
                    <td>{{ row.description }}</td>
                    <td>{{ formatCurrency(row.amount) }}</td>
                    <td>{{ row.category || UNCATEGORIZED_CATEGORY }}</td>
                  </tr>
                </tbody>
              </v-table>
              <p v-if="previewHiddenCount > 0" class="text-body-2 text-medium-emphasis mt-2">
                Showing the first {{ PREVIEW_ROW_LIMIT }} of {{ importPreview.data.length }}
                valid rows.
              </p>
            </template>
            <p v-else class="text-body-2 text-error" role="alert">No valid rows found to import.</p>
            <div class="d-flex flex-wrap ga-2 mt-4">
              <v-btn
                color="primary"
                :disabled="importPreview.data.length === 0"
                @click="appendImportPreview"
              >
                Append to statement
              </v-btn>
              <v-btn
                color="error"
                variant="outlined"
                :disabled="importPreview.data.length === 0"
                @click="replaceImportPreview"
              >
                Replace statement
              </v-btn>
              <v-btn variant="text" @click="cancelImportPreview">Discard preview</v-btn>
            </div>
          </v-card-text>
        </v-card>
        <p class="text-body-2 text-medium-emphasis mt-2">
          Expected columns: Date, Description, Amount, Category, or common bank headers with
          Debit/Credit columns. Common date formats are accepted. Maximum size 5 MB.
        </p>
      </v-card-text>
    </v-card>

    <v-card v-if="filteredTransactions.length > 0" class="mt-6">
      <v-card-title tag="h2" class="text-h5">Spending Breakdown by Date</v-card-title>
      <v-card-text>
        <v-table density="compact">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th>Amount</th>
              <th>Category</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in filteredTransactions" :key="index">
              <td>{{ row.date }}</td>
              <td>{{ row.description }}</td>
              <td
                class="font-weight-medium"
                :class="{
                  'text-success': row.amount < 0,
                  'text-error': row.amount > 0,
                }"
              >
                {{ formatCurrency(Math.abs(row.amount)) }}
              </td>
              <td>
                <v-chip size="small">{{ row.category || UNCATEGORIZED_CATEGORY }}</v-chip>
              </td>
              <td>
                <div class="d-flex ga-1">
                  <v-btn
                    icon
                    size="small"
                    variant="text"
                    :aria-label="`Edit transaction: ${row.description}`"
                    @click="openEditTransactionModal(row)"
                  >
                    <v-icon aria-hidden="true">$pencil</v-icon>
                  </v-btn>
                  <v-btn
                    icon
                    size="small"
                    variant="text"
                    :aria-label="`Delete transaction: ${row.description}`"
                    @click="openDeleteTransactionDialog(row)"
                  >
                    <v-icon aria-hidden="true">$delete</v-icon>
                  </v-btn>
                </div>
              </td>
            </tr>
          </tbody>
        </v-table>
      </v-card-text>
    </v-card>

    <v-dialog v-model="showClearDialog" max-width="420">
      <v-card aria-labelledby="clear-statement-dialog-title">
        <v-card-title id="clear-statement-dialog-title" tag="h2" class="text-h5">
          Clear statement?
        </v-card-title>
        <v-card-text>
          This removes {{ csvData.length }} loaded transaction{{ csvData.length === 1 ? '' : 's' }}
          and their totals. This cannot be undone.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="showClearDialog = false">Cancel</v-btn>
          <v-btn color="error" @click="clearStatement">Clear</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="showTransactionDialog"
      max-width="480"
      @after-enter="focusTransactionDescription"
      @after-leave="focusAddTransactionButton"
    >
      <v-card aria-labelledby="transaction-dialog-title" @keydown="handleTransactionDialogKeyDown">
        <v-card-title id="transaction-dialog-title" tag="h2" class="text-h5">
          {{ isEditingTransaction ? 'Edit Transaction' : 'Add Transaction' }}
        </v-card-title>
        <v-card-text>
          <v-text-field
            ref="transactionDescriptionInput"
            v-model="transactionDescription"
            label="Description"
            placeholder="e.g. Coffee"
            autofocus
            class="mb-3"
          />
          <v-text-field
            v-model="transactionAmount"
            label="Amount"
            placeholder="e.g. 12.50"
            prefix="$"
            inputmode="decimal"
            class="mb-3"
          />
          <v-text-field v-model="transactionDate" label="Date" type="date" class="mb-3" />
          <v-text-field
            v-model="transactionCategory"
            label="Category"
            placeholder="e.g. Food (optional)"
          />
          <v-alert
            v-if="transactionFormError"
            type="error"
            variant="tonal"
            class="mt-3"
            role="alert"
            aria-live="assertive"
          >
            {{ transactionFormError }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeTransactionModal">Cancel</v-btn>
          <v-btn color="primary" @click="saveTransaction">
            {{ isEditingTransaction ? 'Save' : 'Add' }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="showReplaceImportDialog" max-width="460">
      <v-card aria-labelledby="replace-statement-dialog-title">
        <v-card-title id="replace-statement-dialog-title" tag="h2" class="text-h5">
          Replace statement?
        </v-card-title>
        <v-card-text>
          This replaces {{ csvData.length }} existing transaction{{
            csvData.length === 1 ? '' : 's'
          }}
          with {{ importPreview?.data.length ?? 0 }} imported transaction{{
            (importPreview?.data.length ?? 0) === 1 ? '' : 's'
          }}. This cannot be undone.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="showReplaceImportDialog = false">Cancel</v-btn>
          <v-btn color="error" @click="confirmReplaceImport">Replace</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="showDeleteTransactionDialog"
      max-width="460"
      @after-leave="deletingTransaction = null"
    >
      <v-card aria-labelledby="delete-transaction-dialog-title">
        <v-card-title id="delete-transaction-dialog-title" tag="h2" class="text-h5">
          Delete transaction?
        </v-card-title>
        <v-card-text>
          <template v-if="deletingTransaction">
            This removes {{ deletingTransactionSummary }} from the statement. This cannot be undone.
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelDeleteTransaction">Cancel</v-btn>
          <v-btn color="error" @click="confirmDeleteTransaction">Delete</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="showLoadSampleDialog" max-width="460">
      <v-card aria-labelledby="load-sample-dialog-title">
        <v-card-title id="load-sample-dialog-title" tag="h2" class="text-h5">
          Load sample data?
        </v-card-title>
        <v-card-text>
          This replaces {{ csvData.length }} existing transaction{{
            csvData.length === 1 ? '' : 's'
          }}
          with sample data. This cannot be undone.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelLoadSampleData">Cancel</v-btn>
          <v-btn color="error" @click="applySampleData">Load sample</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>
