<script setup lang="ts">
import { computed, nextTick, ref, onMounted, onBeforeUnmount } from 'vue';
import { storeToRefs } from 'pinia';
import type { Reminder } from './types';
import { useReminderStore } from './stores/reminder';
import { isValidDateKey, toDateKey } from './lib/date';

// State
const showReminderModal = ref(false);
const editingReminderId = ref<string | null>(null);
const selectedDateStr = ref(toDateKey(new Date()));
const reminderDescription = ref('');
const formError = ref('');
const descriptionError = ref('');
const dueDateError = ref('');
const descriptionInput = ref<{ focus: () => void } | null>(null);
const addReminderButton = ref<{ $el: HTMLElement } | null>(null);
const highlightedReminderId = ref<string | null>(null);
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

const openReminderModal = () => {
  editingReminderId.value = null;
  showReminderModal.value = true;
  // Reset form
  selectedDateStr.value = toDateKey(new Date());
  reminderDescription.value = '';
  formError.value = '';
  descriptionError.value = '';
  dueDateError.value = '';
  void focusDescriptionInput();
};

const openEditReminderModal = (reminder: Reminder) => {
  editingReminderId.value = reminder.id;
  selectedDateStr.value = reminder.date;
  reminderDescription.value = reminder.description;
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
    );
    if (!updated) {
      formError.value = 'This reminder is no longer available.';
      return;
    }
    highlightReminder(updated.id);
  } else {
    const reminder = reminderStore.addReminder(description, selectedDateStr.value);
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

const deleteReminder = (id: string) => {
  reminderStore.deleteReminder(id);
};

const completeReminder = (id: string) => {
  reminderStore.completeReminder(id);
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
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Edit reminder" @click="openEditReminderModal(reminder)">
                <v-icon aria-hidden="true">$pencil</v-icon>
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
                </v-list>
              </v-menu>
              <v-btn icon aria-label="Mark done" @click="completeReminder(reminder.id)">
                <v-icon aria-hidden="true">$check</v-icon>
              </v-btn>
              <v-btn icon aria-label="Delete" @click="deleteReminder(reminder.id)">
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
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Edit reminder" @click="openEditReminderModal(reminder)">
                <v-icon aria-hidden="true">$pencil</v-icon>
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
                </v-list>
              </v-menu>
              <v-btn icon aria-label="Mark done" @click="completeReminder(reminder.id)">
                <v-icon aria-hidden="true">$check</v-icon>
              </v-btn>
              <v-btn icon aria-label="Delete" @click="deleteReminder(reminder.id)">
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
            </v-list-item-subtitle>
            <template #append>
              <v-btn icon aria-label="Edit reminder" @click="openEditReminderModal(reminder)">
                <v-icon aria-hidden="true">$pencil</v-icon>
              </v-btn>
              <v-btn icon aria-label="Reopen reminder" @click="reopenReminder(reminder.id)">
                <v-icon aria-hidden="true">$undo</v-icon>
              </v-btn>
              <v-btn icon aria-label="Delete" @click="deleteReminder(reminder.id)">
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
              @update:model-value="dueDateError = ''"
            />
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
  </v-container>
</template>

<style scoped>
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
