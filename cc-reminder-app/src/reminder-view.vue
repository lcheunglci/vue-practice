<script setup lang="ts">
import { computed, nextTick, ref, onMounted, onBeforeUnmount } from 'vue';
import { storeToRefs } from 'pinia';
import type { Reminder, ReminderRecurrence } from './types';
import { useReminderStore } from './stores/reminder';
import { addDaysToDateKey, isValidDateKey, toDateKey } from './lib/date';

// State
const showReminderModal = ref(false);
const editingReminderId = ref<string | null>(null);
const selectedDateStr = ref(toDateKey(new Date()));
const reminderDescription = ref('');
const reminderRecurrence = ref<ReminderRecurrence>('none');
const formError = ref('');
const descriptionError = ref('');
const dueDateError = ref('');
const descriptionInput = ref<{ focus: () => void } | null>(null);
const addReminderButton = ref<{ $el: HTMLElement } | null>(null);
const highlightedReminderId = ref<string | null>(null);
const showSnoozeDialog = ref(false);
const snoozeReminderId = ref<string | null>(null);
const snoozeDate = ref('');
const snoozeMinDate = ref(toDateKey(new Date()));
const snoozeError = ref('');
const snoozeDateInput = ref<{ focus: () => void } | null>(null);
const showDeleteDialog = ref(false);
const deletingReminder = ref<Reminder | null>(null);
let deleteTrigger: HTMLElement | null = null;
const reminderForm = ref<{
  validate: () => Promise<{ valid: boolean }>;
  resetValidation: () => void;
} | null>(null);

const descriptionRules = [
  (value: string) => value.trim() !== '' || 'Please enter a reminder description.',
];
const dueDateRules = [(value: string) => isValidDateKey(value) || 'Please select a due date.'];

const isEditing = computed(() => editingReminderId.value !== null);
const snoozeOptions = [
  { label: 'Snooze 1 day', days: 1 },
  { label: 'Snooze 1 week', days: 7 },
] as const;
const recurrenceOptions: Array<{ title: string; value: ReminderRecurrence }> = [
  { title: 'Does not repeat', value: 'none' },
  { title: 'Weekly', value: 'weekly' },
  { title: 'Monthly', value: 'monthly' },
];

const recurrenceLabel = (recurrence: ReminderRecurrence) => {
  if (recurrence === 'weekly') return 'Weekly';
  if (recurrence === 'monthly') return 'Monthly';
  return '';
};

const ADDED_HIGHLIGHT_MS = 1500;
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

// Reminder store (persisted to localStorage via pinia-plugin-persistedstate)
const reminderStore = useReminderStore();
const {
  upcomingReminders,
  overdueReminders,
  completedReminders,
  notificationPermission,
  notificationError,
} = storeToRefs(reminderStore);

const notificationStatus = computed(() => {
  switch (notificationPermission.value) {
    case 'unsupported':
      return 'Notifications are not supported in this browser.';
    case 'denied':
      return 'Notifications are blocked. Enable them in your browser settings to get due reminders.';
    case 'granted':
      return 'Notifications are on. You will be notified when a reminder is due while this app is open.';
    default:
      return 'Enable notifications to be alerted when reminders are due while this app is open.';
  }
});

const notificationAlertType = computed<'success' | 'info' | 'warning'>(() => {
  if (notificationError.value) return 'warning';
  if (notificationPermission.value === 'granted') return 'success';
  if (notificationPermission.value === 'default') return 'info';
  return 'warning';
});

// Methods
const focusDescriptionInput = async () => {
  await nextTick();
  if (showReminderModal.value) {
    descriptionInput.value?.focus();
  }
};

const focusAddReminderButton = async () => {
  await nextTick();
  if (!showReminderModal.value) {
    const button = addReminderButton.value?.$el;
    if (button instanceof HTMLElement) {
      button.focus();
    }
  }
};

const handleDialogOpened = async () => {
  reminderForm.value?.resetValidation();
  descriptionError.value = '';
  dueDateError.value = '';
  await focusDescriptionInput();
};

const focusSnoozeDateInput = async () => {
  await nextTick();
  if (showSnoozeDialog.value) {
    snoozeDateInput.value?.focus();
  }
};

const openReminderModal = () => {
  editingReminderId.value = null;
  showReminderModal.value = true;
  // Reset form
  selectedDateStr.value = toDateKey(new Date());
  reminderDescription.value = '';
  reminderRecurrence.value = 'none';
  formError.value = '';
  descriptionError.value = '';
  dueDateError.value = '';
  void focusDescriptionInput();
};

const openEditReminderModal = (reminder: Reminder) => {
  editingReminderId.value = reminder.id;
  selectedDateStr.value = reminder.date;
  reminderDescription.value = reminder.description;
  reminderRecurrence.value = reminder.recurrence;
  formError.value = '';
  descriptionError.value = '';
  dueDateError.value = '';
  showReminderModal.value = true;
  void focusDescriptionInput();
};

const closeReminderModal = () => {
  showReminderModal.value = false;
  void focusAddReminderButton();
};

const highlightReminder = (id: string) => {
  if (highlightTimer !== undefined) {
    clearTimeout(highlightTimer);
  }
  highlightedReminderId.value = id;
  highlightTimer = setTimeout(() => {
    highlightedReminderId.value = null;
    highlightTimer = undefined;
  }, ADDED_HIGHLIGHT_MS);
};

const saveReminder = () => {
  formError.value = '';
  descriptionError.value = '';
  dueDateError.value = '';

  const description = reminderDescription.value.trim();

  if (!description) {
    descriptionError.value = 'Please enter a reminder description.';
  }

  if (!isValidDateKey(selectedDateStr.value)) {
    dueDateError.value = 'Please select a due date.';
  }

  // Trigger the v-form field rules for inline validation state. The
  // synchronous refs above keep error feedback immediate.
  void reminderForm.value?.validate();

  if (descriptionError.value || dueDateError.value) {
    return;
  }

  if (editingReminderId.value) {
    const updated = reminderStore.updateReminder(
      editingReminderId.value,
      description,
      selectedDateStr.value,
      reminderRecurrence.value,
    );
    if (!updated) {
      formError.value = 'This reminder is no longer available.';
      return;
    }
    highlightReminder(updated.id);
  } else {
    const reminder = reminderStore.addReminder(
      description,
      selectedDateStr.value,
      reminderRecurrence.value,
    );
    highlightReminder(reminder.id);
  }

  closeReminderModal();
};

const snoozeReminder = (id: string, days: number) => {
  const reminder = reminderStore.snoozeReminder(id, days);
  if (reminder) {
    highlightReminder(reminder.id);
  }
};

const openSnoozeDialog = (id: string) => {
  const reminder = reminderStore.reminders.find((item) => item.id === id);
  if (!reminder) return;

  const today = toDateKey(new Date());
  const baseDate = reminder.date < today ? today : reminder.date;
  snoozeReminderId.value = id;
  snoozeMinDate.value = today;
  snoozeDate.value = addDaysToDateKey(baseDate, 1);
  snoozeError.value = '';
  showSnoozeDialog.value = true;
};

const closeSnoozeDialog = () => {
  showSnoozeDialog.value = false;
};

const resetSnoozeDialog = () => {
  snoozeReminderId.value = null;
  snoozeError.value = '';
};

const confirmSnoozeToDate = () => {
  snoozeError.value = '';
  if (!isValidDateKey(snoozeDate.value)) {
    snoozeError.value = 'Please select a valid snooze date.';
    return;
  }

  const id = snoozeReminderId.value;
  if (!id) return;

  const reminder = reminderStore.snoozeReminderToDate(id, snoozeDate.value);
  if (!reminder) {
    snoozeError.value = 'This reminder is no longer available.';
    return;
  }

  highlightReminder(reminder.id);
  closeSnoozeDialog();
};

const duplicateReminder = (id: string) => {
  const duplicate = reminderStore.duplicateReminder(id);
  if (duplicate) {
    highlightReminder(duplicate.id);
  }
};

const openDeleteDialog = (reminder: Reminder, event?: MouseEvent) => {
  if (event?.currentTarget instanceof HTMLElement) {
    deleteTrigger = event.currentTarget;
  }
  deletingReminder.value = reminder;
  showDeleteDialog.value = true;
};

const cancelDeleteReminder = () => {
  showDeleteDialog.value = false;
};

const confirmDeleteReminder = () => {
  const reminder = deletingReminder.value;
  if (!reminder) return;

  reminderStore.deleteReminder(reminder.id);
  showDeleteDialog.value = false;
};

const handleDeleteDialogClosed = () => {
  deletingReminder.value = null;
  const trigger = deleteTrigger;
  deleteTrigger = null;
  void nextTick(() => {
    if (trigger?.isConnected) {
      trigger.focus();
    } else {
      void focusAddReminderButton();
    }
  });
};

const completeReminder = (id: string) => {
  const nextReminder = reminderStore.completeReminder(id);
  if (nextReminder) {
    highlightReminder(nextReminder.id);
  }
};

const reopenReminder = (id: string) => {
  reminderStore.reopenReminder(id);
};

const requestNotificationPermission = () => reminderStore.requestNotificationPermission();

const formatDate = (dateString: string) => {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  };
  // Parse as a local calendar date so YYYY-MM-DD doesn't shift a day in
  // negative UTC offsets.
  return new Date(`${dateString.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, options);
};

const formatCompletedAt = (value: string) => formatDate(toDateKey(new Date(value)));

// Keyboard shortcuts: Ctrl+N to add reminder, Escape to close modal
const handleKeyDown = (e: KeyboardEvent) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'n') {
    // Stop the browser's own Ctrl+N (new window) from firing too.
    e.preventDefault();
    openReminderModal();
  } else if (e.key === 'Escape' && showReminderModal.value) {
    closeReminderModal();
  } else if (e.key === 'Escape' && showSnoozeDialog.value) {
    closeSnoozeDialog();
  } else if (e.key === 'Escape' && showDeleteDialog.value) {
    cancelDeleteReminder();
  }
};

const handleDialogKeyDown = (event: KeyboardEvent) => {
  if (
    !showReminderModal.value ||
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
  saveReminder();
};

onMounted(() => {
  document.addEventListener('keydown', handleKeyDown);
  reminderStore.checkDueReminders();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeyDown);
  if (highlightTimer !== undefined) {
    clearTimeout(highlightTimer);
  }
});
</script>

<template>
  <v-container class="mt-6">
    <v-alert
      :type="notificationAlertType"
      variant="tonal"
      class="mb-6"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div class="d-flex align-center flex-wrap ga-3">
        <span>{{ notificationStatus }}</span>
        <v-spacer />
        <v-btn
          v-if="notificationPermission === 'default'"
          color="primary"
          variant="outlined"
          @click="requestNotificationPermission"
        >
          Enable notifications
        </v-btn>
      </div>
      <div v-if="notificationError" class="mt-2" role="alert">{{ notificationError }}</div>
    </v-alert>

    <v-card class="mb-6">
      <v-card-title class="d-flex align-center">
        <h2 class="text-h5">Upcoming Reminders</h2>
        <v-spacer />
        <v-btn
          ref="addReminderButton"
          color="primary"
          aria-label="Add reminder"
          @click="openReminderModal"
        >
          <v-icon start aria-hidden="true">$plus</v-icon>
          Add Reminder
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-list v-if="upcomingReminders.length">
          <v-list-item
            v-for="reminder in upcomingReminders"
            :key="reminder.id"
            class="reminder-item"
            :class="{ 'reminder-item--added': reminder.id === highlightedReminderId }"
          >
            <v-list-item-title>{{ reminder.description }}</v-list-item-title>
            <v-list-item-subtitle>
              {{ formatDate(reminder.date) }}
              <template v-if="reminder.recurrence !== 'none'">
                · Repeats {{ recurrenceLabel(reminder.recurrence).toLowerCase() }}
              </template>
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Edit reminder" @click="openEditReminderModal(reminder)">
                <v-icon aria-hidden="true">$pencil</v-icon>
              </v-btn>
              <v-btn icon aria-label="Duplicate reminder" @click="duplicateReminder(reminder.id)">
                <v-icon aria-hidden="true">$contentCopy</v-icon>
              </v-btn>
              <v-menu>
                <template #activator="{ props: menuProps }">
                  <v-btn v-bind="menuProps" icon aria-label="Snooze reminder">
                    <v-icon aria-hidden="true">$clockPlusOutline</v-icon>
                  </v-btn>
                </template>
                <v-list density="compact" role="menu">
                  <v-list-item
                    v-for="option in snoozeOptions"
                    :key="option.days"
                    :title="option.label"
                    role="menuitem"
                    @click="snoozeReminder(reminder.id, option.days)"
                  />
                  <v-list-item
                    title="Snooze to date..."
                    role="menuitem"
                    @click="openSnoozeDialog(reminder.id)"
                  />
                </v-list>
              </v-menu>
              <v-btn icon aria-label="Mark done" @click="completeReminder(reminder.id)">
                <v-icon aria-hidden="true">$check</v-icon>
              </v-btn>
              <v-btn icon aria-label="Delete" @click="openDeleteDialog(reminder, $event)">
                <v-icon aria-hidden="true">$delete</v-icon>
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <v-alert v-else type="info" variant="tonal">No upcoming reminders</v-alert>
      </v-card-text>
    </v-card>

    <v-card class="mb-6">
      <v-card-title tag="h2" class="text-h5">Overdue Reminders</v-card-title>
      <v-card-text>
        <v-list v-if="overdueReminders.length">
          <v-list-item
            v-for="reminder in overdueReminders"
            :key="reminder.id"
            class="reminder-item"
            :class="{ 'reminder-item--added': reminder.id === highlightedReminderId }"
          >
            <v-list-item-title>{{ reminder.description }}</v-list-item-title>
            <v-list-item-subtitle>
              {{ formatDate(reminder.date) }}
              <template v-if="reminder.recurrence !== 'none'">
                · Repeats {{ recurrenceLabel(reminder.recurrence).toLowerCase() }}
              </template>
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Edit reminder" @click="openEditReminderModal(reminder)">
                <v-icon aria-hidden="true">$pencil</v-icon>
              </v-btn>
              <v-btn icon aria-label="Duplicate reminder" @click="duplicateReminder(reminder.id)">
                <v-icon aria-hidden="true">$contentCopy</v-icon>
              </v-btn>
              <v-menu>
                <template #activator="{ props: menuProps }">
                  <v-btn v-bind="menuProps" icon aria-label="Snooze reminder">
                    <v-icon aria-hidden="true">$clockPlusOutline</v-icon>
                  </v-btn>
                </template>
                <v-list density="compact" role="menu">
                  <v-list-item
                    v-for="option in snoozeOptions"
                    :key="option.days"
                    :title="option.label"
                    role="menuitem"
                    @click="snoozeReminder(reminder.id, option.days)"
                  />
                  <v-list-item
                    title="Snooze to date..."
                    role="menuitem"
                    @click="openSnoozeDialog(reminder.id)"
                  />
                </v-list>
              </v-menu>
              <v-btn icon aria-label="Mark done" @click="completeReminder(reminder.id)">
                <v-icon aria-hidden="true">$check</v-icon>
              </v-btn>
              <v-btn icon aria-label="Delete" @click="openDeleteDialog(reminder, $event)">
                <v-icon aria-hidden="true">$delete</v-icon>
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <v-alert v-else type="warning" variant="tonal">No overdue reminders</v-alert>
      </v-card-text>
    </v-card>

    <v-card v-if="completedReminders.length" class="mb-6">
      <v-card-title tag="h2" class="text-h5">
        Completed Reminders ({{ completedReminders.length }})
      </v-card-title>
      <v-card-text>
        <v-list>
          <v-list-item v-for="reminder in completedReminders" :key="reminder.id">
            <v-list-item-title class="text-medium-emphasis">
              <s>{{ reminder.description }}</s>
            </v-list-item-title>
            <v-list-item-subtitle>
              Due {{ formatDate(reminder.date) }}
              <template v-if="reminder.completedAt">
                · Completed {{ formatCompletedAt(reminder.completedAt) }}
              </template>
              <template v-if="reminder.recurrence !== 'none'">
                · Repeats {{ recurrenceLabel(reminder.recurrence).toLowerCase() }}
              </template>
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Edit reminder" @click="openEditReminderModal(reminder)">
                <v-icon aria-hidden="true">$pencil</v-icon>
              </v-btn>
              <v-btn icon aria-label="Duplicate reminder" @click="duplicateReminder(reminder.id)">
                <v-icon aria-hidden="true">$contentCopy</v-icon>
              </v-btn>
              <v-btn icon aria-label="Reopen reminder" @click="reopenReminder(reminder.id)">
                <v-icon aria-hidden="true">$undo</v-icon>
              </v-btn>
              <v-btn icon aria-label="Delete" @click="openDeleteDialog(reminder, $event)">
                <v-icon aria-hidden="true">$delete</v-icon>
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
      </v-card-text>
    </v-card>

    <v-dialog
      v-model="showReminderModal"
      max-width="480"
      @after-enter="handleDialogOpened"
      @after-leave="focusAddReminderButton"
    >
      <v-card aria-labelledby="reminder-dialog-title" @keydown="handleDialogKeyDown">
        <v-form ref="reminderForm" @submit.prevent="saveReminder">
          <v-card-title id="reminder-dialog-title" tag="h2" class="text-h5">
            {{ isEditing ? 'Edit Reminder' : 'Add Reminder' }}
          </v-card-title>
          <v-card-text>
            <v-text-field
              ref="descriptionInput"
              v-model="reminderDescription"
              label="Description"
              placeholder="e.g. Credit card bill due"
              :rules="descriptionRules"
              :error-messages="descriptionError ? [descriptionError] : []"
              autofocus
              class="mb-3"
              @update:model-value="descriptionError = ''"
            />
            <v-text-field
              v-model="selectedDateStr"
              label="Due date"
              type="date"
              :rules="dueDateRules"
              :error-messages="dueDateError ? [dueDateError] : []"
              class="mb-3"
              @update:model-value="dueDateError = ''"
            />
            <label class="d-block mb-1 text-medium-emphasis" for="reminder-recurrence">
              Repeat
            </label>
            <select
              id="reminder-recurrence"
              v-model="reminderRecurrence"
              class="reminder-select mb-3"
            >
              <option v-for="option in recurrenceOptions" :key="option.value" :value="option.value">
                {{ option.title }}
              </option>
            </select>
            <v-alert v-if="formError" type="error" variant="tonal" class="mt-3" role="alert">
              {{ formError }}
            </v-alert>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn type="button" variant="text" @click="closeReminderModal">Cancel</v-btn>
            <v-btn type="button" color="primary" @click="saveReminder">
              {{ isEditing ? 'Save' : 'Add' }}
            </v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="showSnoozeDialog"
      max-width="420"
      @after-enter="focusSnoozeDateInput"
      @after-leave="resetSnoozeDialog"
    >
      <v-card aria-labelledby="snooze-dialog-title">
        <v-form @submit.prevent="confirmSnoozeToDate">
          <v-card-title id="snooze-dialog-title" tag="h2" class="text-h5">
            Snooze Reminder
          </v-card-title>
          <v-card-text>
            <v-text-field
              ref="snoozeDateInput"
              v-model="snoozeDate"
              label="New due date"
              type="date"
              :min="snoozeMinDate"
              :error-messages="snoozeError ? [snoozeError] : []"
              autofocus
              @update:model-value="snoozeError = ''"
            />
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn type="button" variant="text" @click="closeSnoozeDialog">Cancel</v-btn>
            <v-btn type="submit" color="primary">Snooze</v-btn>
          </v-card-actions>
        </v-form>
      </v-card>
    </v-dialog>

    <v-dialog v-model="showDeleteDialog" max-width="460" @after-leave="handleDeleteDialogClosed">
      <v-card aria-labelledby="delete-reminder-dialog-title">
        <v-card-title id="delete-reminder-dialog-title" tag="h2" class="text-h5">
          Delete reminder?
        </v-card-title>
        <v-card-text>
          <template v-if="deletingReminder">
            This removes "{{ deletingReminder.description }}" (due
            {{ formatDate(deletingReminder.date) }}) from your reminders. This cannot be undone.
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelDeleteReminder">Cancel</v-btn>
          <v-btn color="error" @click="confirmDeleteReminder">Delete</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<style scoped>
.reminder-select {
  width: 100%;
  min-height: 56px;
  padding: 0 12px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 4px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  font: inherit;
}

.reminder-select:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.reminder-item {
  border: 2px solid transparent;
  border-radius: 8px;
}

.reminder-item--added {
  animation: reminder-added-blink 1.2s ease-out;
}

@keyframes reminder-added-blink {
  0% {
    border-color: rgb(var(--v-theme-primary));
    background-color: rgba(var(--v-theme-primary), 0.12);
  }

  35% {
    border-color: rgba(var(--v-theme-primary), 0.2);
    background-color: transparent;
  }

  70% {
    border-color: rgb(var(--v-theme-primary));
    background-color: rgba(var(--v-theme-primary), 0.08);
  }

  100% {
    border-color: transparent;
    background-color: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .reminder-item--added {
    animation: none;
    border-color: rgb(var(--v-theme-primary));
  }
}
</style>
