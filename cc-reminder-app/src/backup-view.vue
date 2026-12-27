<script setup lang="ts">
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { parseBackup, serializeBackup, type BackupFile } from './lib/backup';
import { toDateKey } from './lib/date';
import { useBudgetStore } from './stores/budget';
import { useReminderStore } from './stores/reminder';

const MAX_BACKUP_SIZE_BYTES = 5 * 1024 * 1024;

const reminderStore = useReminderStore();
const budgetStore = useBudgetStore();
const { reminders } = storeToRefs(reminderStore);
const { transactions } = storeToRefs(budgetStore);

const selectedFiles = ref<File | File[] | null>(null);
const isImporting = ref(false);
const importError = ref('');
const statusMessage = ref('');
const pendingBackup = ref<BackupFile | null>(null);
const showReplaceDialog = ref(false);

const reminderCountLabel = computed(
  () => `${reminders.value.length} reminder${reminders.value.length === 1 ? '' : 's'}`,
);
const transactionCountLabel = computed(
  () => `${transactions.value.length} transaction${transactions.value.length === 1 ? '' : 's'}`,
);

const resetFileInput = () => {
  selectedFiles.value = null;
};

const exportBackup = () => {
  importError.value = '';
  const json = serializeBackup(reminders.value, transactions.value);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cc-reminder-budget-backup-${toDateKey(new Date())}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  statusMessage.value = `Exported ${reminderCountLabel.value} and ${transactionCountLabel.value}.`;
};

const loadBackupFile = (file: File) => {
  importError.value = '';
  statusMessage.value = '';

  if (!file.name.toLowerCase().endsWith('.json')) {
    importError.value = `"${file.name}" is not a JSON file. Please choose a file ending in .json.`;
    resetFileInput();
    return;
  }

  if (file.size > MAX_BACKUP_SIZE_BYTES) {
    const sizeInMb = (file.size / (1024 * 1024)).toFixed(1);
    importError.value = `"${file.name}" is too large (${sizeInMb} MB). Maximum backup size is 5 MB.`;
    resetFileInput();
    return;
  }

  isImporting.value = true;
  const reader = new FileReader();

  reader.onload = (event) => {
    isImporting.value = false;
    resetFileInput();

    const result = parseBackup(String(event.target?.result ?? ''));
    if (!result.backup) {
      importError.value = result.errors.join(' ') || 'Backup file is invalid.';
      return;
    }

    pendingBackup.value = result.backup;
    showReplaceDialog.value = true;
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
    loadBackupFile(file);
  }
};

const cancelImport = () => {
  pendingBackup.value = null;
  showReplaceDialog.value = false;
};

const confirmImport = () => {
  const backup = pendingBackup.value;
  if (!backup) return;

  reminderStore.replaceReminders(backup.reminders);
  budgetStore.replaceTransactions(backup.transactions);

  const restoredReminders = `${backup.reminders.length} reminder${backup.reminders.length === 1 ? '' : 's'}`;
  const restoredTransactions = `${backup.transactions.length} transaction${backup.transactions.length === 1 ? '' : 's'}`;
  statusMessage.value = `Restored ${restoredReminders} and ${restoredTransactions} from backup.`;
  importError.value = '';
  pendingBackup.value = null;
  showReplaceDialog.value = false;
};
</script>

<template>
  <v-container class="mt-6">
    <v-card class="mb-6">
      <v-card-title tag="h2" class="text-h5">Backup &amp; Restore</v-card-title>
      <v-card-text>
        <p class="text-body-2 text-medium-emphasis mb-4">
          Export reminders and budget transactions into one JSON file, or restore them from a
          previous backup.
        </p>

        <v-card variant="outlined" class="pa-4">
          <h3 class="text-h6 mb-2">Current data</h3>
          <p class="text-body-1 mb-1">{{ reminderCountLabel }}</p>
          <p class="text-body-2 text-medium-emphasis">{{ transactionCountLabel }}</p>
        </v-card>

        <div class="mt-4">
          <v-btn color="primary" @click="exportBackup">
            <v-icon start aria-hidden="true">$download</v-icon>
            Export backup
          </v-btn>
        </div>

        <v-divider class="my-6" />

        <v-file-input
          v-model="selectedFiles"
          label="Import backup file"
          accept=".json,application/json"
          prepend-inner-icon="$upload"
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
          <span class="text-body-2">Reading backup file...</span>
        </div>

        <p class="text-body-2 text-medium-emphasis mt-2">
          Backups use JSON version 1 and can be imported on another device. Maximum size 5 MB.
        </p>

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
          v-if="statusMessage"
          type="success"
          variant="tonal"
          class="mt-4"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {{ statusMessage }}
        </v-alert>
      </v-card-text>
    </v-card>

    <v-dialog v-model="showReplaceDialog" max-width="520" persistent>
      <v-card aria-labelledby="replace-backup-dialog-title">
        <v-card-title id="replace-backup-dialog-title" tag="h2" class="text-h5">
          Replace current data?
        </v-card-title>
        <v-card-text>
          This backup contains
          {{ pendingBackup?.reminders.length ?? 0 }} reminder{{
            (pendingBackup?.reminders.length ?? 0) === 1 ? '' : 's'
          }}
          and {{ pendingBackup?.transactions.length ?? 0 }} transaction{{
            (pendingBackup?.transactions.length ?? 0) === 1 ? '' : 's'
          }}. Importing it will replace your current {{ reminderCountLabel }} and
          {{ transactionCountLabel }}. This cannot be undone.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelImport">Cancel</v-btn>
          <v-btn color="error" @click="confirmImport">Replace data</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>
