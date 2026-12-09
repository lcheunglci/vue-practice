import * as Papa from 'papaparse'
import type { Transaction } from '../types'

export type { Transaction } from '../types'

export interface ParseResult {
  data: Transaction[]
  error: string
}

export interface BudgetParseResult extends ParseResult {
  categories: Record<string, number>
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const MIN_COLUMNS = 3
const CSV_FIELDS = ['Date', 'Description', 'Amount', 'Category']

/**
 * Parse CSV text in the format: Date,Description,Amount,Category
 * - Uses Papa Parse so quoted fields, embedded commas, escaped quotes and CRLF
 *   line endings are handled correctly.
 * - Skips a header row if the first cell contains "date".
 * - Validates minimum column count, date format (YYYY-MM-DD) and numeric amount.
 * - Returns parsed rows plus the last validation error (if any).
 */
export function parseCSV(text: string): ParseResult {
  const { data: rows, errors } = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: 'greedy',
  })

  const data: Transaction[] = []
  let error = ''

  // Surface structural issues (e.g. unmatched quotes) reported by Papa Parse.
  // Delimiter warnings are ignored: auto-detection falls back to a comma,
  // which the column/date/amount validation below already handles.
  const structuralError = errors.find((parseError) => parseError.type === 'Quotes')
  if (structuralError) {
    const rowNumber = typeof structuralError.row === 'number' ? structuralError.row + 1 : 1
    error = `Line ${rowNumber}: ${structuralError.message}`
  }

  let startIndex = 0
  const firstRow = rows[0]
  if (firstRow && (firstRow[0] ?? '').trim().toLowerCase().includes('date')) {
    startIndex = 1
  }

  for (let i = startIndex; i < rows.length; i++) {
    const values = rows[i] ?? []
    const lineNumber = i + 1

    if (values.length < MIN_COLUMNS) {
      error = `Line ${lineNumber}: Insufficient columns (need at least 3)`
      continue
    }

    const dateStr = (values[0] ?? '').trim()
    if (!DATE_REGEX.test(dateStr)) {
      error = `Line ${lineNumber}: Invalid date format (expected YYYY-MM-DD)`
      continue
    }

    const amount = Number.parseFloat((values[2] ?? '').trim())
    if (Number.isNaN(amount)) {
      error = `Line ${lineNumber}: Invalid amount (must be a number)`
      continue
    }

    data.push({
      date: dateStr,
      description: (values[1] ?? '').trim(),
      amount,
      category: (values[3] ?? '').trim(),
    })
  }

  return { data, error }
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
  )
}

/** Aggregate transaction amounts by category. */
export function aggregateByCategory(data: Transaction[]): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const row of data) {
    if (row.category) {
      totals[row.category] = (totals[row.category] || 0) + row.amount
    }
  }
  return totals
}

/**
 * Parse CSV text and derive category totals from the same parsed rows.
 * Keeps the table and summary consistent even when some rows are skipped.
 */
export function parseBudgetCSV(text: string): BudgetParseResult {
  const { data, error } = parseCSV(text)
  return { data, categories: aggregateByCategory(data), error }
}
