import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { nextTick } from 'vue';
import BackupView from '../backup-view.vue';
import { BACKUP_VERSION, parseBackup } from '../lib/backup';
import { addDaysToDateKey, toDateKey } from '../lib/date';
import { useBudgetStore } from '../stores/budget';
import { useReminderStore } from '../stores/reminder';
import { createTestPinia } from './helpers';

function mountView() {
  const pinia = createTestPinia();
  const reminderStore = useReminderStore();
  const budgetStore = useBudgetStore();
  const wrapper = mount(BackupView, {
    attachTo: document.body,
    global: {
      plugins: [pinia, createVuetify()],
    },
  });

  return { wrapper, reminderStore, budgetStore };
}

function findButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('button').find((item) => item.text().includes(label));
  if (!button) {
    throw new Error(`Button not found: ${label}`);
  }
  return button;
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

function selectFile(wrapper: VueWrapper, file: File) {
  const fileInput = wrapper.findComponent({ name: 'VFileInput' });
  fileInput.vm.$emit('update:modelValue', [file]);
  return nextTick().then(() => fileInput);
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
}

function getReader(): MockFileReader {
  const reader = MockFileReader.instances[MockFileReader.instances.length - 1];
  if (!reader) {
    throw new Error('Expected a FileReader to have been created');
  }
  return reader;
}

function sampleBackupJson() {
  const today = toDateKey(new Date());
  return JSON.stringify({
    version: BACKUP_VERSION,
    exportedAt: '2026-01-01T00:00:00.000Z',
    reminders: [
      {
        id: 'backup-reminder',
        date: addDaysToDateKey(today, 1),
        description: 'Restored reminder',
        createdAt: '2026-01-01T00:00:00.000Z',
        completedAt: null,
        notifiedOn: null,
      },
    ],
    transactions: [
      {
        date: '2026-01-05',
        description: 'Restored transaction',
        amount: 12.5,
        category: 'Food',
      },
    ],
  });
}

async function loadBackupFile(wrapper: VueWrapper, text: string) {
  const file = new File([text], 'backup.json', { type: 'application/json' });
  const fileInput = await selectFile(wrapper, file);
  getReader().finishLoad(text);
  await nextTick();
  return fileInput;
}

describe('BackupView', () => {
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

  it('shows current reminder and transaction counts', async () => {
    const { wrapper, reminderStore, budgetStore } = mountView();
    reminderStore.addReminder('Pay card', toDateKey(new Date()));
    budgetStore.loadFromText('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
    await nextTick();

    expect(wrapper.text()).toContain('1 reminder');
    expect(wrapper.text()).toContain('1 transaction');

    wrapper.unmount();
  });

  it('exports both stores as a versioned JSON backup file', async () => {
    const { wrapper, reminderStore, budgetStore } = mountView();
    reminderStore.addReminder('Pay card', toDateKey(new Date()));
    budgetStore.loadFromText('Date,Description,Amount,Category\n2026-01-01,Coffee,4.50,Food');
    await nextTick();

    const originalURL = globalThis.URL;
    let capturedBlob: Blob | null = null;
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return 'blob:backup-json';
    });
    const revokeObjectURL = vi.fn();
    let downloadedName = '';
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedName = this.download;
    });
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    try {
      await findButton(wrapper, 'Export backup').trigger('click');

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(capturedBlob).toBeInstanceOf(Blob);
      expect(downloadedName).toMatch(/^cc-reminder-budget-backup-\d{4}-\d{2}-\d{2}\.json$/);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:backup-json');
      expect(document.body.querySelector('a[download]')).toBeNull();

      const result = parseBackup(await capturedBlob!.text());
      expect(result.errors).toEqual([]);
      expect(result.backup?.version).toBe(BACKUP_VERSION);
      expect(result.backup?.reminders.map((item) => item.description)).toEqual(['Pay card']);
      expect(result.backup?.transactions.map((item) => item.description)).toEqual(['Coffee']);
      expect(wrapper.text()).toContain('Exported 1 reminder and 1 transaction.');
    } finally {
      clickSpy.mockRestore();
      vi.stubGlobal('URL', originalURL);
    }

    wrapper.unmount();
  });

  it('asks for confirmation before replacing current data with a backup', async () => {
    const { wrapper, reminderStore, budgetStore } = mountView();
    reminderStore.addReminder('Current reminder', toDateKey(new Date()));
    budgetStore.loadFromText(
      'Date,Description,Amount,Category\n2026-01-01,Current transaction,50.00,Food',
    );
    budgetStore.descriptionFilter = 'current';
    await nextTick();

    const fileInput = await loadBackupFile(wrapper, sampleBackupJson());

    expect(wrapper.text()).not.toContain('Reading backup file...');
    expect(fileInput.props('modelValue')).toBeNull();
    await vi.waitFor(() => {
      expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(true);
    });

    // The stores remain untouched until the user confirms.
    expect(reminderStore.reminders.map((item) => item.description)).toEqual(['Current reminder']);
    expect(budgetStore.transactions.map((item) => item.description)).toEqual([
      'Current transaction',
    ]);
    expect(document.body.textContent).toContain('Replace current data?');
    expect(document.body.textContent).toContain(
      'This backup contains 1 reminder and 1 transaction',
    );

    getDialogButton('Replace data').click();
    await nextTick();
    await vi.waitFor(() => {
      expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(false);
    });

    expect(reminderStore.reminders.map((item) => item.description)).toEqual(['Restored reminder']);
    expect(budgetStore.transactions.map((item) => item.description)).toEqual([
      'Restored transaction',
    ]);
    expect(budgetStore.totalSpending).toBe(12.5);
    expect(budgetStore.hasActiveFilters).toBe(false);
    expect(wrapper.text()).toContain('Restored 1 reminder and 1 transaction from backup.');

    wrapper.unmount();
  });

  it('keeps current data when the import confirmation is cancelled', async () => {
    const { wrapper, reminderStore, budgetStore } = mountView();
    reminderStore.addReminder('Current reminder', toDateKey(new Date()));
    budgetStore.loadFromText(
      'Date,Description,Amount,Category\n2026-01-01,Current transaction,50.00,Food',
    );
    await nextTick();

    await loadBackupFile(wrapper, sampleBackupJson());
    await vi.waitFor(() => {
      expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(true);
    });

    getDialogButton('Cancel').click();
    await nextTick();
    await vi.waitFor(() => {
      expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(false);
    });

    expect(reminderStore.reminders.map((item) => item.description)).toEqual(['Current reminder']);
    expect(budgetStore.transactions.map((item) => item.description)).toEqual([
      'Current transaction',
    ]);

    wrapper.unmount();
  });

  it('rejects malformed JSON without changing current data', async () => {
    const { wrapper, reminderStore, budgetStore } = mountView();
    reminderStore.addReminder('Current reminder', toDateKey(new Date()));
    budgetStore.loadFromText('Date,Description,Amount,Category\n2026-01-01,Current,50.00,Food');
    await nextTick();

    await loadBackupFile(wrapper, '{not json');

    expect(wrapper.text()).toContain('Backup file is not valid JSON.');
    expect(reminderStore.reminders.map((item) => item.description)).toEqual(['Current reminder']);
    expect(budgetStore.transactions.map((item) => item.description)).toEqual(['Current']);
    expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(false);

    wrapper.unmount();
  });

  it('rejects backups with unsupported versions or invalid entries', async () => {
    const { wrapper, reminderStore } = mountView();

    await loadBackupFile(wrapper, JSON.stringify({ version: 99, reminders: [], transactions: [] }));
    expect(wrapper.text()).toContain('Unsupported backup version: 99. Expected version 1.');
    expect(reminderStore.reminders).toHaveLength(0);

    await loadBackupFile(
      wrapper,
      JSON.stringify({
        version: BACKUP_VERSION,
        reminders: [{ id: 'bad', date: '2026-02-31', description: 'Broken' }],
        transactions: [],
      }),
    );
    expect(wrapper.text()).toContain('Backup file contains 1 invalid reminder entry.');
    expect(reminderStore.reminders).toHaveLength(0);
    expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(false);

    wrapper.unmount();
  });

  it('rejects non-JSON files without reading them', async () => {
    const { wrapper } = mountView();
    const file = new File(['not json'], 'notes.txt', { type: 'text/plain' });

    const fileInput = await selectFile(wrapper, file);

    expect(wrapper.text()).toContain('"notes.txt" is not a JSON file.');
    expect(MockFileReader.instances).toHaveLength(0);
    expect(fileInput.props('modelValue')).toBeNull();

    wrapper.unmount();
  });

  it('shows an error when reading a backup file fails', async () => {
    const { wrapper, reminderStore } = mountView();
    reminderStore.addReminder('Current reminder', toDateKey(new Date()));
    await nextTick();

    const file = new File(['{}'], 'broken.json', { type: 'application/json' });
    const fileInput = await selectFile(wrapper, file);
    getReader().fail();
    await nextTick();

    expect(wrapper.text()).toContain('Could not read "broken.json". Please try again.');
    expect(wrapper.text()).not.toContain('Reading backup file...');
    expect(reminderStore.reminders.map((item) => item.description)).toEqual(['Current reminder']);
    expect(fileInput.props('modelValue')).toBeNull();

    wrapper.unmount();
  });
});
