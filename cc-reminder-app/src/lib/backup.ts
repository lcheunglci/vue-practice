import type { Reminder, Transaction } from '../types';
import {
  isRecord,
  normalizePersistedReminders,
  normalizePersistedTransactions,
} from './validation';

/** Current backup schema version. Increment when the shape changes. */
export const BACKUP_VERSION = 1;

export interface BackupFile {
  version: number;
  exportedAt: string;
  reminders: Reminder[];
  transactions: Transaction[];
}

export interface BackupParseResult {
  backup: BackupFile | null;
  errors: string[];
}

/** Build a versioned backup containing both stores' data. */
export function createBackup(
  reminders: readonly Reminder[],
  transactions: readonly Transaction[],
): BackupFile {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    reminders: reminders.map((reminder) => ({ ...reminder })),
    transactions: transactions.map((transaction) => ({ ...transaction })),
  };
}

/** Serialize both stores into pretty-printed JSON for download. */
export function serializeBackup(
  reminders: readonly Reminder[],
  transactions: readonly Transaction[],
): string {
  return JSON.stringify(createBackup(reminders, transactions), null, 2);
}

/**
 * Parse and validate a backup JSON string. Malformed files, unsupported
 * versions, and arrays containing invalid entries are rejected as a whole so
 * importing can never partially corrupt the current stores.
 */
export function parseBackup(text: string): BackupParseResult {
  if (text.trim() === '') {
    return { backup: null, errors: ['Backup file is empty.'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { backup: null, errors: ['Backup file is not valid JSON.'] };
  }

  if (!isRecord(parsed)) {
    return { backup: null, errors: ['Backup file must contain a JSON object.'] };
  }

  const errors: string[] = [];

  if (typeof parsed.version !== 'number' || !Number.isInteger(parsed.version)) {
    errors.push('Backup file is missing a valid version.');
  } else if (parsed.version !== BACKUP_VERSION) {
    errors.push(
      `Unsupported backup version: ${parsed.version}. Expected version ${BACKUP_VERSION}.`,
    );
  }

  if (!Array.isArray(parsed.reminders)) {
    errors.push('Backup file reminders must be a list.');
  }
  if (!Array.isArray(parsed.transactions)) {
    errors.push('Backup file transactions must be a list.');
  }

  if (errors.length > 0) {
    return { backup: null, errors };
  }

  const rawReminders = parsed.reminders as unknown[];
  const rawTransactions = parsed.transactions as unknown[];
  const reminders = normalizePersistedReminders(rawReminders);
  const transactions = normalizePersistedTransactions(rawTransactions);

  const invalidReminderCount = rawReminders.length - reminders.length;
  if (invalidReminderCount > 0) {
    errors.push(
      invalidReminderCount === 1
        ? 'Backup file contains 1 invalid reminder entry.'
        : `Backup file contains ${invalidReminderCount} invalid reminder entries.`,
    );
  }

  const invalidTransactionCount = rawTransactions.length - transactions.length;
  if (invalidTransactionCount > 0) {
    errors.push(
      invalidTransactionCount === 1
        ? 'Backup file contains 1 invalid transaction entry.'
        : `Backup file contains ${invalidTransactionCount} invalid transaction entries.`,
    );
  }

  if (errors.length > 0) {
    return { backup: null, errors };
  }

  return {
    backup: {
      version: BACKUP_VERSION,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
      reminders,
      transactions,
    },
    errors: [],
  };
}
