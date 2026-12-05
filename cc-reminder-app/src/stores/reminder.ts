import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Reminder } from '../types'

/** Number of days ahead that count as "upcoming". */
const UPCOMING_WINDOW_DAYS = 7

/** Legacy storage key, kept so existing reminders keep loading. */
export const REMINDER_STORAGE_KEY = 'cc-reminders'

export const useReminderStore = defineStore(
  'reminders',
  () => {
    const reminders = ref<Reminder[]>([])

    const upcomingReminders = computed(() => {
      const now = new Date()
      const nextWeek = new Date(now)
      nextWeek.setDate(now.getDate() + UPCOMING_WINDOW_DAYS)

      return reminders.value
        .filter((reminder) => {
          const date = new Date(reminder.date)
          return date >= now && date <= nextWeek
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    })

    const overdueReminders = computed(() => {
      const now = new Date()
      return reminders.value
        .filter((reminder) => new Date(reminder.date) < now)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    })

    /** Create and store a reminder for the given due date (YYYY-MM-DD). */
    function addReminder(description: string, dueDate: string): Reminder {
      const reminder: Reminder = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        date: new Date(`${dueDate}T00:00:00`).toISOString(),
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
          return { reminders: Array.isArray(parsed) ? parsed : (parsed?.reminders ?? []) }
        },
      },
    },
  },
)
