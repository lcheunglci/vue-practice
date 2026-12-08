import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Reminder } from '../types'

/** Number of days ahead that count as "upcoming". */
const UPCOMING_WINDOW_DAYS = 7

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/

/** Legacy storage key, kept so existing reminders keep loading. */
export const REMINDER_STORAGE_KEY = 'cc-reminders'

/** Format a Date as a local YYYY-MM-DD calendar date. */
function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Normalize a stored date to YYYY-MM-DD. Older versions stored ISO timestamps
 * at local midnight, so convert those using local time rather than slicing.
 */
function normalizeDate(value: string): string {
  if (DATE_ONLY_REGEX.test(value)) return value
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : toDateKey(parsed)
}

function normalizeReminder(reminder: Reminder): Reminder {
  return { ...reminder, date: normalizeDate(reminder.date) }
}

export const useReminderStore = defineStore(
  'reminders',
  () => {
    const reminders = ref<Reminder[]>([])

    const upcomingReminders = computed(() => {
      const today = toDateKey(new Date())
      const nextWeekDate = new Date()
      nextWeekDate.setDate(nextWeekDate.getDate() + UPCOMING_WINDOW_DAYS)
      const nextWeek = toDateKey(nextWeekDate)

      return reminders.value
        .filter((reminder) => reminder.date >= today && reminder.date <= nextWeek)
        .sort((a, b) => a.date.localeCompare(b.date))
    })

    const overdueReminders = computed(() => {
      const today = toDateKey(new Date())
      return reminders.value
        .filter((reminder) => reminder.date < today)
        .sort((a, b) => a.date.localeCompare(b.date))
    })

    /** Create and store a reminder for the given due date (YYYY-MM-DD). */
    function addReminder(description: string, dueDate: string): Reminder {
      const reminder: Reminder = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        date: normalizeDate(dueDate),
        description: description.trim(),
        createdAt: new Date().toISOString(),
      }
      reminders.value.push(reminder)
      return reminder
    }

    function deleteReminder(id: string): void {
      reminders.value = reminders.value.filter((reminder) => reminder.id !== id)
    }

    function clearReminders(): void {
      reminders.value = []
    }

    return {
      reminders,
      upcomingReminders,
      overdueReminders,
      addReminder,
      deleteReminder,
      clearReminders,
    }
  },
  {
    persist: {
      key: REMINDER_STORAGE_KEY,
      // Store only the reminders array (the same shape the old code used),
      // while still tolerating a persisted `{ reminders: [...] }` object.
      serializer: {
        serialize: (state) => JSON.stringify(state.reminders ?? []),
        deserialize: (value) => {
          const parsed = JSON.parse(value)
          const reminders: Reminder[] = Array.isArray(parsed)
            ? parsed
            : (parsed?.reminders ?? [])
          return { reminders: reminders.map(normalizeReminder) }
        },
      },
    },
  },
)
