import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { nextTick } from 'vue';
import BudgetView from '../budget-view.vue';
import { formatCurrency } from '../lib/format';
import { toDateKey } from '../lib/date';
import { useBudgetStore } from '../stores/budget';
import { createTestPinia } from './helpers';

function mountView() {
  const pinia = createTestPinia();
  const store = useBudgetStore();
  const wrapper = mount(BudgetView, {
    attachTo: document.body,
    global: {
      plugins: [pinia, createVuetify()],
    },
  });

  return { wrapper, store };
}

function findButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find((item) => item.text().includes(label));
  if (!button) {
    throw new Error(`Button not found: ${label}`);
  }
  return button;
}

function findField(wrapper: VueWrapper, label: string) {
  const field = wrapper
    .findAllComponents({ name: 'VTextField' })
    .find((item) => item.props('label') === label);
  if (!field) {
    throw new Error(`Field not found: ${label}`);
  }
  return field;
}

function findSelect(wrapper: VueWrapper, label: string) {
  const select = wrapper
    .findAllComponents({ name: 'VSelect' })
    .find((item) => item.props('label') === label);
  if (!select) {
    throw new Error(`Select not found: ${label}`);
  }
  return select;
}

function getTransactionDialog(wrapper: VueWrapper) {
  const dialog = wrapper.findAllComponents({ name: 'VDialog' })[1];
  if (!dialog) {
    throw new Error('Transaction dialog not found');
  }
  return dialog;
}

function findTransactionField(wrapper: VueWrapper, label: string) {
  const field = getTransactionDialog(wrapper)
    .findAllComponents({ name: 'VTextField' })
    .find((item) => item.props('label') === label);
  if (!field) {
    throw new Error(`Transaction field not found: ${label}`);
  }
  return field;
}

function getDialogButton(label: string): HTMLButtonElement {
  const button = Array.from(document.body.querySelectorAll('button')).find(
    (item) => item.textContent?.trim() === label,
  );
  if (!button) {
    throw new Error(`Dialog button not found: ${label}`);
  }
  return button;
}

async function openAddTransactionDialog(wrapper: VueWrapper) {
  await wrapper.get('[aria-label="Add transaction"]').trigger('click');
  await vi.waitFor(() => {
    expect(getTransactionDialog(wrapper).props('modelValue')).toBe(true);
    expect(
      wrapper
        .findAllComponents({ name: 'VTextField' })
        .some((item) => item.props('label') === 'Description'),
    ).toBe(true);
  });
}

function findTransactionAction(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find((item) => item.attributes('aria-label') === label);
  if (!button) {
    throw new Error(`Transaction action not found: ${label}`);
  }
  return button;
}

async function openEditTransactionDialog(wrapper: VueWrapper, description: string) {
  await findTransactionAction(wrapper, `Edit transaction: ${description}`).trigger('click');
  await vi.waitFor(() => {
    expect(getTransactionDialog(wrapper).props('modelValue')).toBe(true);
  });
}

async function waitForTransactionDialogToClose(wrapper: VueWrapper) {
  await vi.waitFor(() => {
    expect(getTransactionDialog(wrapper).props('modelValue')).toBe(false);
  });
}

function pressEnter(target: EventTarget) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

const OriginalFileReader = globalThis.FileReader;

class MockFileReader {
  static instances: MockFileReader[] = [];

  onload: ((event: { target: MockFileReader }) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onabort: ((event: Event) => void) | null = null;
  result: string | null = null;
  readAsText = vi.fn();

  constructor() {
    MockFileReader.instances.push(this);
  }

  finishLoad(text: string) {
    this.result = text;
    this.onload?.({ target: this });
  }

  fail() {
    this.onerror?.(new Event('error'));
  }

  abort() {
    this.onabort?.(new Event('abort'));
  }
}

async function selectFile(wrapper: VueWrapper, file: File) {
  const fileInput = wrapper.findComponent({ name: 'VFileInput' });
  fileInput.vm.$emit('update:modelValue', [file]);
  await nextTick();
  return fileInput;
}

function getReader(): MockFileReader {
  const reader = MockFileReader.instances[MockFileReader.instances.length - 1];
  if (!reader) {
    throw new Error('Expected a FileReader to have been created');
  }
  return reader;
}

describe('BudgetView', () => {
  beforeEach(() => {
    localStorage.clear();
    MockFileReader.instances = [];
    vi.stubGlobal('FileReader', MockFileReader);
  });

  afterEach(() => {
    localStorage.clear();
    vi.stubGlobal('FileReader', OriginalFileReader);
    document.body.innerHTML = '';
  });

  it('starts empty instead of auto-loading sample data', () => {
    const { wrapper, store } = mountView();

    expect(store.transactions).toHaveLength(0);
    expect(wrapper.text()).toContain('No statement loaded');
    expect(wrapper.text()).not.toContain('Spending Chart');
    expect(wrapper.find('svg[role="img"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Spending Breakdown by Date');

    wrapper.unmount();
  });

  it('uses semantic headings and live status regions', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
    await nextTick();

    const headings = wrapper.findAll('h2').map((heading) => heading.text());
    expect(headings).toEqual(
      expect.arrayContaining([
        'Budget Overview',
        'Filter Transactions',
        'Spending Categories',
        'Upload CSV',
        'Spending Breakdown by Date',
      ]),
    );

    const filterStatus = wrapper.get('span[role="status"][aria-live="polite"]');
    expect(filterStatus.text()).toContain('Showing 1 of 1 transactions');

    wrapper.unmount();
  });

  it('loads sample data immediately when the statement is empty', async () => {
    const { wrapper, store } = mountView();

    await findButton(wrapper, 'Load sample data').trigger('click');
    await nextTick();

    expect(store.transactions.length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain('Load sample data?');
    expect(wrapper.text()).not.toContain('No statement loaded');
    expect(wrapper.text()).toContain('Spending Breakdown by Date');
    expect(wrapper.text()).toContain(`Loaded ${store.transactions.length} sample transactions.`);

    wrapper.unmount();
  });

  it('requires confirmation before loading sample data over a non-empty statement and cancels safely', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    await nextTick();
    findField(wrapper, 'Search descriptions').vm.$emit('update:modelValue', 'existing');
    await nextTick();
    expect(store.hasActiveFilters).toBe(true);

    await findButton(wrapper, 'Load sample data').trigger('click');
    await nextTick();

    expect(store.transactions.map((row) => row.description)).toEqual(['Existing']);
    expect(document.body.textContent).toContain('Load sample data?');
    expect(document.body.textContent).toContain(
      'This replaces 1 existing transaction with sample data. This cannot be undone.',
    );

    const cancelButton = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Cancel',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });
    cancelButton.click();
    await nextTick();

    expect(store.transactions.map((row) => row.description)).toEqual(['Existing']);
    expect(store.hasActiveFilters).toBe(true);
    expect(wrapper.text()).not.toContain('Loaded ');

    wrapper.unmount();
  });

  it('loads sample data after confirmation and resets filters and status', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    await nextTick();
    findField(wrapper, 'Search descriptions').vm.$emit('update:modelValue', 'existing');
    await nextTick();
    await selectFile(wrapper, new File(['not csv'], 'notes.txt', { type: 'text/plain' }));
    expect(wrapper.text()).toContain('"notes.txt" is not a CSV file.');
    expect(store.hasActiveFilters).toBe(true);

    await findButton(wrapper, 'Load sample data').trigger('click');
    await nextTick();

    const confirmButton = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Load sample',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });
    confirmButton.click();
    await nextTick();

    expect(store.transactions.length).toBeGreaterThan(1);
    expect(store.transactions.some((row) => row.description === 'Existing')).toBe(false);
    expect(store.hasActiveFilters).toBe(false);
    expect(wrapper.text()).not.toContain('"notes.txt" is not a CSV file.');
    expect(wrapper.text()).toContain(
      `Loaded ${store.transactions.length} sample transactions, replacing the previous statement.`,
    );
    expect(wrapper.text()).toContain(
      `Showing ${store.transactions.length} of ${store.transactions.length} transactions`,
    );

    wrapper.unmount();
  });

  it('downloads the current statement as a CSV file', async () => {
    const { wrapper, store } = mountView();
    const originalURL = globalThis.URL;
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:budget-csv');
    const revokeObjectURL = vi.fn();
    let downloadedName = '';
    let downloadedHref = '';
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedName = this.download;
      downloadedHref = this.href;
    });

    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    try {
      store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
      await nextTick();

      await findButton(wrapper, 'Download CSV').trigger('click');

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(createObjectURL.mock.calls[0]![0]).toBeInstanceOf(Blob);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(downloadedName).toBe('budget.csv');
      expect(downloadedHref).toBe('blob:budget-csv');
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:budget-csv');
      expect(document.body.querySelector('a[download="budget.csv"]')).toBeNull();
    } finally {
      clickSpy.mockRestore();
      vi.stubGlobal('URL', originalURL);
    }

    wrapper.unmount();
  });

  it('requires confirmation before clearing the statement', async () => {
    const { wrapper, store } = mountView();

    await findButton(wrapper, 'Load sample data').trigger('click');
    await findButton(wrapper, 'Clear statement').trigger('click');
    await nextTick();

    // Opening the dialog must not remove anything yet.
    expect(store.transactions.length).toBeGreaterThan(0);

    const confirm = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Clear',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });

    confirm.click();
    await nextTick();

    expect(store.transactions).toHaveLength(0);
    expect(wrapper.text()).toContain('No statement loaded');

    wrapper.unmount();
  });

  it('renders a spending chart matching the category totals', async () => {
    const { wrapper, store } = mountView();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,30.00,Food
2026-01-02,Power,20.00,Utilities`);
    await nextTick();

    expect(wrapper.text()).toContain('Spending Chart');

    const label = wrapper.get('svg[role="img"]').attributes('aria-label');
    for (const [category, amount] of store.spendingEntries) {
      expect(label).toContain(`${category} ${formatCurrency(amount)}`);
    }

    const legend = wrapper.get('ul[aria-label="Spending chart legend"]');
    expect(legend.text()).toContain('Food');
    expect(legend.text()).toContain('Utilities');
    expect(legend.text()).toContain('60.0%');
    expect(legend.text()).toContain('40.0%');

    wrapper.unmount();
  });

  it('formats all displayed amounts with the shared currency formatter', async () => {
    const { wrapper, store } = mountView();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Coffee,4.50,Food
2026-01-02,Refund,-2.25,Income`);
    await nextTick();

    const text = wrapper.text();
    expect(text).toContain(formatCurrency(store.totalSpending));
    expect(text).toContain(`Food: ${formatCurrency(4.5)}`);
    expect(text).toContain(`Income: ${formatCurrency(-2.25)}`);
    expect(text).toContain(`${formatCurrency(4.5)} (200.0%)`);
    expect(text).toContain(`${formatCurrency(-2.25)} (-100.0%)`);
    expect(wrapper.find('td.text-success').text()).toContain(formatCurrency(2.25));

    wrapper.unmount();
  });

  it('shows a loading state while reading a CSV and resets the input afterward', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Date,Description,Amount,Category'], 'statement.csv', {
      type: 'text/csv',
    });

    const fileInput = await selectFile(wrapper, file);

    expect(MockFileReader.instances).toHaveLength(1);
    const reader = getReader();
    expect(reader.readAsText).toHaveBeenCalledWith(file);
    expect(wrapper.text()).toContain('Reading CSV file...');
    const progressStatus = wrapper.get('[role="status"][aria-live="polite"][aria-atomic="true"]');
    expect(progressStatus.text()).toContain('Reading CSV file...');
    expect(fileInput.props('modelValue')).toEqual([file]);

    reader.finishLoad('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
    await nextTick();

    expect(wrapper.text()).not.toContain('Reading CSV file...');
    expect(wrapper.text()).toContain('Import preview: statement.csv');
    expect(wrapper.text()).toContain('1 valid row');
    expect(wrapper.text()).toContain('Coffee');
    expect(store.transactions).toHaveLength(0);
    expect(fileInput.props('modelValue')).toBeNull();

    await findButton(wrapper, 'Replace statement').trigger('click');
    await nextTick();

    expect(wrapper.text()).not.toContain('Import preview');
    expect(store.transactions).toHaveLength(1);
    expect(wrapper.text()).toContain('Coffee');
    expect(wrapper.text()).toContain(
      'Imported 1 transaction from "statement.csv", replacing the previous statement.',
    );
    expect(wrapper.get('[role="status"][aria-live="polite"][aria-atomic="true"]').text()).toContain(
      'Imported',
    );

    wrapper.unmount();
  });

  it('shows an error when reading a CSV fails', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Date,Description,Amount,Category'], 'broken.csv', {
      type: 'text/csv',
    });

    const fileInput = await selectFile(wrapper, file);
    getReader().fail();
    await nextTick();

    expect(wrapper.text()).toContain('Could not read "broken.csv". Please try again.');
    expect(wrapper.text()).not.toContain('Reading CSV file...');
    const errorAlert = wrapper.get('[role="alert"][aria-live="assertive"]');
    expect(errorAlert.text()).toContain('Could not read "broken.csv". Please try again.');
    expect(store.transactions).toHaveLength(0);
    expect(fileInput.props('modelValue')).toBeNull();

    wrapper.unmount();
  });

  it('shows a message when reading a CSV is aborted', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Date,Description,Amount,Category'], 'cancelled.csv', {
      type: 'text/csv',
    });

    const fileInput = await selectFile(wrapper, file);
    getReader().abort();
    await nextTick();

    expect(wrapper.text()).toContain('Reading "cancelled.csv" was cancelled.');
    expect(wrapper.text()).not.toContain('Reading CSV file...');
    expect(store.transactions).toHaveLength(0);
    expect(fileInput.props('modelValue')).toBeNull();

    wrapper.unmount();
  });

  it('rejects non-CSV files without reading them', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['not csv'], 'notes.txt', { type: 'text/plain' });

    const fileInput = await selectFile(wrapper, file);

    expect(wrapper.text()).toContain('"notes.txt" is not a CSV file.');
    expect(MockFileReader.instances).toHaveLength(0);
    expect(store.transactions).toHaveLength(0);
    expect(fileInput.props('modelValue')).toBeNull();

    wrapper.unmount();
  });

  it('rejects CSV files over the size limit without reading them', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['x'], 'large.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 });

    const fileInput = await selectFile(wrapper, file);

    expect(wrapper.text()).toContain('"large.csv" is too large (5.0 MB).');
    expect(MockFileReader.instances).toHaveLength(0);
    expect(store.transactions).toHaveLength(0);
    expect(fileInput.props('modelValue')).toBeNull();

    wrapper.unmount();
  });

  it('keeps CSV parse warnings separate from file-read errors', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Date,Description,Amount,Category'], 'mixed.csv', {
      type: 'text/csv',
    });

    await selectFile(wrapper, file);
    getReader().finishLoad(
      `Date,Description,Amount,Category
not-a-date,Coffee,4.50,Food
2026-01-02,Lunch,10.00,Food`,
    );
    await nextTick();

    expect(store.transactions).toHaveLength(0);
    expect(wrapper.text()).toContain('Import preview: mixed.csv');
    expect(wrapper.text()).toContain('1 valid row, 1 invalid row');
    expect(wrapper.text()).toContain('1 row was skipped during parsing');
    expect(wrapper.text()).toContain('Invalid date');
    expect(wrapper.text()).not.toContain('Could not read');

    wrapper.unmount();
  });

  it('previews valid and invalid row counts without changing the statement until committed', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Date,Description,Amount,Category'], 'preview.csv', {
      type: 'text/csv',
    });

    await selectFile(wrapper, file);
    getReader().finishLoad(`Date,Description,Amount,Category
2026-01-01,Coffee,4.50,Food
not-a-date,Broken,5.00,Food
2026-01-02,Lunch,10.00,Food`);
    await nextTick();

    expect(store.transactions).toHaveLength(0);
    expect(wrapper.text()).toContain('Import preview: preview.csv');
    expect(wrapper.text()).toContain('2 valid rows, 1 invalid row');
    expect(wrapper.text()).toContain('Line 3: Invalid date');
    expect(findButton(wrapper, 'Append to statement').exists()).toBe(true);
    expect(findButton(wrapper, 'Replace statement').exists()).toBe(true);

    await findButton(wrapper, 'Discard preview').trigger('click');
    await nextTick();

    expect(wrapper.text()).not.toContain('Import preview');
    expect(store.transactions).toHaveLength(0);

    wrapper.unmount();
  });

  it('previews and imports header aliases, bank dates, and debit/credit columns', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Transaction Date,Description,Debit,Credit,Category'], 'bank.csv', {
      type: 'text/csv',
    });

    await selectFile(wrapper, file);
    getReader().finishLoad(`Transaction Date,Description,Debit,Credit,Category
01/15/2026,Coffee,4.50,,Food
01/16/2026,Refund,,10.00,Income`);
    await nextTick();

    expect(wrapper.text()).toContain('Import preview: bank.csv');
    expect(wrapper.text()).toContain('2 valid rows');
    expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('2026-01-15');
    expect(wrapper.findAll('tbody tr')[0]!.text()).toContain(formatCurrency(4.5));
    expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('2026-01-16');
    expect(wrapper.findAll('tbody tr')[1]!.text()).toContain(formatCurrency(-10));
    expect(store.transactions).toHaveLength(0);

    await findButton(wrapper, 'Append to statement').trigger('click');
    await nextTick();

    expect(store.transactions).toEqual([
      { date: '2026-01-15', description: 'Coffee', amount: 4.5, category: 'Food' },
      { date: '2026-01-16', description: 'Refund', amount: -10, category: 'Income' },
    ]);
    expect(wrapper.text()).not.toContain('Import preview');
    expect(wrapper.text()).toContain('Imported 2 transactions from "bank.csv" into the statement.');

    wrapper.unmount();
  });

  it('warns about likely duplicate transactions before committing an import', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
    await nextTick();
    const file = new File(['Date,Description,Amount,Category'], 'duplicates.csv', {
      type: 'text/csv',
    });

    await selectFile(wrapper, file);
    getReader().finishLoad(`Date,Description,Amount,Category
2026-01-01,Coffee,4.50,Food
2026-01-02,Lunch,10.00,Food
2026-01-02,lunch,10.00,Food`);
    await nextTick();

    expect(store.transactions).toHaveLength(1);
    expect(wrapper.text()).toContain('Import preview: duplicates.csv');
    expect(wrapper.text()).toContain('2 possible duplicate transactions found');
    expect(wrapper.text()).toContain(
      'Line 2: Possible duplicate of an existing transaction (2026-01-01, "Coffee", 4.5)',
    );
    expect(wrapper.text()).toContain(
      'Line 4: Possible duplicate of line 3 in this file (2026-01-02, "lunch", 10)',
    );
    expect(findButton(wrapper, 'Append to statement').attributes('disabled')).toBeUndefined();

    await findButton(wrapper, 'Append to statement').trigger('click');
    await nextTick();

    expect(store.transactions).toHaveLength(4);
    expect(wrapper.text()).not.toContain('Import preview');

    wrapper.unmount();
  });

  it('appends imported rows to the existing statement and reports skipped rows', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    store.descriptionFilter = 'existing';
    await nextTick();

    const file = new File(['Date,Description,Amount,Category'], 'newer.csv', {
      type: 'text/csv',
    });
    await selectFile(wrapper, file);
    getReader().finishLoad(`Date,Description,Amount,Category
2026-01-02,Coffee,4.50,Food
2026-01-03,Broken,abc,Food`);
    await nextTick();

    await findButton(wrapper, 'Append to statement').trigger('click');
    await nextTick();

    expect(store.transactions).toEqual([
      { date: '2026-01-01', description: 'Existing', amount: 10, category: 'Food' },
      { date: '2026-01-02', description: 'Coffee', amount: 4.5, category: 'Food' },
    ]);
    expect(store.hasActiveFilters).toBe(false);
    expect(store.totalSpending).toBe(14.5);
    expect(store.csvError).toBe('1 row was skipped');
    expect(wrapper.text()).toContain('CSV import: 1 row was skipped');
    expect(wrapper.text()).toContain(
      'Imported 1 transaction from "newer.csv" into the statement (1 row skipped).',
    );
    expect(wrapper.text()).not.toContain('Import preview');
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);

    wrapper.unmount();
  });

  it('requires confirmation before replacing a non-empty statement', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    await nextTick();

    const file = new File(['Date,Description,Amount,Category'], 'replacement.csv', {
      type: 'text/csv',
    });
    await selectFile(wrapper, file);
    getReader().finishLoad(`Date,Description,Amount,Category
2026-02-01,Replacement,25.00,Utilities`);
    await nextTick();

    await findButton(wrapper, 'Replace statement').trigger('click');
    await nextTick();

    expect(store.transactions.map((row) => row.description)).toEqual(['Existing']);
    expect(document.body.textContent).toContain('Replace statement?');

    const cancelButton = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Cancel',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });
    cancelButton.click();
    await nextTick();

    expect(store.transactions.map((row) => row.description)).toEqual(['Existing']);
    expect(wrapper.text()).toContain('Import preview: replacement.csv');

    await findButton(wrapper, 'Replace statement').trigger('click');
    await nextTick();

    const confirmButton = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Replace',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });
    confirmButton.click();
    await nextTick();

    expect(store.transactions).toEqual([
      { date: '2026-02-01', description: 'Replacement', amount: 25, category: 'Utilities' },
    ]);
    expect(wrapper.text()).not.toContain('Import preview');
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);

    wrapper.unmount();
  });

  it('does not import a CSV that has no valid rows', async () => {
    const { wrapper, store } = mountView();
    const file = new File(['Date,Description,Amount,Category'], 'invalid.csv', {
      type: 'text/csv',
    });

    await selectFile(wrapper, file);
    getReader().finishLoad('Date,Description,Amount,Category\nnot-a-date,Broken,abc,Food');
    await nextTick();

    expect(wrapper.text()).toContain('Import preview: invalid.csv');
    expect(wrapper.text()).toContain('0 valid rows, 1 invalid row');
    expect(wrapper.text()).toContain('No valid rows found to import.');
    expect(findButton(wrapper, 'Append to statement').attributes('disabled')).toBeDefined();
    expect(findButton(wrapper, 'Replace statement').attributes('disabled')).toBeDefined();
    expect(store.transactions).toHaveLength(0);

    wrapper.unmount();
  });

  it('filters the table, totals, and chart by description, category, and date range', async () => {
    const { wrapper, store } = mountView();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Power Bill,89.99,Utilities
2026-02-10,Grocery Store,45.00,Food
2026-02-15,Mystery,25.00,
2026-03-01,Train Ticket,30.00,Transport`);
    await nextTick();

    expect(wrapper.findAll('tbody tr')).toHaveLength(5);
    expect(wrapper.text()).toContain('Showing 5 of 5 transactions');

    findField(wrapper, 'Search descriptions').vm.$emit('update:modelValue', 'groc');
    await nextTick();

    expect(store.transactions).toHaveLength(5);
    expect(store.descriptionFilter).toBe('groc');
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    expect(wrapper.text()).toContain('Showing 2 of 5 transactions');
    expect(wrapper.text()).not.toContain('Power Bill');
    expect(wrapper.text()).toContain(formatCurrency(195.5));
    expect(wrapper.text()).not.toContain(formatCurrency(340.49));

    const chartLabel = wrapper.get('svg[role="img"]').attributes('aria-label');
    expect(chartLabel).toContain('Food');
    expect(chartLabel).not.toContain('Utilities');

    findSelect(wrapper, 'Category').vm.$emit('update:modelValue', 'Food');
    findField(wrapper, 'From date').vm.$emit('update:modelValue', '2026-02-01');
    findField(wrapper, 'To date').vm.$emit('update:modelValue', '2026-02-28');
    await nextTick();

    expect(store.categoryFilter).toBe('Food');
    expect(store.startDateFilter).toBe('2026-02-01');
    expect(store.endDateFilter).toBe('2026-02-28');
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.get('tbody tr').text()).toContain('Grocery Store');
    expect(wrapper.text()).toContain(formatCurrency(45));
    expect(wrapper.text()).toContain('Showing 1 of 5 transactions');

    await findButton(wrapper, 'Clear filters').trigger('click');
    await nextTick();

    expect(store.hasActiveFilters).toBe(false);
    expect(store.transactions).toHaveLength(5);
    expect(wrapper.findAll('tbody tr')).toHaveLength(5);
    expect(wrapper.text()).toContain(formatCurrency(340.49));

    wrapper.unmount();
  });

  it('shows an empty state when no transactions match and can clear filters', async () => {
    const { wrapper, store } = mountView();

    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Power Bill,89.99,Utilities`);
    await nextTick();

    store.descriptionFilter = 'does not exist';
    await nextTick();

    expect(wrapper.text()).toContain('No transactions match your filters');
    expect(wrapper.text()).toContain('Showing 0 of 2 transactions');
    expect(wrapper.findAll('tbody tr')).toHaveLength(0);
    expect(wrapper.find('svg[role="img"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain(formatCurrency(240.49));

    await findButton(wrapper, 'Clear filters').trigger('click');
    await nextTick();

    expect(store.descriptionFilter).toBe('');
    expect(wrapper.text()).not.toContain('No transactions match your filters');
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    expect(wrapper.text()).toContain(formatCurrency(240.49));

    wrapper.unmount();
  });

  it('adds a transaction manually and updates totals and table', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Existing,10.00,Food');
    await nextTick();
    store.descriptionFilter = 'no-match';
    await nextTick();

    await openAddTransactionDialog(wrapper);
    expect(findTransactionField(wrapper, 'Date').props('modelValue')).toBe(toDateKey(new Date()));

    findTransactionField(wrapper, 'Description').vm.$emit('update:modelValue', '  Coffee  ');
    findTransactionField(wrapper, 'Amount').vm.$emit('update:modelValue', ' 12.50 ');
    findTransactionField(wrapper, 'Category').vm.$emit('update:modelValue', '  Food  ');
    findTransactionField(wrapper, 'Date').vm.$emit('update:modelValue', '2026-01-03');
    await nextTick();
    getDialogButton('Add').click();
    await nextTick();
    await waitForTransactionDialogToClose(wrapper);

    expect(store.transactions).toEqual([
      { date: '2026-01-01', description: 'Existing', amount: 10, category: 'Food' },
      { date: '2026-01-03', description: 'Coffee', amount: 12.5, category: 'Food' },
    ]);
    expect(store.hasActiveFilters).toBe(false);
    expect(store.totalSpending).toBe(22.5);
    expect(wrapper.text()).toContain('Coffee');
    expect(wrapper.text()).toContain(formatCurrency(22.5));
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);

    wrapper.unmount();
  });

  it('validates manual transaction fields', async () => {
    const { wrapper, store } = mountView();

    await openAddTransactionDialog(wrapper);
    getDialogButton('Add').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please enter a transaction description.');
    expect(store.transactions).toHaveLength(0);

    findTransactionField(wrapper, 'Description').vm.$emit('update:modelValue', 'Coffee');
    findTransactionField(wrapper, 'Amount').vm.$emit('update:modelValue', 'abc');
    await nextTick();
    getDialogButton('Add').click();
    await nextTick();

    expect(document.body.textContent).toContain(
      'Please enter a valid amount (for example, 12.50).',
    );
    expect(store.transactions).toHaveLength(0);

    findTransactionField(wrapper, 'Amount').vm.$emit('update:modelValue', '4.50');
    findTransactionField(wrapper, 'Date').vm.$emit('update:modelValue', '');
    await nextTick();
    getDialogButton('Add').click();
    await nextTick();

    expect(document.body.textContent).toContain('Please select a valid transaction date.');
    expect(store.transactions).toHaveLength(0);
    expect(getTransactionDialog(wrapper).props('modelValue')).toBe(true);

    wrapper.unmount();
  });

  it('edits a transaction from the breakdown table and updates totals', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities`);
    await nextTick();
    store.descriptionFilter = 'groceries';
    await nextTick();
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);

    await openEditTransactionDialog(wrapper, 'Groceries');
    expect(document.body.textContent).toContain('Edit Transaction');
    expect(findTransactionField(wrapper, 'Description').props('modelValue')).toBe('Groceries');
    expect(findTransactionField(wrapper, 'Amount').props('modelValue')).toBe('150.5');
    expect(findTransactionField(wrapper, 'Date').props('modelValue')).toBe('2026-01-01');
    expect(findTransactionField(wrapper, 'Category').props('modelValue')).toBe('Food');

    findTransactionField(wrapper, 'Description').vm.$emit('update:modelValue', '  Groceries Run  ');
    findTransactionField(wrapper, 'Amount').vm.$emit('update:modelValue', ' 120.25 ');
    findTransactionField(wrapper, 'Date').vm.$emit('update:modelValue', '2026-01-02');
    findTransactionField(wrapper, 'Category').vm.$emit('update:modelValue', '  Household  ');
    await nextTick();
    getDialogButton('Save').click();
    await nextTick();
    await waitForTransactionDialogToClose(wrapper);

    expect(store.transactions).toEqual([
      {
        date: '2026-01-02',
        description: 'Groceries Run',
        amount: 120.25,
        category: 'Household',
      },
      { date: '2026-01-05', description: 'Utilities', amount: 89.99, category: 'Utilities' },
    ]);
    expect(store.hasActiveFilters).toBe(false);
    expect(store.totalSpending).toBeCloseTo(210.24);
    expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    expect(wrapper.get('tbody tr').text()).toContain('Groceries Run');
    expect(wrapper.text()).toContain(formatCurrency(210.24));
    expect(wrapper.text()).not.toContain(formatCurrency(240.49));

    wrapper.unmount();
  });

  it('validates edited transaction fields without changing the transaction', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
    await nextTick();

    await openEditTransactionDialog(wrapper, 'Coffee');
    findTransactionField(wrapper, 'Amount').vm.$emit('update:modelValue', 'not-a-number');
    await nextTick();
    getDialogButton('Save').click();
    await nextTick();

    expect(document.body.textContent).toContain(
      'Please enter a valid amount (for example, 12.50).',
    );
    expect(store.transactions).toEqual([
      { date: '2026-01-01', description: 'Coffee', amount: 4.5, category: 'Food' },
    ]);
    expect(getTransactionDialog(wrapper).props('modelValue')).toBe(true);

    wrapper.unmount();
  });

  it('requires confirmation before deleting a single transaction', async () => {
    const { wrapper, store } = mountView();
    store.loadFromText(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities`);
    await nextTick();

    await findTransactionAction(wrapper, 'Delete transaction: Groceries').trigger('click');
    await nextTick();

    expect(store.transactions).toHaveLength(2);
    expect(document.body.textContent).toContain('Delete transaction?');
    expect(document.body.textContent).toContain(
      `"Groceries" (${formatCurrency(150.5)} on 2026-01-01)`,
    );

    const cancelButton = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Cancel',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });
    cancelButton.click();
    await nextTick();

    expect(store.transactions).toHaveLength(2);

    await findTransactionAction(wrapper, 'Delete transaction: Groceries').trigger('click');
    await nextTick();
    const deleteButton = await vi.waitFor(() => {
      const button = Array.from(document.body.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === 'Delete',
      );
      expect(button).toBeTruthy();
      return button as HTMLButtonElement;
    });
    deleteButton.click();
    await nextTick();

    expect(store.transactions).toEqual([
      { date: '2026-01-05', description: 'Utilities', amount: 89.99, category: 'Utilities' },
    ]);
    expect(store.totalSpending).toBe(89.99);
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.text()).not.toContain('Groceries');
    expect(wrapper.text()).toContain(formatCurrency(89.99));

    wrapper.unmount();
  });

  it('focuses the description and submits a manual uncategorized transaction with Enter', async () => {
    const { wrapper, store } = mountView();

    await openAddTransactionDialog(wrapper);
    await vi.waitFor(() => {
      const input = document.body.querySelector(
        'input[placeholder="e.g. Coffee"]',
      ) as HTMLInputElement | null;
      expect(input).not.toBeNull();
      expect(document.activeElement).toBe(input);
    });

    findTransactionField(wrapper, 'Description').vm.$emit('update:modelValue', 'Mystery');
    findTransactionField(wrapper, 'Amount').vm.$emit('update:modelValue', '5');
    await nextTick();

    const input = document.body.querySelector(
      'input[placeholder="e.g. Coffee"]',
    ) as HTMLInputElement;
    const event = pressEnter(input);
    await nextTick();

    expect(event.defaultPrevented).toBe(true);
    expect(store.transactions).toEqual([
      {
        date: toDateKey(new Date()),
        description: 'Mystery',
        amount: 5,
        category: '',
      },
    ]);
    expect(store.spendingCategories).toEqual({ Uncategorized: 5 });
    expect(wrapper.text()).toContain('Uncategorized');
    await waitForTransactionDialogToClose(wrapper);

    wrapper.unmount();
  });
});
