import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Reminder } from '../types';
import { REMINDER_STORAGE_KEY, useReminderStore } from '../stores/reminder';
import { createTestPinia } from './helpers';

// Helper function to create a reminder with a date-only value.
function createReminder(date: string, description: string): Reminder {
  return {
    id: Date.now().toString() + Math.random().toString(36).slice(2),
    date,
    description,
    createdAt: new Date().toISOString(),
    completedAt: null,
    notifiedOn: null,
    recurrence: 'none',
  };
}

describe('Reminder logic', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('should filter upcoming reminders (next 7 days)', () => {
    const reminders = [
      createReminder('2026-01-16', 'Tomorrow'),
      createReminder('2026-01-20', 'In 5 days'),
      createReminder('2026-01-25', 'In 10 days'),
      createReminder('2026-01-10', 'Past'),
    ];

    const today = '2026-01-15';
    const nextWeek = '2026-01-22';

    const upcoming = reminders
      .filter((r) => r.date >= today && r.date <= nextWeek)
      .sort((a, b) => a.date.localeCompare(b.date));

    expect(upcoming).toHaveLength(2);
    expect(upcoming[0]!.description).toBe('Tomorrow');
    expect(upcoming[1]!.description).toBe('In 5 days');
  });

  it('should treat a reminder due today as upcoming, not overdue', () => {
    const reminders = [
      createReminder('2026-01-15', 'Today'),
      createReminder('2026-01-14', 'Yesterday'),
    ];

    const today = '2026-01-15';

    const upcoming = reminders.filter((r) => r.date >= today);
    const overdue = reminders.filter((r) => r.date < today);

    expect(upcoming.map((r) => r.description)).toEqual(['Today']);
    expect(overdue.map((r) => r.description)).toEqual(['Yesterday']);
  });

  it('should filter overdue reminders', () => {
    const reminders = [
      createReminder('2026-01-10', 'Past'),
      createReminder('2026-01-14', 'Yesterday'),
      createReminder('2026-01-16', 'Tomorrow'),
    ];

    const today = '2026-01-15';

    const overdue = reminders
      .filter((r) => r.date < today)
      .sort((a, b) => a.date.localeCompare(b.date));

    expect(overdue).toHaveLength(2);
    expect(overdue[0]!.description).toBe('Past');
    expect(overdue[1]!.description).toBe('Yesterday');
  });

  it('should sort reminders by date ascending', () => {
    const reminders = [
      createReminder('2026-01-20', 'Later'),
      createReminder('2026-01-10', 'Earlier'),
      createReminder('2026-01-15', 'Middle'),
    ];

    const sorted = reminders.sort((a, b) => a.date.localeCompare(b.date));

    expect(sorted[0]!.description).toBe('Earlier');
    expect(sorted[1]!.description).toBe('Middle');
    expect(sorted[2]!.description).toBe('Later');
  });
});

describe('Reminder store', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('adds a trimmed reminder with a date-only due date', () => {
    createTestPinia();
    const store = useReminderStore();

    const reminder = store.addReminder('  Pay card bill  ', '2026-01-20');

    expect(store.reminders).toHaveLength(1);
    expect(reminder.description).toBe('Pay card bill');
    expect(reminder.id).toBeTruthy();
    expect(reminder.date).toBe('2026-01-20');
  });

  it('uses crypto.randomUUID for new reminder IDs when available', () => {
    const originalCrypto = globalThis.crypto;
    const randomUUID = vi.fn(() => '11111111-1111-4111-8111-111111111111');
    vi.stubGlobal('crypto', { randomUUID });

    try {
      createTestPinia();
      const store = useReminderStore();

      const reminder = store.addReminder('UUID reminder', '2026-01-20');

      expect(randomUUID).toHaveBeenCalledTimes(1);
      expect(reminder.id).toBe('11111111-1111-4111-8111-111111111111');
    } finally {
      vi.stubGlobal('crypto', originalCrypto);
    }
  });

  it('falls back to timestamp-based IDs without crypto.randomUUID', () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', {});

    try {
      createTestPinia();
      const store = useReminderStore();

      const reminder = store.addReminder('Fallback reminder', '2026-01-20');

      expect(reminder.id.startsWith(`${Date.now()}-`)).toBe(true);
    } finally {
      vi.stubGlobal('crypto', originalCrypto);
    }
  });

  it('deletes reminders by id', () => {
    createTestPinia();
    const store = useReminderStore();

    const first = store.addReminder('First', '2026-01-20');
    store.addReminder('Second', '2026-01-21');
    store.deleteReminder(first.id);

    expect(store.reminders.map((reminder) => reminder.description)).toEqual(['Second']);
  });

  it('classifies upcoming and overdue reminders by calendar day', () => {
    createTestPinia();
    const store = useReminderStore();

    store.addReminder('Past', '2026-01-10');
    store.addReminder('Today', '2026-01-15');
    store.addReminder('Tomorrow', '2026-01-16');
    store.addReminder('Next week', '2026-01-22');
    store.addReminder('Too far out', '2026-02-01');

    expect(store.overdueReminders.map((reminder) => reminder.description)).toEqual(['Past']);
    expect(store.upcomingReminders.map((reminder) => reminder.description)).toEqual([
      'Today',
      'Tomorrow',
      'Next week',
    ]);
  });

  it('reclassifies reminders when the calendar day changes', () => {
    createTestPinia();
    const store = useReminderStore();

    store.addReminder('Due today', '2026-01-15');
    expect(store.upcomingReminders.map((reminder) => reminder.description)).toEqual(['Due today']);
    expect(store.overdueReminders).toHaveLength(0);

    vi.setSystemTime(new Date('2026-01-16T00:01:00'));
    store.refreshToday();

    expect(store.upcomingReminders).toHaveLength(0);
    expect(store.overdueReminders.map((reminder) => reminder.description)).toEqual(['Due today']);
  });

  it('refreshes the calendar day automatically while the app stays open', () => {
    createTestPinia();
    const store = useReminderStore();

    store.addReminder('Due today', '2026-01-15');

    vi.setSystemTime(new Date('2026-01-16T00:01:00'));
    vi.advanceTimersByTime(60_000);

    expect(store.overdueReminders.map((reminder) => reminder.description)).toEqual(['Due today']);
  });

  it('updates a reminder while keeping its identity, createdAt, and completion state', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-16');
    const originalId = reminder.id;
    const originalCreatedAt = reminder.createdAt;
    reminder.notifiedOn = '2026-01-16';
    store.completeReminder(reminder.id);
    const originalCompletedAt = reminder.completedAt;

    const updated = store.updateReminder(reminder.id, '  Pay card later  ', '2026-01-20');

    expect(updated).toBeTruthy();
    expect(store.reminders).toHaveLength(1);
    expect(updated!.id).toBe(originalId);
    expect(updated!.createdAt).toBe(originalCreatedAt);
    expect(updated!.completedAt).toBe(originalCompletedAt);
    expect(updated!.description).toBe('Pay card later');
    expect(updated!.date).toBe('2026-01-20');
    expect(updated!.notifiedOn).toBeNull();
    expect(store.completedReminders).toHaveLength(1);
  });

  it('keeps notifiedOn when only the description changes', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-16');
    reminder.notifiedOn = '2026-01-16';

    store.updateReminder(reminder.id, 'Updated description', reminder.date);

    expect(reminder.description).toBe('Updated description');
    expect(reminder.notifiedOn).toBe('2026-01-16');
  });

  it('handles missing reminders and invalid dates when updating', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-16');

    expect(store.updateReminder('missing-id', 'Updated', '2026-01-20')).toBeNull();
    expect(() => store.updateReminder(reminder.id, 'Updated', 'not-a-date')).toThrow(
      'Invalid reminder due date',
    );
    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.description).toBe('Pay card');
    expect(store.reminders[0]!.date).toBe('2026-01-16');
  });

  it('stores an optional recurrence and validates recurrence values', () => {
    createTestPinia();
    const store = useReminderStore();

    const weekly = store.addReminder('Weekly bill', '2026-01-20', 'weekly');
    const monthly = store.addReminder('Monthly bill', '2026-01-21', 'monthly');
    const oneOff = store.addReminder('One-off bill', '2026-01-22');

    expect(weekly.recurrence).toBe('weekly');
    expect(monthly.recurrence).toBe('monthly');
    expect(oneOff.recurrence).toBe('none');
    expect(() =>
      store.addReminder('Invalid bill', '2026-01-23', 'daily' as unknown as 'weekly'),
    ).toThrow('Invalid reminder recurrence');

    store.updateReminder(weekly.id, 'Weekly bill updated', '2026-01-20', 'monthly');
    expect(weekly.recurrence).toBe('monthly');
    store.updateReminder(weekly.id, 'Weekly bill updated again', '2026-01-20');
    expect(weekly.recurrence).toBe('monthly');
    expect(() =>
      store.updateReminder(
        weekly.id,
        'Invalid update',
        '2026-01-20',
        'daily' as unknown as 'weekly',
      ),
    ).toThrow('Invalid reminder recurrence');
    expect(weekly.recurrence).toBe('monthly');
    expect(weekly.description).toBe('Weekly bill updated again');
  });

  it('duplicates a reminder as a new open copy with reset markers', () => {
    createTestPinia();
    const store = useReminderStore();
    const original = store.addReminder('Pay card', '2026-01-16', 'weekly');
    original.notifiedOn = '2026-01-16';
    const completedAt = '2026-01-16T12:00:00.000Z';
    original.completedAt = completedAt;

    const duplicate = store.duplicateReminder(original.id);

    expect(duplicate).toBeTruthy();
    expect(duplicate!.id).not.toBe(original.id);
    expect(duplicate!.date).toBe(original.date);
    expect(duplicate!.description).toBe(original.description);
    expect(duplicate!.recurrence).toBe('weekly');
    expect(duplicate!.createdAt).toBeTruthy();
    expect(duplicate!.completedAt).toBeNull();
    expect(duplicate!.notifiedOn).toBeNull();
    expect(original.completedAt).toBe(completedAt);
    expect(store.reminders).toHaveLength(2);
    expect(store.reminders.map((item) => item.id)).toEqual([original.id, duplicate!.id]);
    expect(store.duplicateReminder('missing-id')).toBeNull();
  });

  it('creates the next open occurrence when completing weekly reminders', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Weekly bill', '2026-01-15', 'weekly');
    reminder.notifiedOn = '2026-01-15';

    const next = store.completeReminder(reminder.id);

    expect(reminder.completedAt).toBeTruthy();
    expect(reminder.notifiedOn).toBe('2026-01-15');
    expect(next).toBeTruthy();
    expect(next!.id).not.toBe(reminder.id);
    expect(next!.date).toBe('2026-01-22');
    expect(next!.description).toBe('Weekly bill');
    expect(next!.recurrence).toBe('weekly');
    expect(next!.completedAt).toBeNull();
    expect(next!.notifiedOn).toBeNull();
    expect(store.reminders).toHaveLength(2);
    expect(store.completedReminders).toHaveLength(1);
    expect(store.upcomingReminders.map((item) => item.id)).toEqual([next!.id]);

    // Completing the already-completed row again does not spawn duplicates.
    expect(store.completeReminder(reminder.id)).toBeNull();
    expect(store.reminders).toHaveLength(2);
    expect(store.completeReminder('missing-id')).toBeNull();
  });

  it('advances monthly reminders by one calendar month with month-end clamping', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Monthly bill', '2026-01-31', 'monthly');
    reminder.notifiedOn = '2026-01-31';

    const next = store.completeReminder(reminder.id);

    expect(next).toBeTruthy();
    expect(next!.date).toBe('2026-02-28');
    expect(next!.recurrence).toBe('monthly');
    expect(next!.notifiedOn).toBeNull();
    expect(next!.completedAt).toBeNull();
    expect(store.reminders).toHaveLength(2);
  });

  it('does not create a next occurrence when completing a one-off reminder', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('One-off bill', '2026-01-15');

    expect(store.completeReminder(reminder.id)).toBeNull();
    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.completedAt).toBeTruthy();
  });

  it('snoozes future reminders forward from their current due date', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Future bill', '2026-01-20');
    reminder.notifiedOn = '2026-01-20';
    const originalCreatedAt = reminder.createdAt;

    const snoozed = store.snoozeReminder(reminder.id, 1);

    expect(snoozed).toBeTruthy();
    expect(reminder.id).toBeTruthy();
    expect(reminder.createdAt).toBe(originalCreatedAt);
    expect(reminder.date).toBe('2026-01-21');
    expect(reminder.notifiedOn).toBeNull();
    expect(store.snoozeReminder(reminder.id, 7)!.date).toBe('2026-01-28');
  });

  it('snoozes due and overdue reminders forward from today', () => {
    createTestPinia();
    const store = useReminderStore();
    const overdue = store.addReminder('Late bill', '2026-01-10');
    const dueToday = store.addReminder('Today bill', '2026-01-15');

    expect(store.snoozeReminder(overdue.id, 1)!.date).toBe('2026-01-16');
    expect(store.snoozeReminder(dueToday.id, 7)!.date).toBe('2026-01-22');
    expect(store.overdueReminders).toHaveLength(0);
    expect(store.upcomingReminders.map((item) => item.description)).toEqual([
      'Late bill',
      'Today bill',
    ]);
  });

  it('snoozes a reminder to a chosen date and resets its notification marker', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-20', 'monthly');
    reminder.notifiedOn = '2026-01-20';
    store.completeReminder(reminder.id);
    const next = store.reminders[1]!;
    next.notifiedOn = '2026-02-20';

    const snoozed = store.snoozeReminderToDate(next.id, '2026-03-05');

    expect(snoozed).toBe(next);
    expect(snoozed!.id).toBe(next.id);
    expect(snoozed!.date).toBe('2026-03-05');
    expect(snoozed!.notifiedOn).toBeNull();
    expect(snoozed!.recurrence).toBe('monthly');
    expect(store.reminders).toHaveLength(2);
    expect(store.snoozeReminderToDate('missing-id', '2026-03-05')).toBeNull();
    expect(() => store.snoozeReminderToDate(next.id, 'not-a-date')).toThrow(
      'Invalid reminder due date',
    );
  });

  it('preserves completion state when snoozing and rejects invalid snooze intervals', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-15');
    store.completeReminder(reminder.id);
    const originalCompletedAt = reminder.completedAt;

    const snoozed = store.snoozeReminder(reminder.id, 1);

    expect(snoozed!.id).toBe(reminder.id);
    expect(snoozed!.completedAt).toBe(originalCompletedAt);
    expect(snoozed!.date).toBe('2026-01-16');
    expect(store.completedReminders).toHaveLength(1);

    expect(store.snoozeReminder('missing-id', 1)).toBeNull();
    expect(() => store.snoozeReminder(reminder.id, 0)).toThrow('Invalid snooze interval');
    expect(() => store.snoozeReminder(reminder.id, -1)).toThrow('Invalid snooze interval');
    expect(() => store.snoozeReminder(reminder.id, 1.5)).toThrow('Invalid snooze interval');
  });

  it('moves a completed reminder out of the open lists', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-16');

    store.completeReminder(reminder.id);

    expect(store.upcomingReminders).toHaveLength(0);
    expect(store.overdueReminders).toHaveLength(0);
    expect(store.completedReminders.map((item) => item.description)).toEqual(['Pay card']);
    expect(store.completedReminders[0]!.completedAt).toBeTruthy();
  });

  it('reopens a completed reminder', () => {
    createTestPinia();
    const store = useReminderStore();
    const reminder = store.addReminder('Pay card', '2026-01-16');

    store.completeReminder(reminder.id);
    store.reopenReminder(reminder.id);

    expect(store.completedReminders).toHaveLength(0);
    expect(store.upcomingReminders.map((item) => item.description)).toEqual(['Pay card']);
    expect(store.reminders[0]!.completedAt).toBeNull();
  });

  it('sorts completed reminders newest first', () => {
    createTestPinia();
    const store = useReminderStore();
    const first = store.addReminder('First', '2026-01-16');
    const second = store.addReminder('Second', '2026-01-17');

    store.completeReminder(first.id);
    vi.setSystemTime(new Date('2026-01-15T13:00:00'));
    store.completeReminder(second.id);

    expect(store.completedReminders.map((item) => item.description)).toEqual(['Second', 'First']);
  });

  it('replaces reminders with validated backup data', () => {
    createTestPinia();
    const store = useReminderStore();
    store.addReminder('Old reminder', '2026-01-20');

    const restored: Reminder = {
      id: 'backup-reminder',
      date: '2026-01-22',
      description: 'Restored reminder',
      createdAt: '2026-01-15T12:00:00.000Z',
      completedAt: '2026-01-16T12:00:00.000Z',
      notifiedOn: '2026-01-22',
      recurrence: 'weekly',
    };
    store.replaceReminders([restored]);

    expect(store.reminders).toEqual([restored]);
    expect(store.completedReminders).toHaveLength(1);
    expect(store.reminders[0]!.notifiedOn).toBe('2026-01-22');
    store.$persist();
    expect(JSON.parse(localStorage.getItem(REMINDER_STORAGE_KEY) as string)).toEqual([restored]);
  });

  it('persists only the reminders array under the legacy key', () => {
    createTestPinia();
    const store = useReminderStore();

    store.addReminder('Persist me', '2026-01-20');
    store.$persist();

    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    expect(raw).toBeTruthy();

    const parsed = JSON.parse(raw as string);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].description).toBe('Persist me');
    expect(parsed[0].date).toBe('2026-01-20');
  });

  it('hydrates date-only values from the legacy array format', () => {
    const legacy = [createReminder('2026-01-20', 'Legacy reminder')];
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(legacy));

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.description).toBe('Legacy reminder');
    expect(store.reminders[0]!.date).toBe('2026-01-20');
  });

  it('hydrates from a wrapped state object', () => {
    const wrapped = {
      reminders: [createReminder('2026-01-20', 'Wrapped reminder')],
    };
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(wrapped));

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.description).toBe('Wrapped reminder');
  });

  it('drops malformed reminders during hydration', () => {
    const valid = createReminder('2026-01-20', 'Valid reminder');
    localStorage.setItem(
      REMINDER_STORAGE_KEY,
      JSON.stringify([
        valid,
        null,
        { ...valid, id: '' },
        { ...valid, id: 123 },
        { ...valid, date: '2026-02-31' },
        { ...valid, date: null },
        { ...valid, description: '   ' },
        { ...valid, description: 7 },
        'not a reminder',
      ]),
    );

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders).toEqual([valid]);
  });

  it('sanitizes malformed wrapped reminder state', () => {
    const wrapped = {
      reminders: [
        { ...createReminder('2026-01-20', 'Wrapped reminder'), completedAt: 12345 },
        { ...createReminder('2026-01-21', 'Invalid date'), date: 'not-a-date' },
      ],
    };
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(wrapped));

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders).toHaveLength(1);
    expect(store.reminders[0]!.description).toBe('Wrapped reminder');
    expect(store.reminders[0]!.completedAt).toBeNull();
    expect(store.completedReminders).toHaveLength(0);
  });

  it('hydrates an empty list when the persisted reminder shape is not a list', () => {
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify({ reminders: 'nope' }));

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders).toEqual([]);
  });

  it('migrates legacy ISO timestamps to local date-only values', () => {
    const legacyDate = new Date('2026-01-20T00:00:00').toISOString();
    const legacy = [
      {
        id: 'legacy',
        date: legacyDate,
        description: 'Legacy timestamp',
        createdAt: legacyDate,
      },
    ];
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(legacy));

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders[0]!.date).toBe('2026-01-20');
    expect(store.reminders[0]!.completedAt).toBeNull();
    expect(store.reminders[0]!.recurrence).toBe('none');
  });

  it('persists and hydrates recurrence schedules', () => {
    createTestPinia();
    const store = useReminderStore();
    store.addReminder('Monthly bill', '2026-01-20', 'monthly');
    store.$persist();

    const parsed = JSON.parse(localStorage.getItem(REMINDER_STORAGE_KEY) as string);
    expect(parsed[0].recurrence).toBe('monthly');

    createTestPinia();
    const hydrated = useReminderStore();
    expect(hydrated.reminders[0]!.recurrence).toBe('monthly');

    localStorage.setItem(
      REMINDER_STORAGE_KEY,
      JSON.stringify([
        {
          ...createReminder('2026-01-20', 'Legacy recurring'),
          recurrence: undefined,
        },
        { ...createReminder('2026-01-21', 'Invalid recurring'), recurrence: 'daily' },
      ]),
    );
    createTestPinia();
    const legacy = useReminderStore();
    expect(legacy.reminders.map((item) => item.recurrence)).toEqual(['none', 'none']);
  });

  it('notifies a due reminder once and records the notified date', () => {
    const originalNotification = globalThis.Notification;
    const notifications: Array<{ title: string; options?: NotificationOptions }> = [];
    class NotificationStub {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      constructor(title: string, options?: NotificationOptions) {
        notifications.push({ title, options });
      }
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      const reminder = store.addReminder('Pay card', '2026-01-15');

      expect(store.notifyDueReminders()).toBe(1);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]!.title).toBe('Reminder due today');
      expect(notifications[0]!.options?.body).toBe('Pay card');
      expect(reminder.notifiedOn).toBe('2026-01-15');

      expect(store.notifyDueReminders()).toBe(0);
      expect(notifications).toHaveLength(1);
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('notifies overdue reminders but not future reminders', () => {
    const originalNotification = globalThis.Notification;
    const notifications: Array<{ title: string; options?: NotificationOptions }> = [];
    class NotificationStub {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      constructor(title: string, options?: NotificationOptions) {
        notifications.push({ title, options });
      }
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      const overdue = store.addReminder('Late bill', '2026-01-14');
      const future = store.addReminder('Future bill', '2026-01-16');

      expect(store.notifyDueReminders()).toBe(1);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]!.title).toBe('Overdue reminder');
      expect(notifications[0]!.options?.body).toContain('Late bill was due on 2026-01-14');
      expect(overdue.notifiedOn).toBe('2026-01-14');
      expect(future.notifiedOn).toBeNull();
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('notifies a reminder that becomes due while the app stays open', () => {
    const originalNotification = globalThis.Notification;
    const notifications: string[] = [];
    class NotificationStub {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      constructor(title: string) {
        notifications.push(title);
      }
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      store.addReminder('Due tomorrow', '2026-01-16');

      vi.setSystemTime(new Date('2026-01-16T00:01:00'));
      vi.advanceTimersByTime(60_000);

      expect(notifications).toEqual(['Reminder due today']);
      expect(store.reminders[0]!.notifiedOn).toBe('2026-01-16');
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('requests notification permission explicitly and notifies once granted', async () => {
    const originalNotification = globalThis.Notification;
    const notifications: string[] = [];
    class NotificationStub {
      static permission: NotificationPermission = 'default';
      static requestPermission = vi.fn(async () => {
        NotificationStub.permission = 'granted';
        return 'granted' as NotificationPermission;
      });
      constructor(title: string) {
        notifications.push(title);
      }
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      store.addReminder('Pay card', '2026-01-15');

      expect(store.notificationPermission).toBe('default');
      expect(NotificationStub.requestPermission).not.toHaveBeenCalled();
      expect(notifications).toHaveLength(0);

      const permission = await store.requestNotificationPermission();

      expect(permission).toBe('granted');
      expect(NotificationStub.requestPermission).toHaveBeenCalledTimes(1);
      expect(store.notificationPermission).toBe('granted');
      expect(notifications).toEqual(['Reminder due today']);
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('reports denied notification permission without notifying', async () => {
    const originalNotification = globalThis.Notification;
    class NotificationStub {
      static permission: NotificationPermission = 'default';
      static requestPermission = vi.fn(async () => {
        NotificationStub.permission = 'denied';
        return 'denied' as NotificationPermission;
      });
      constructor() {
        throw new Error('Notifications should not be constructed when denied.');
      }
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      store.addReminder('Pay card', '2026-01-15');

      await store.requestNotificationPermission();

      expect(store.notificationPermission).toBe('denied');
      expect(store.notifyDueReminders()).toBe(0);
      expect(store.notificationError).toBe('');
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('handles browsers without the Notification API', async () => {
    const originalNotification = globalThis.Notification;
    vi.stubGlobal('Notification', undefined);

    try {
      createTestPinia();
      const store = useReminderStore();
      store.addReminder('Pay card', '2026-01-15');

      expect(store.notificationPermission).toBe('unsupported');
      expect(await store.requestNotificationPermission()).toBe('unsupported');
      expect(store.notifyDueReminders()).toBe(0);
      expect(store.notificationError).toBe('');
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('stores an error when showing a notification fails', () => {
    const originalNotification = globalThis.Notification;
    class NotificationStub {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      constructor() {
        throw new Error('Notification blocked');
      }
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      store.addReminder('Pay card', '2026-01-15');

      expect(store.notifyDueReminders()).toBe(0);
      expect(store.notificationError).toBe('Unable to show notifications in this browser.');
      expect(store.reminders[0]!.notifiedOn).toBeNull();
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('persists notifiedOn and hydrates it from storage', () => {
    const originalNotification = globalThis.Notification;
    class NotificationStub {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      constructor() {}
    }
    vi.stubGlobal('Notification', NotificationStub);

    try {
      createTestPinia();
      const store = useReminderStore();
      store.addReminder('Pay card', '2026-01-15');
      store.notifyDueReminders();
      store.$persist();

      const parsed = JSON.parse(localStorage.getItem(REMINDER_STORAGE_KEY) as string);
      expect(parsed[0].notifiedOn).toBe('2026-01-15');

      createTestPinia();
      const hydrated = useReminderStore();
      expect(hydrated.reminders[0]!.notifiedOn).toBe('2026-01-15');
    } finally {
      vi.stubGlobal('Notification', originalNotification);
    }
  });

  it('sanitizes a notifiedOn date that does not match the due date', () => {
    localStorage.setItem(
      REMINDER_STORAGE_KEY,
      JSON.stringify([
        {
          ...createReminder('2026-01-20', 'Mismatched notification'),
          notifiedOn: '2026-01-19',
        },
      ]),
    );

    createTestPinia();
    const store = useReminderStore();

    expect(store.reminders[0]!.notifiedOn).toBeNull();
  });
});
