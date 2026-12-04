import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import type { Reminder } from '../types'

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
