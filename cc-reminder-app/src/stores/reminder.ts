import { defineStore } from 'pinia';
import { computed, onScopeDispose, ref } from 'vue';
import type { Reminder } from '../types';
import { isValidDateKey, toDateKey } from '../lib/date';

/** Number of days ahead that count as "upcoming". */
const UPCOMING_WINDOW_DAYS = 7;

/** How often to check whether the local calendar day has changed. */
const TODAY_CHECK_INTERVAL_MS = 60_000;

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Legacy storage key, kept so existing reminders keep loading. */
export const REMINDER_STORAGE_KEY = 'cc-reminders';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Prefer UUIDs, with a fallback for environments without Web Crypto. */
function createReminderId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Normalize a stored date to YYYY-MM-DD. Older versions stored ISO timestamps
 * at local midnight, so convert those using local time rather than slicing.
 */
function normalizeDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (DATE_ONLY_REGEX.test(value)) return isValidDateKey(value) ? value : null;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : toDateKey(parsed);
}

function normalizeReminder(value: unknown): Reminder | null {
  if (!isRecord(value)) return null;

  const { id, date, description, createdAt, completedAt } = value;
  if (typeof id !== 'string' || id.trim() === '') return null;
  if (typeof description !== 'string' || description.trim() === '') return null;

  const normalizedDate = normalizeDate(date);
  if (!normalizedDate) return null;

  // Treat missing or invalid completion timestamps as open reminders.
  const normalizedCompletedAt =
    typeof completedAt === 'string' &&
    completedAt.trim() !== '' &&
    !Number.isNaN(new Date(completedAt).getTime())
      ? completedAt
      : null;

  return {
    id,
    date: normalizedDate,
    description,
    createdAt: typeof createdAt === 'string' ? createdAt : '',
    completedAt: normalizedCompletedAt,
  };
}

function normalizePersistedReminders(value: unknown): Reminder[] {
  const entries = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.reminders)
      ? value.reminders
      : [];

  return entries
    .map((entry) => normalizeReminder(entry))
    .filter((entry): entry is Reminder => entry !== null);
}

export const useReminderStore = defineStore(
  'reminders',
  () => {
    const reminders = ref<Reminder[]>([]);
    const today = ref(toDateKey(new Date()));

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
        : setInterval(refreshToday, TODAY_CHECK_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshToday();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', refreshToday);
    }

    onScopeDispose(() => {
      if (todayTimer !== undefined) {
        clearInterval(todayTimer);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', refreshToday);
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

    /** Create and store a reminder for the given due date (YYYY-MM-DD). */
    function addReminder(description: string, dueDate: string): Reminder {
      const normalizedDate = normalizeDate(dueDate);
      if (!normalizedDate) {
        throw new Error(`Invalid reminder due date: ${dueDate}`);
      }

      const reminder: Reminder = {
        id: createReminderId(),
        date: normalizedDate,
        description: description.trim(),
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      reminders.value.push(reminder);
      return reminder;
    }

    function completeReminder(id: string): void {
      const reminder = reminders.value.find((item) => item.id === id);
      if (reminder && !reminder.completedAt) {
        reminder.completedAt = new Date().toISOString();
      }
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

    function clearReminders(): void {
      reminders.value = [];
    }

    return {
      reminders,
      upcomingReminders,
      overdueReminders,
      completedReminders,
      addReminder,
      completeReminder,
      reopenReminder,
      deleteReminder,
      clearReminders,
      refreshToday,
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
