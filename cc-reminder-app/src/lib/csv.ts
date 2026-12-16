import * as Papa from 'papaparse';
import type { Transaction } from '../types';

export type { Transaction } from '../types';

export interface ParseResult {
  data: Transaction[];
  errors: string[];
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT_REGEX = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const MIN_COLUMNS = 3;
const CSV_FIELDS = ['Date', 'Description', 'Amount', 'Category'];

/** Whether the value is a real calendar date in YYYY-MM-DD format. */
function isValidDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;

  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }

  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/**
 * Parse CSV text in the format: Date,Description,Amount,Category
 * - Uses Papa Parse so quoted fields, embedded commas, escaped quotes and CRLF
 *   line endings are handled correctly.
 * - Skips a header row if the first cell contains "date".
 * - Validates minimum column count, date format (YYYY-MM-DD) and numeric amount.
 * - Returns parsed rows plus every row-level validation error that was skipped.
 */
export function parseCSV(text: string): ParseResult {
  const { data: rows, errors: parseIssues } = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: 'greedy',
  });

  const data: Transaction[] = [];
  const errors: string[] = [];

  // Surface structural issues (e.g. unmatched quotes) reported by Papa Parse.
  // Delimiter warnings are ignored: auto-detection falls back to a comma,
  // which the column/date/amount validation below already handles.
  for (const parseError of parseIssues) {
    if (parseError.type === 'Quotes') {
      const rowNumber = typeof parseError.row === 'number' ? parseError.row + 1 : 1;
      errors.push(`Line ${rowNumber}: ${parseError.message}`);
    }
  }

  let startIndex = 0;
  const firstRow = rows[0];
  if (firstRow && (firstRow[0] ?? '').trim().toLowerCase().includes('date')) {
    startIndex = 1;
  }

  for (let i = startIndex; i < rows.length; i++) {
    const values = rows[i] ?? [];
    const lineNumber = i + 1;

    if (values.length < MIN_COLUMNS) {
      errors.push(`Line ${lineNumber}: Insufficient columns (need at least 3)`);
      continue;
    }

    const dateStr = (values[0] ?? '').trim();
    if (!isValidDate(dateStr)) {
      errors.push(`Line ${lineNumber}: Invalid date (expected a valid YYYY-MM-DD date)`);
      continue;
    }

    const amountText = (values[2] ?? '').trim();
    const amount = Number(amountText);
    if (!AMOUNT_REGEX.test(amountText) || !Number.isFinite(amount)) {
      errors.push(`Line ${lineNumber}: Invalid amount (must be a number)`);
      continue;
    }

    data.push({
      date: dateStr,
      description: (values[1] ?? '').trim(),
      amount,
      category: (values[3] ?? '').trim(),
    });
  }

  return { data, errors };
}

/** Short human-readable summary of how many rows were skipped. */
export function summarizeErrors(errors: string[]): string {
  if (errors.length === 0) return '';
  return errors.length === 1 ? '1 row was skipped' : `${errors.length} rows were skipped`;
}

/**
 * Serialize transactions back to CSV in the format parsed by {@link parseCSV}.
 * Papa Parse quotes fields containing commas, quotes or newlines, so exported
 * files can be imported again without corruption.
 */
export function transactionsToCSV(data: Transaction[]): string {
  return Papa.unparse<(string | number)[]>(
    {
      fields: CSV_FIELDS,
      data: data.map((row) => [row.date, row.description, row.amount, row.category]),
    },
    { newline: '\n' },
  );
}

/** Label used for transactions that have no category. */
export const UNCATEGORIZED_CATEGORY = 'Uncategorized';

/** Aggregate transaction amounts by category. */
export function aggregateByCategory(data: Transaction[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of data) {
    // Bucket blank categories instead of dropping them, so the category
    // totals always add up to the sum of every transaction amount.
    const category = row.category?.trim() || UNCATEGORIZED_CATEGORY;
    totals[category] = (totals[category] || 0) + row.amount;
  }
  return totals;
}
