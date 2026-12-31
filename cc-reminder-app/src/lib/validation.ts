import type { Reminder, ReminderRecurrence, Transaction } from '../types';
import { isValidDateKey, toDateKey } from './date';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isReminderRecurrence(value: unknown): value is ReminderRecurrence {
  return value === 'none' || value === 'weekly' || value === 'monthly';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalize a stored date to YYYY-MM-DD. Older versions stored ISO timestamps
 * at local midnight, so convert those using local time rather than slicing.
 */
export function normalizeDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (DATE_ONLY_REGEX.test(value)) return isValidDateKey(value) ? value : null;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : toDateKey(parsed);
}

export function normalizeReminder(value: unknown): Reminder | null {
  if (!isRecord(value)) return null;

  const { id, date, description, createdAt, completedAt, notifiedOn, recurrence } = value;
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

  // Only keep a notification marker that still matches the current due date.
  const normalizedNotifiedOn = notifiedOn === normalizedDate ? normalizedDate : null;

  return {
    id,
    date: normalizedDate,
    description,
    createdAt: typeof createdAt === 'string' ? createdAt : '',
    completedAt: normalizedCompletedAt,
    notifiedOn: normalizedNotifiedOn,
    recurrence: isReminderRecurrence(recurrence) ? recurrence : 'none',
  };
}

export function normalizePersistedReminders(value: unknown): Reminder[] {
  const entries = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.reminders)
      ? value.reminders
      : [];

  return entries
    .map((entry) => normalizeReminder(entry))
    .filter((entry): entry is Reminder => entry !== null);
}

export function normalizeTransaction(value: unknown): Transaction | null {
  if (!isRecord(value)) return null;

  const { date, description, amount, category } = value;
  if (!isValidDateKey(date)) return null;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  if (typeof description !== 'string' || typeof category !== 'string') return null;

  return { date, description, amount, category };
}

export function normalizePersistedTransactions(value: unknown): Transaction[] {
  const rows = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.transactions)
      ? value.transactions
      : [];

  return rows
    .map((row) => normalizeTransaction(row))
    .filter((row): row is Transaction => row !== null);
}
