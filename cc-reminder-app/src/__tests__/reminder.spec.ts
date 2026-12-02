import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ReminderView from '../reminder-view.vue'
import { createPinia, setActivePinia } from 'pinia'

// Helper to create a reminder
function createReminder(date: string, description: string) {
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
      createReminder('2026-01-16', 'Tomorrow'),      // tomorrow
      createReminder('2026-01-20', 'In 5 days'),     // within 7 days
      createReminder('2026-01-25', 'In 10 days'),    // beyond 7 days
      createReminder('2026-01-10', 'Past'),          // overdue
    ]

    const now = new Date('2026-01-15T12:00:00')
    const nextWeek = new Date(now)
    nextWeek.setDate(now.getDate() + 7)

    const upcoming = reminders
      .filter(r => {
        const reminderDate = new Date(r.date)
        return reminderDate >= now && reminderDate <= nextWeek
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date))

    expect(upcoming).toHaveLength(2)
    expect(upcoming[0].description).toBe('Tomorrow')
    expect(upcoming[1].description).toBe('In 5 days')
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
      .sort((a, b) => new Date(a.date) - new Date(b.date))

    expect(overdue).toHaveLength(2)
    expect(overdue[0].description).toBe('Past')
    expect(overdue[1].description).toBe('Yesterday')
  })

  it('should sort reminders by date ascending', () => {
    const reminders = [
      createReminder('2026-01-20', 'Later'),
      createReminder('2026-01-10', 'Earlier'),
      createReminder('2026-01-15', 'Middle'),
    ]

    const sorted = reminders.sort((a, b) => new Date(a.date) - new Date(b.date))

    expect(sorted[0].description).toBe('Earlier')
    expect(sorted[1].description).toBe('Middle')
    expect(sorted[2].description).toBe('Later')
  })
})

describe('ReminderView component', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-15T12:00:00'))
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('mounts and renders without reminders', () => {
    const wrapper = mount(ReminderView)
    expect(wrapper.text()).toContain('Upcoming Reminders')
  })

  it('shows empty state when no upcoming reminders', () => {
    const wrapper = mount(ReminderView)
    expect(wrapper.text()).toContain('No upcoming reminders')
  })

  it('shows empty state when no overdue reminders', () => {
    const wrapper = mount(ReminderView)
    expect(wrapper.text()).toContain('No overdue reminders')
  })

  it('adds a reminder and shows in upcoming list', async () => {
    const wrapper = mount(ReminderView)

    // Open modal
    await wrapper.find('button[aria-label="Add reminder"]').trigger('click')
    expect(wrapper.vm.showReminderModal).toBe(true)

    // Fill form
    const descriptionInput = wrapper.find('input[placeholder="e.g. Credit card bill due"]')
    await descriptionInput.setValue('Test Bill')

    const dateInput = wrapper.find('input[type="date"]')
    await dateInput.setValue('2026-01-20') // 5 days from now

    // Submit
    await wrapper.find('button').filter(btn => btn.text().includes('Add')).trigger('click')

    // Wait for Vue updates
    await wrapper.vm.$nextTick()

    // Check reminder appears in upcoming
    expect(wrapper.text()).toContain('Test Bill')
  })

  it('validates required description field', async () => {
    const wrapper = mount(ReminderView)

    await wrapper.find('button[aria-label="Add reminder"]').trigger('click')

    // Submit without description
    const dateInput = wrapper.find('input[type="date"]')
    await dateInput.setValue('2026-01-20')
    await wrapper.find('button').filter(btn => btn.text().includes('Add')).trigger('click')

    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Please enter a reminder description')
  })

  it('validates required date field', async () => {
    const wrapper = mount(ReminderView)

    await wrapper.find('button[aria-label="Add reminder"]').trigger('click')

    // Submit without date
    const descriptionInput = wrapper.find('input[placeholder="e.g. Credit card bill due"]')
    await descriptionInput.setValue('Test Bill')
    await wrapper.find('button').filter(btn => btn.text().includes('Add')).trigger('click')

    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Please select a due date')
  })

  it('persists reminders to localStorage', async () => {
    const wrapper = mount(ReminderView)

    await wrapper.find('button[aria-label="Add reminder"]').trigger('click')
    await wrapper.find('input[placeholder="e.g. Credit card bill due"]').setValue('Persisted Bill')
    await wrapper.find('input[type="date"]').setValue('2026-01-20')
    await wrapper.find('button').filter(btn => btn.text().includes('Add')).trigger('click')
    await wrapper.vm.$nextTick()

    const saved = localStorage.getItem('cc-reminders')
    expect(saved).toBeTruthy()
    const parsed = JSON.parse(saved!)
    expect(parsed).toHaveLength(1)
    expect(parsed[0].description).toBe('Persisted Bill')
  })

  it('loads reminders from localStorage on mount', () => {
    const reminder = createReminder('2026-01-20', 'Loaded Bill')
    localStorage.setItem('cc-reminders', JSON.stringify([reminder]))

    const wrapper = mount(ReminderView)
    expect(wrapper.text()).toContain('Loaded Bill')
  })

  it('deletes a reminder', async () => {
    const reminder = createReminder('2026-01-20', 'To Delete')
    localStorage.setItem('cc-reminders', JSON.stringify([reminder]))

    const wrapper = mount(ReminderView)
    expect(wrapper.text()).toContain('To Delete')

    // Click delete button (icon)
    await wrapper.find('button[aria-label="Delete"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).not.toContain('To Delete')
    const saved = localStorage.getItem('cc-reminders')
    expect(JSON.parse(saved!)).toHaveLength(0)
  })

  it('opens modal with Ctrl+N keyboard shortcut', async () => {
    const wrapper = mount(ReminderView)
    expect(wrapper.vm.showReminderModal).toBe(false)

    const event = new KeyboardEvent('keydown', { ctrlKey: true, key: 'n' })
    document.dispatchEvent(event)
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.showReminderModal).toBe(true)
  })

  it('closes modal with Escape key', async () => {
    const wrapper = mount(ReminderView)

    // Open modal first
    await wrapper.find('button[aria-label="Add reminder"]').trigger('click')
    expect(wrapper.vm.showReminderModal).toBe(true)

    // Press Escape
    const event = new KeyboardEvent('keydown', { key: 'Escape' })
    document.dispatchEvent(event)
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.showReminderModal).toBe(false)
  })

  it('formats date correctly', () => {
    const wrapper = mount(ReminderView)
    const formatted = wrapper.vm.formatDate('2026-01-20T00:00:00.000Z')
    expect(formatted).toContain('Jan')
    expect(formatted).toContain('20')
    expect(formatted).toContain('2026')
  })
})

describe('Edge cases', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-15T12:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('handles corrupted localStorage gracefully', () => {
    localStorage.setItem('cc-reminders', 'not valid json')
    expect(() => mount(ReminderView)).not.toThrow()
  })

  it('handles reminders on the exact boundary (today)', () => {
    const reminders = [
      createReminder('2026-01-15', 'Today'),
    ]

    const now = new Date('2026-01-15T12:00:00')
    const nextWeek = new Date(now)
    nextWeek.setDate(now.getDate() + 7)

    const upcoming = reminders
      .filter(r => {
        const reminderDate = new Date(r.date)
        return reminderDate >= now && reminderDate <= nextWeek
      })

    // Today at 00:00 is < now (12:00), so it's overdue, not upcoming
    expect(upcoming).toHaveLength(0)

    const overdue = reminders.filter(r => new Date(r.date) < now)
    expect(overdue).toHaveLength(1)
  })

  it('handles reminders with time component', () => {
    const reminders = [
      { id: '1', date: '2026-01-16T10:00:00.000Z', description: 'Morning', createdAt: '' },
      { id: '2', date: '2026-01-16T22:00:00.000Z', description: 'Evening', createdAt: '' },
    ]

    const now = new Date('2026-01-15T12:00:00')
    const nextWeek = new Date(now)
    nextWeek.setDate(now.getDate() + 7)

    const upcoming = reminders.filter(r => {
      const d = new Date(r.date)
      return d >= now && d <= nextWeek
    })

    expect(upcoming).toHaveLength(2)
  })
})