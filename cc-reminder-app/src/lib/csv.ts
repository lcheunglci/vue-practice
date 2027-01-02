import * as Papa from 'papaparse';
import type { Transaction } from '../types';
import { parseDateText } from './date';

export type { Transaction } from '../types';

export interface ParseResult {
  data: Transaction[];
  errors: string[];
  warnings: string[];
}

export interface ParseCSVOptions {
  /** Existing statement rows used to flag likely duplicate imports. */
  existingTransactions?: Transaction[];
}

interface CsvColumnMapping {
  date: number;
  description: number;
  amount: number;
  debit: number;
  credit: number;
  category: number;
}

type HeaderField = keyof CsvColumnMapping;

const AMOUNT_REGEX = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const MIN_COLUMNS = 3;
const CSV_FIELDS = ['Date', 'Description', 'Amount', 'Category'];

const HEADER_ALIASES: Record<HeaderField, string[]> = {
  date: [
    'date',
    'transaction date',
    'trans date',
    'posted date',
    'post date',
    'posting date',
    'booking date',
    'value date',
    'date posted',
    'effective date',
    'posted',
  ],
  description: [
    'description',
    'transaction description',
    'memo',
    'narration',
    'narrative',
    'payee',
    'merchant',
    'name',
    'details',
    'transaction details',
    'particulars',
  ],
  amount: ['amount', 'transaction amount', 'total amount', 'total', 'value'],
  category: ['category', 'categories'],
  debit: [
    'debit',
    'debit amount',
    'amount debit',
    'withdrawal',
    'withdrawals',
    'paid out',
    'outflow',
    'money out',
  ],
  credit: [
    'credit',
    'credit amount',
    'amount credit',
    'deposit',
    'deposits',
    'paid in',
    'inflow',
    'money in',
  ],
};

const HEADER_FIELDS: HeaderField[] = [
  'date',
  'description',
  'amount',
  'debit',
  'credit',
  'category',
];

const DEFAULT_COLUMN_MAPPING: CsvColumnMapping = {
  date: 0,
  description: 1,
  amount: 2,
  debit: -1,
  credit: -1,
  category: 3,
};

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .toLowerCase();
}

function buildHeaderMapping(row: string[]): CsvColumnMapping | null {
  const headers = row.map((cell) => normalizeHeader(cell));
  const mapping: CsvColumnMapping = {
    date: -1,
    description: -1,
    amount: -1,
    debit: -1,
    credit: -1,
    category: -1,
  };

  for (const field of HEADER_FIELDS) {
    const aliases = HEADER_ALIASES[field];
    mapping[field] = headers.findIndex((header) => header !== '' && aliases.includes(header));
  }

  if (mapping.date === -1) return null;
  if (mapping.amount === -1 && mapping.debit === -1 && mapping.credit === -1) return null;
  return mapping;
}

function getCell(values: string[], index: number): string {
  if (index < 0) return '';
  return (values[index] ?? '').trim();
}

function getTransactionKey(row: Transaction): string {
  const description = row.description.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${row.date}|${description}|${row.amount}`;
}

function parseDebitCreditAmount(debitText: string, creditText: string): number | null {
  const hasDebit = debitText !== '';
  const hasCredit = creditText !== '';
  if (!hasDebit && !hasCredit) return null;

  const debit = hasDebit ? parseAmountText(debitText) : 0;
  const credit = hasCredit ? parseAmountText(creditText) : 0;
  if (debit === null || credit === null) return null;
  if (debit !== 0 && credit !== 0) return null;

  // Debits are spending (positive in this app); credits are income/refunds
  // (negative). Normalize the column sign so either bank convention works.
  if (debit !== 0) return Math.abs(debit);
  if (credit !== 0) return -Math.abs(credit);
  return 0;
}

/** Parse an amount field using the same strict rules as CSV import. */
export function parseAmountText(value: string): number | null {
  const text = value.trim();
  if (!AMOUNT_REGEX.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Parse CSV text with support for the standard Date,Description,Amount,Category
 * columns, common bank header aliases, reordered columns, and separate
 * debit/credit columns.
 * - Uses Papa Parse so quoted fields, embedded commas, escaped quotes and CRLF
 *   line endings are handled correctly.
 * - Detects a header row from date/amount header aliases (or a legacy first
 *   cell containing "date") and switches to the matching column order.
 * - Validates minimum column count, common date formats (normalized to
 *   YYYY-MM-DD) and numeric amounts (including debit/credit columns).
 * - Returns valid rows, skipped-row errors, and warnings for likely duplicates
 *   within the file or against existing transactions.
 */
export function parseCSV(text: string, options: ParseCSVOptions = {}): ParseResult {
  const { data: rows, errors: parseIssues } = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: 'greedy',
  });

  const data: Transaction[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const existingKeys = new Set(
    (options.existingTransactions ?? []).map((row) => getTransactionKey(row)),
  );
  const seenInFile = new Map<string, number>();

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
  let mapping = DEFAULT_COLUMN_MAPPING;
  const firstRow = rows[0];
  if (firstRow) {
    const headerMapping = buildHeaderMapping(firstRow);
    if (headerMapping) {
      startIndex = 1;
      mapping = headerMapping;
    } else if ((firstRow[0] ?? '').trim().toLowerCase().includes('date')) {
      startIndex = 1;
    }
  }

  for (let i = startIndex; i < rows.length; i++) {
    const values = rows[i] ?? [];
    const lineNumber = i + 1;

    if (values.length < MIN_COLUMNS) {
      errors.push(`Line ${lineNumber}: Insufficient columns (need at least 3)`);
      continue;
    }

    const dateStr = parseDateText(getCell(values, mapping.date));
    if (!dateStr) {
      errors.push(`Line ${lineNumber}: Invalid date (expected a valid calendar date)`);
      continue;
    }

    const amount =
      mapping.amount >= 0
        ? parseAmountText(getCell(values, mapping.amount))
        : parseDebitCreditAmount(getCell(values, mapping.debit), getCell(values, mapping.credit));
    if (amount === null) {
      errors.push(`Line ${lineNumber}: Invalid amount (must be a number)`);
      continue;
    }

    const row: Transaction = {
      date: dateStr,
      description: getCell(values, mapping.description),
      amount,
      category: getCell(values, mapping.category),
    };

    const key = getTransactionKey(row);
    const firstSeenLine = seenInFile.get(key);
    if (firstSeenLine !== undefined) {
      warnings.push(
        `Line ${lineNumber}: Possible duplicate of line ${firstSeenLine} in this file (${row.date}, "${row.description}", ${row.amount})`,
      );
    } else {
      seenInFile.set(key, lineNumber);
    }
    if (existingKeys.has(key)) {
      warnings.push(
        `Line ${lineNumber}: Possible duplicate of an existing transaction (${row.date}, "${row.description}", ${row.amount})`,
      );
    }

    data.push(row);
  }

  return { data, errors, warnings };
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
