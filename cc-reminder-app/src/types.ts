/** How often completing a reminder should create the next occurrence. */
export type ReminderRecurrence = 'none' | 'weekly' | 'monthly';

/** A saved reminder for a bill or task. */
export interface Reminder {
  /** Unique identifier (timestamp-based string). */
  id: string;
  /** Due date in YYYY-MM-DD format (local calendar date). */
  date: string;
  /** Short description of the reminder. */
  description: string;
  /** ISO 8601 date-time string for when the reminder was created. */
  createdAt: string;
  /** ISO 8601 date-time string for when it was completed, or null if open. */
  completedAt: string | null;
  /** Due date (YYYY-MM-DD) for which a due notification was sent, or null. */
  notifiedOn: string | null;
  /** Optional repeat schedule used when the reminder is completed. */
  recurrence: ReminderRecurrence;
}

/** A single parsed bank-statement row. */
export interface Transaction {
  /** Date in YYYY-MM-DD format. */
  date: string;
  /** Transaction description. */
  description: string;
  /** Amount in the account currency. */
  amount: number;
  /** Spending category (may be empty). */
  category: string;
}
