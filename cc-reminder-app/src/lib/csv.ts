export interface Transaction {
  date: string
  description: string
  amount: number
  category: string
}

export interface ParseResult {
  data: Transaction[]
  error: string
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

/**
 * Parse CSV text in the format: Date,Description,Amount,Category
 * - Skips a header row if the first line contains "date".
 * - Validates minimum column count, date format (YYYY-MM-DD) and numeric amount.
 * - Returns parsed rows plus the last validation error (if any).
 */
export function parseCSV(text: string): ParseResult {
  const lines = text.split('\n')
  const data: Transaction[] = []
  let error = ''
  let startIndex = 0

  if (lines.length > 0 && lines[0]!.trim().toLowerCase().includes('date')) {
    startIndex = 1
  }

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i]!.trim()
    if (!line) continue

    const values = line.split(',')

    if (values.length < 3) {
      error = `Line ${i + 1}: Insufficient columns (need at least 3)`
      continue
    }

    const dateStr = values[0]!
    if (!DATE_REGEX.test(dateStr)) {
      error = `Line ${i + 1}: Invalid date format (expected YYYY-MM-DD)`
      continue
    }

    const amount = parseFloat(values[2] ?? '')
    if (isNaN(amount)) {
      error = `Line ${i + 1}: Invalid amount (must be a number)`
      continue
    }

    data.push({
      date: dateStr,
      description: values[1]!,
      amount,
      category: values[3] ?? '',
    })
  }

  return { data, error }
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
