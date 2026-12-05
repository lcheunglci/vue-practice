import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createApp } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import type { Reminder } from '../types'
import { REMINDER_STORAGE_KEY, useReminderStore } from '../stores/reminder'

/** Create a Pinia instance with the persistence plugin installed and active. */
function createTestPinia() {
  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  // Pinia only applies queued plugins once it is installed on an app.
  createApp({}).use(pinia)
  setActivePinia(pinia)
  return pinia
}

// Helper function to create a reminder
function createReminder(date: string, description: string): Reminder {
  return {
    id: Date.now().toString() + Math.random().toString(36).slice(2),
    date: new Date(date + 'T00:00:00').toISOString(),
    description,
    createdAt: new Date().toISOString()
  }
}

describe('Reminder logic', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-15T12:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('should filter upcoming reminders (next 7 days)', () => {
    const reminders = [
      createReminder('2026-01-16', 'Tomorrow'),
      createReminder('2026-01-20', 'In 5 days'),
      createReminder('2026-01-25', 'In 10 days'),
      createReminder('2026-01-10', 'Past'),
    ]

    const now = new Date('2026-01-15T12:00:00')
    const nextWeek = new Date(now)
    nextWeek.setDate(now.getDate() + 7)

    const upcoming = reminders
      .filter(r => {
        const reminderDate = new Date(r.date)
        return reminderDate >= now && reminderDate <= nextWeek
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    expect(upcoming).toHaveLength(2)
    expect(upcoming[0]!.description).toBe('Tomorrow')
    expect(upcoming[1]!.description).toBe('In 5 days')
  })

  it('should filter overdue reminders', () => {
    const reminders = [
      createReminder('2026-01-10', 'Past'),
      createReminder('2026-01-14', 'Yesterday'),
      createReminder('2026-01-16', 'Tomorrow'),
    ]

    const now = new Date('2026-01-15T12:00:00')

    const overdue = reminders
      .filter(r => {
        const reminderDate = new Date(r.date)
        return reminderDate < now
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    expect(overdue).toHaveLength(2)
    expect(overdue[0]!.description).toBe('Past')
    expect(overdue[1]!.description).toBe('Yesterday')
  })

  it('should sort reminders by date ascending', () => {
    const reminders = [
      createReminder('2026-01-20', 'Later'),
      createReminder('2026-01-10', 'Earlier'),
      createReminder('2026-01-15', 'Middle'),
    ]

    const sorted = reminders.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    expect(sorted[0]!.description).toBe('Earlier')
    expect(sorted[1]!.description).toBe('Middle')
    expect(sorted[2]!.description).toBe('Later')
  })
})

describe('Reminder store', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-15T12:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('adds a trimmed reminder with a unique id', () => {
    createTestPinia()
    const store = useReminderStore()

    const reminder = store.addReminder('  Pay card bill  ', '2026-01-20')

    expect(store.reminders).toHaveLength(1)
    expect(reminder.description).toBe('Pay card bill')
    expect(reminder.id).toBeTruthy()
    expect(new Date(reminder.date).getDate()).toBe(20)
  })

  it('deletes reminders by id', () => {
    createTestPinia()
    const store = useReminderStore()

    const first = store.addReminder('First', '2026-01-20')
    store.addReminder('Second', '2026-01-21')
    store.deleteReminder(first.id)

    expect(store.reminders.map((reminder) => reminder.description)).toEqual(['Second'])
  })

  it('classifies upcoming and overdue reminders relative to now', () => {
    createTestPinia()
    const store = useReminderStore()

    store.addReminder('Past', '2026-01-10')
    store.addReminder('Tomorrow', '2026-01-16')
    store.addReminder('Next week', '2026-01-22')
    store.addReminder('Too far out', '2026-02-01')

    expect(store.overdueReminders.map((reminder) => reminder.description)).toEqual(['Past'])
    expect(store.upcomingReminders.map((reminder) => reminder.description)).toEqual([
      'Tomorrow',
      'Next week',
    ])
  })

  it('persists only the reminders array under the legacy key', () => {
    createTestPinia()
    const store = useReminderStore()

    store.addReminder('Persist me', '2026-01-20')
    store.$persist()

    const raw = localStorage.getItem(REMINDER_STORAGE_KEY)
    expect(raw).toBeTruthy()

    const parsed = JSON.parse(raw as string)
    expect(Array.isArray(parsed)).toBe(true)
    expect(parsed).toHaveLength(1)
    expect(parsed[0].description).toBe('Persist me')
  })

  it('hydrates from the legacy array format', () => {
    const legacy = [createReminder('2026-01-20', 'Legacy reminder')]
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(legacy))

    createTestPinia()
    const store = useReminderStore()

    expect(store.reminders).toHaveLength(1)
    expect(store.reminders[0]!.description).toBe('Legacy reminder')
  })

  it('hydrates from a wrapped state object', () => {
    const wrapped = { reminders: [createReminder('2026-01-20', 'Wrapped reminder')] }
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(wrapped))

    createTestPinia()
    const store = useReminderStore()

    expect(store.reminders).toHaveLength(1)
    expect(store.reminders[0]!.description).toBe('Wrapped reminder')
  })
})
