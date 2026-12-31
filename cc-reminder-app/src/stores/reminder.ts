import { defineStore } from 'pinia';
import { computed, onScopeDispose, ref } from 'vue';
import type { Reminder, ReminderRecurrence } from '../types';
import { addDaysToDateKey, addMonthsToDateKey, toDateKey } from '../lib/date';
import {
  isReminderRecurrence,
  normalizeDate,
  normalizePersistedReminders,
} from '../lib/validation';

/** Number of days ahead that count as "upcoming". */
const UPCOMING_WINDOW_DAYS = 7;

/** How often to check whether the local calendar day has changed. */
const TODAY_CHECK_INTERVAL_MS = 60_000;

/** Legacy storage key, kept so existing reminders keep loading. */
export const REMINDER_STORAGE_KEY = 'cc-reminders';

/** Prefer UUIDs, with a fallback for environments without Web Crypto. */
function createReminderId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function validateRecurrence(recurrence: ReminderRecurrence): ReminderRecurrence {
  if (!isReminderRecurrence(recurrence)) {
    throw new Error(`Invalid reminder recurrence: ${String(recurrence)}`);
  }
  return recurrence;
}

/** Next due date for a recurrence, or null for a one-off reminder. */
function getNextRecurringDate(dueDate: string, recurrence: ReminderRecurrence): string | null {
  if (recurrence === 'weekly') return addDaysToDateKey(dueDate, 7);
  if (recurrence === 'monthly') return addMonthsToDateKey(dueDate, 1);
  return null;
}

/** Browser notification permission, plus a state for browsers without the API. */
export type NotificationPermissionState = NotificationPermission | 'unsupported';

function getNotificationPermission(): NotificationPermissionState {
  if (typeof Notification === 'undefined') return 'unsupported';

  const permission = Notification.permission;
  return permission === 'granted' || permission === 'denied' || permission === 'default'
    ? permission
    : 'unsupported';
}

export const useReminderStore = defineStore(
  'reminders',
  () => {
    const reminders = ref<Reminder[]>([]);
    const today = ref(toDateKey(new Date()));
    const notificationPermission = ref<NotificationPermissionState>(getNotificationPermission());
    const notificationError = ref('');

    /** Re-read the local calendar day so getters react across midnight. */
    function refreshToday(): void {
      const current = toDateKey(new Date());
      if (current !== today.value) {
        today.value = current;
      }
    }

    const todayTimer =
      typeof window === 'undefined'
        ? undefined
        : setInterval(checkDueReminders, TODAY_CHECK_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkDueReminders();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', checkDueReminders);
    }

    onScopeDispose(() => {
      if (todayTimer !== undefined) {
        clearInterval(todayTimer);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', checkDueReminders);
      }
    });

    const openReminders = computed(() =>
      reminders.value.filter((reminder) => !reminder.completedAt),
    );

    const upcomingReminders = computed(() => {
      const nextWeekDate = new Date(`${today.value}T00:00:00`);
      nextWeekDate.setDate(nextWeekDate.getDate() + UPCOMING_WINDOW_DAYS);
      const nextWeek = toDateKey(nextWeekDate);

      return openReminders.value
        .filter((reminder) => reminder.date >= today.value && reminder.date <= nextWeek)
        .sort((a, b) => a.date.localeCompare(b.date));
    });

    const overdueReminders = computed(() => {
      return openReminders.value
        .filter((reminder) => reminder.date < today.value)
        .sort((a, b) => a.date.localeCompare(b.date));
    });

    const completedReminders = computed(() => {
      return reminders.value
        .filter((reminder) => reminder.completedAt)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
    });

    /** Sync local state with the browser's current notification permission. */
    function refreshNotificationPermission(): void {
      notificationPermission.value = getNotificationPermission();
    }

    /**
     * Notify once for each open reminder that is due today or overdue.
     * The due date stored in `notifiedOn` prevents duplicate notifications.
     */
    function notifyDueReminders(): number {
      notificationError.value = '';
      refreshNotificationPermission();

      if (notificationPermission.value !== 'granted') {
        return 0;
      }

      const dueReminders = openReminders.value.filter(
        (reminder) => reminder.date <= today.value && reminder.notifiedOn !== reminder.date,
      );

      let sent = 0;
      for (const reminder of dueReminders) {
        const isDueToday = reminder.date === today.value;
        try {
          new Notification(isDueToday ? 'Reminder due today' : 'Overdue reminder', {
            body: isDueToday
              ? reminder.description
              : `${reminder.description} was due on ${reminder.date}`,
            tag: `cc-reminder-${reminder.id}-${reminder.date}`,
          });
          reminder.notifiedOn = reminder.date;
          sent += 1;
        } catch {
          notificationError.value = 'Unable to show notifications in this browser.';
          break;
        }
      }

      return sent;
    }

    /** Request notification permission from an explicit user action. */
    async function requestNotificationPermission(): Promise<NotificationPermissionState> {
      notificationError.value = '';

      if (
        typeof Notification === 'undefined' ||
        typeof Notification.requestPermission !== 'function'
      ) {
        notificationPermission.value = 'unsupported';
        return 'unsupported';
      }

      try {
        const permission = await Notification.requestPermission();
        notificationPermission.value = permission;
        if (permission === 'granted') {
          notifyDueReminders();
        }
        return permission;
      } catch {
        notificationPermission.value = getNotificationPermission();
        notificationError.value = 'Unable to request notification permission.';
        return notificationPermission.value;
      }
    }

    /** Refresh the day and permission, then show any newly due notifications. */
    function checkDueReminders(): void {
      refreshToday();
      notifyDueReminders();
    }

    /** Create and store a reminder for the given due date (YYYY-MM-DD). */
    function addReminder(
      description: string,
      dueDate: string,
      recurrence: ReminderRecurrence = 'none',
    ): Reminder {
      const normalizedDate = normalizeDate(dueDate);
      if (!normalizedDate) {
        throw new Error(`Invalid reminder due date: ${dueDate}`);
      }
      const normalizedRecurrence = validateRecurrence(recurrence);

      const reminder: Reminder = {
        id: createReminderId(),
        date: normalizedDate,
        description: description.trim(),
        createdAt: new Date().toISOString(),
        completedAt: null,
        notifiedOn: null,
        recurrence: normalizedRecurrence,
      };
      reminders.value.push(reminder);
      return reminder;
    }

    /**
     * Update an existing reminder's description, due date, and optional
     * recurrence while keeping its identity, creation time, and completion
     * state intact. Omitting recurrence preserves the current schedule.
     */
    function updateReminder(
      id: string,
      description: string,
      dueDate: string,
      recurrence?: ReminderRecurrence,
    ): Reminder | null {
      const reminder = reminders.value.find((item) => item.id === id);
      if (!reminder) return null;

      const normalizedDate = normalizeDate(dueDate);
      if (!normalizedDate) {
        throw new Error(`Invalid reminder due date: ${dueDate}`);
      }

      const normalizedRecurrence =
        recurrence === undefined ? reminder.recurrence : validateRecurrence(recurrence);

      reminder.description = description.trim();
      reminder.recurrence = normalizedRecurrence;
      if (reminder.date !== normalizedDate) {
        reminder.date = normalizedDate;
        // A reminder rescheduled to a different day should be eligible to
        // notify again on its new due date.
        reminder.notifiedOn = null;
      }
      return reminder;
    }

    /**
     * Copy an existing reminder into a new open instance for the same due date,
     * carrying over recurrence but clearing completion and notification state.
     */
    function duplicateReminder(id: string): Reminder | null {
      const original = reminders.value.find((item) => item.id === id);
      if (!original) return null;

      const duplicate: Reminder = {
        id: createReminderId(),
        date: original.date,
        description: original.description,
        createdAt: new Date().toISOString(),
        completedAt: null,
        notifiedOn: null,
        recurrence: original.recurrence,
      };
      reminders.value.push(duplicate);
      return duplicate;
    }

    /**
     * Move a reminder's due date forward by a number of calendar days.
     * Overdue reminders snooze from today; future reminders snooze from
     * their existing due date so they never move closer.
     */
    function snoozeReminder(id: string, days: number): Reminder | null {
      const reminder = reminders.value.find((item) => item.id === id);
      if (!reminder) return null;
      if (!Number.isInteger(days) || days <= 0) {
        throw new Error(`Invalid snooze interval: ${days}`);
      }

      refreshToday();
      const baseDate = reminder.date < today.value ? today.value : reminder.date;
      reminder.date = addDaysToDateKey(baseDate, days);
      reminder.notifiedOn = null;
      return reminder;
    }

    /** Move a reminder to an explicitly chosen due date and reset notification state. */
    function snoozeReminderToDate(id: string, dueDate: string): Reminder | null {
      const reminder = reminders.value.find((item) => item.id === id);
      if (!reminder) return null;

      const normalizedDate = normalizeDate(dueDate);
      if (!normalizedDate) {
        throw new Error(`Invalid reminder due date: ${dueDate}`);
      }

      reminder.date = normalizedDate;
      reminder.notifiedOn = null;
      return reminder;
    }

    /**
     * Mark a reminder complete. Recurring reminders also get one new open
     * occurrence due one period after the completed reminder's due date,
     * with a fresh ID and no completion or notification markers. Returns the
     * created next occurrence when one is generated.
     */
    function completeReminder(id: string): Reminder | null {
      const reminder = reminders.value.find((item) => item.id === id);
      if (!reminder || reminder.completedAt) return null;

      reminder.completedAt = new Date().toISOString();
      const nextDate = getNextRecurringDate(reminder.date, reminder.recurrence);
      if (!nextDate) return null;

      const nextReminder: Reminder = {
        id: createReminderId(),
        date: nextDate,
        description: reminder.description,
        createdAt: new Date().toISOString(),
        completedAt: null,
        notifiedOn: null,
        recurrence: reminder.recurrence,
      };
      reminders.value.push(nextReminder);
      return nextReminder;
    }

    function reopenReminder(id: string): void {
      const reminder = reminders.value.find((item) => item.id === id);
      if (reminder) {
        reminder.completedAt = null;
      }
    }

    function deleteReminder(id: string): void {
      reminders.value = reminders.value.filter((reminder) => reminder.id !== id);
    }

    /** Replace all reminders, e.g. when restoring a validated backup. */
    function replaceReminders(nextReminders: Reminder[]): void {
      reminders.value = normalizePersistedReminders(nextReminders);
      notificationError.value = '';
    }

    function clearReminders(): void {
      reminders.value = [];
    }

    return {
      reminders,
      upcomingReminders,
      overdueReminders,
      completedReminders,
      notificationPermission,
      notificationError,
      addReminder,
      updateReminder,
      duplicateReminder,
      snoozeReminder,
      snoozeReminderToDate,
      completeReminder,
      reopenReminder,
      deleteReminder,
      replaceReminders,
      clearReminders,
      refreshToday,
      refreshNotificationPermission,
      notifyDueReminders,
      requestNotificationPermission,
      checkDueReminders,
    };
  },
  {
    persist: {
      key: REMINDER_STORAGE_KEY,
      // Store only the reminders array (the same shape the old code used),
      // while still tolerating a persisted `{ reminders: [...] }` object.
      serializer: {
        serialize: (state) => JSON.stringify(state.reminders ?? []),
        deserialize: (value) => {
          const parsed: unknown = JSON.parse(value);
          return {
            reminders: normalizePersistedReminders(parsed),
          };
        },
      },
    },
  },
);
