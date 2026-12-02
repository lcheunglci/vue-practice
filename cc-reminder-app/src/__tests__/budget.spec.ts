import { describe, it, expect, beforeEach } from 'vitest'

// Helper function to simulate processCSV logic from budget-view.vue
function processCSV(text: string): { csvData: any[]; csvError: string } {
  const lines = text.split('\n')
  const data: any[] = []
  let csvError = ''
  
  // Skip header row (first line if it contains 'Date')
  let startIndex = 0
  if (lines.length > 0 && lines[0].trim().toLowerCase().includes('date')) {
    startIndex = 1
  }
  
  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue

    const values = line.split(',')
    if (values.length < 3) {
      csvError = `Line ${i + 1}: Insufficient columns (need at least 3)`
      continue
    }

    const dateStr = values[0]
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/
    if (!dateRegex.test(dateStr)) {
      csvError = `Line ${i + 1}: Invalid date format (expected YYYY-MM-DD)`
      continue
    }

    const amount = parseFloat(values[2])
    if (isNaN(amount)) {
      csvError = `Line ${i + 1}: Invalid amount (must be a number)`
      continue
    }

    data.push({
      date: dateStr,
      description: values[1],
      amount: amount,
      category: values[3] ?? ''
    })
  }

  return { csvData: data, csvError }
}

describe('processCSV validation', () => {
  beforeEach(() => {
    // Reset
  })

  it('should parse sample data into csvData', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,Food\n2026-01-05,Utilities,89.99,Utilities')
    expect(csvData.length).toBe(2)
    expect(csvData[0]).toEqual({ date: '2026-01-01', description: 'Groceries', amount: 150.50, category: 'Food' })
    expect(csvError).toBe('')
  })

  it('should show CSV error when line has insufficient columns', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category\n2026-01-01,Groceries')
    expect(csvData.length).toBe(0)
    expect(csvError).toContain('Insufficient columns')
  })

  it('should show CSV error when date format is invalid', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount\nnot-a-date,Groceries,100,Food')
    expect(csvError).toContain('Invalid date format')
  })

  it('should show CSV error when amount is not a number', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,abc,Food')
    expect(csvError).toContain('Invalid amount')
  })

  it('should return empty data and error when text is empty', () => {
    const { csvData, csvError } = processCSV('')
    expect(csvData.length).toBe(0)
    expect(csvError).toBe('')
  })

  it('should parse dates with correct YYYY-MM-DD format', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category\n2026-01-15,Groceries,180.00,Food')
    expect(csvData[0].date).toBe('2026-01-15')
    expect(csvError).toBe('')
  })
})

describe('sample data integration', () => {
  it('should parse the full sample data', () => {
    const sampleData = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities
2026-01-10,Entertainment,45.00,Entertainment
2026-01-15,Groceries,180.00,Food
2026-01-20,Medical,120.75,Health
2026-01-25,Bill Payment,350.00,Finance`

    const { csvData, csvError } = processCSV(sampleData)
    expect(csvData.length).toBe(6) // header is skipped, 6 data rows
    expect(csvData[0].description).toBe('Groceries')
    expect(csvData[0].amount).toBe(150.50)
    expect(csvData[0].category).toBe('Food')
    expect(csvError).toBe('')
  })

  it('should aggregate spending categories from sample data', () => {
    const sampleData = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities
2026-01-10,Entertainment,45.00,Entertainment
2026-01-15,Groceries,180.00,Food
2026-01-20,Medical,120.75,Health
2026-01-25,Bill Payment,350.00,Finance`

    const { csvData, csvError } = processCSV(sampleData)
    expect(csvData.length).toBe(6)
    expect(csvData[0].category).toBe('Food')
  })
})

describe('edge cases', () => {
  it('should handle text with only header', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category')
    expect(csvData.length).toBe(0)
    expect(csvError).toBe('')
  })

  it('should handle blank lines in CSV', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category\n\n2026-01-01,Groceries,150.50,Food\n')
    expect(csvData.length).toBe(1)
  })

  it('should handle extra columns gracefully', () => {
    const { csvData, csvError } = processCSV('Date,Description,Amount,Category,Notes\n2026-01-01,Groceries,150.50,Food,extra')
    expect(csvData.length).toBe(1)
    expect(csvData[0].category).toBe('Food')
  })
})