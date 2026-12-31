import { describe, it, expect } from 'vitest';
import type { Reminder, Transaction } from '../types';
import { BACKUP_VERSION, createBackup, parseBackup, serializeBackup } from '../lib/backup';

const reminder: Reminder = {
  id: 'reminder-1',
  date: '2026-01-20',
  description: 'Pay card',
  createdAt: '2026-01-15T12:00:00.000Z',
  completedAt: null,
  notifiedOn: null,
  recurrence: 'monthly',
};

const transaction: Transaction = {
  date: '2026-01-15',
  description: 'Groceries',
  amount: 150.5,
  category: 'Food',
};

describe('Backup format', () => {
  it('creates a versioned backup with copied arrays', () => {
    const backup = createBackup([reminder], [transaction]);

    expect(backup.version).toBe(BACKUP_VERSION);
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(backup.reminders).toEqual([reminder]);
    expect(backup.transactions).toEqual([transaction]);
    expect(backup.reminders[0]).not.toBe(reminder);
    expect(backup.transactions[0]).not.toBe(transaction);
  });

  it('serializes and parses both stores without data loss', () => {
    const json = serializeBackup([reminder], [transaction]);
    const result = parseBackup(json);

    expect(result.errors).toEqual([]);
    expect(result.backup?.version).toBe(BACKUP_VERSION);
    expect(result.backup?.reminders).toEqual([reminder]);
    expect(result.backup?.transactions).toEqual([transaction]);
  });

  it('normalizes legacy reminder dates and ignores invalid optional fields', () => {
    const result = parseBackup(
      JSON.stringify({
        version: BACKUP_VERSION,
        reminders: [
          {
            id: 'legacy',
            date: new Date('2026-01-20T00:00:00').toISOString(),
            description: 'Legacy reminder',
            completedAt: 123,
            notifiedOn: '2026-01-21',
          },
        ],
        transactions: [],
      }),
    );

    expect(result.errors).toEqual([]);
    expect(result.backup?.reminders).toEqual([
      {
        id: 'legacy',
        date: '2026-01-20',
        description: 'Legacy reminder',
        createdAt: '',
        completedAt: null,
        notifiedOn: null,
        recurrence: 'none',
      },
    ]);
  });

  it('normalizes missing or invalid recurrence values to none', () => {
    const result = parseBackup(
      JSON.stringify({
        version: BACKUP_VERSION,
        reminders: [
          {
            ...reminder,
            id: 'invalid-recurrence',
            recurrence: 'daily',
          },
        ],
        transactions: [],
      }),
    );

    expect(result.errors).toEqual([]);
    expect(result.backup?.reminders[0]!.recurrence).toBe('none');
  });

  it('rejects empty or malformed JSON', () => {
    expect(parseBackup('   ')).toEqual({
      backup: null,
      errors: ['Backup file is empty.'],
    });
    expect(parseBackup('{not json')).toEqual({
      backup: null,
      errors: ['Backup file is not valid JSON.'],
    });
  });

  it('rejects non-object JSON values', () => {
    expect(parseBackup('[]').errors).toEqual(['Backup file must contain a JSON object.']);
    expect(parseBackup('null').errors).toEqual(['Backup file must contain a JSON object.']);
  });

  it('validates the backup version', () => {
    const missing = parseBackup(JSON.stringify({ reminders: [], transactions: [] }));
    expect(missing.backup).toBeNull();
    expect(missing.errors).toEqual(['Backup file is missing a valid version.']);

    const unsupported = parseBackup(
      JSON.stringify({ version: 2, reminders: [], transactions: [] }),
    );
    expect(unsupported.backup).toBeNull();
    expect(unsupported.errors).toEqual([
      `Unsupported backup version: 2. Expected version ${BACKUP_VERSION}.`,
    ]);
  });

  it('requires reminders and transactions to be lists', () => {
    const result = parseBackup(
      JSON.stringify({ version: BACKUP_VERSION, reminders: {}, transactions: 'nope' }),
    );

    expect(result.backup).toBeNull();
    expect(result.errors).toEqual([
      'Backup file reminders must be a list.',
      'Backup file transactions must be a list.',
    ]);
  });

  it('rejects backups containing invalid reminder or transaction entries', () => {
    const result = parseBackup(
      JSON.stringify({
        version: BACKUP_VERSION,
        reminders: [reminder, { ...reminder, id: '' }, { ...reminder, date: '2026-02-31' }],
        transactions: [transaction, { ...transaction, amount: '150.5' }],
      }),
    );

    expect(result.backup).toBeNull();
    expect(result.errors).toEqual([
      'Backup file contains 2 invalid reminder entries.',
      'Backup file contains 1 invalid transaction entry.',
    ]);
  });
});
