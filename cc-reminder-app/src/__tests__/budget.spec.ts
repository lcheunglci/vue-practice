import { describe, it, expect } from 'vitest'
import { parseCSV, aggregateByCategory, parseBudgetCSV, transactionsToCSV } from '../lib/csv'

describe('parseCSV', () => {
  it('should parse sample data into transactions', () => {
    const { data, error } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,Food\n2026-01-05,Utilities,89.99,Utilities',
    )
    expect(data).toHaveLength(2)
    expect(data[0]).toEqual({
      date: '2026-01-01',
      description: 'Groceries',
      amount: 150.5,
      category: 'Food',
    })
    expect(error).toBe('')
  })

  it('should skip a header row that contains "date"', () => {
    const { data } = parseCSV('Date,Description,Amount,Category\n2026-01-15,Groceries,180.00,Food')
    expect(data).toHaveLength(1)
    expect(data[0]!.date).toBe('2026-01-15')
  })

  it('should not treat a data-only CSV as having a header', () => {
    const { data, error } = parseCSV('2026-01-15,Groceries,180.00,Food')
    expect(data).toHaveLength(1)
    expect(error).toBe('')
  })

  it('should report an error for insufficient columns', () => {
    const { data, error } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries')
    expect(data).toHaveLength(0)
    expect(error).toContain('Insufficient columns')
  })

  it('should report an error for an invalid date format', () => {
    const { error } = parseCSV('Date,Description,Amount\nnot-a-date,Groceries,100,Food')
    expect(error).toContain('Invalid date')
  })

  it('should report an error for an impossible calendar date', () => {
    const { error } = parseCSV('Date,Description,Amount,Category\n2026-02-31,Groceries,100,Food')
    expect(error).toContain('Invalid date')
  })

  it('should accept a valid leap day and reject a non-leap one', () => {
    const leap = parseCSV('Date,Description,Amount,Category\n2024-02-29,Groceries,100,Food')
    const nonLeap = parseCSV('Date,Description,Amount,Category\n2025-02-29,Groceries,100,Food')

    expect(leap.data).toHaveLength(1)
    expect(leap.error).toBe('')
    expect(nonLeap.data).toHaveLength(0)
    expect(nonLeap.error).toContain('Invalid date')
  })

  it('should report an error for a non-numeric amount', () => {
    const { error } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,abc,Food')
    expect(error).toContain('Invalid amount')
  })

  it('should reject amounts with trailing characters', () => {
    const { data, error } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,12abc,Food')
    expect(data).toHaveLength(0)
    expect(error).toContain('Invalid amount')
  })

  it('should reject thousands separators instead of truncating them', () => {
    const { data, error } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Groceries,"1,234.56",Food',
    )
    expect(data).toHaveLength(0)
    expect(error).toContain('Invalid amount')
  })

  it('should reject an empty amount', () => {
    const { data, error } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,,Food')
    expect(data).toHaveLength(0)
    expect(error).toContain('Invalid amount')
  })

  it('should accept negative and decimal amounts', () => {
    const { data, error } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Refund,-45.00,Income\n2026-01-02,Snack,.99,Food',
    )
    expect(error).toBe('')
    expect(data.map((row) => row.amount)).toEqual([-45, 0.99])
  })

  it('should return empty data with no error for empty text', () => {
    const { data, error } = parseCSV('')
    expect(data).toHaveLength(0)
    expect(error).toBe('')
  })

  it('should return empty data for a header-only CSV', () => {
    const { data, error } = parseCSV('Date,Description,Amount,Category')
    expect(data).toHaveLength(0)
    expect(error).toBe('')
  })

  it('should ignore blank lines', () => {
    const { data } = parseCSV('Date,Description,Amount,Category\n\n2026-01-01,Groceries,150.50,Food\n')
    expect(data).toHaveLength(1)
  })

  it('should handle extra columns gracefully', () => {
    const { data } = parseCSV('Date,Description,Amount,Category,Notes\n2026-01-01,Groceries,150.50,Food,extra')
    expect(data).toHaveLength(1)
    expect(data[0]!.category).toBe('Food')
  })

  it('should default a missing category to an empty string', () => {
    const { data } = parseCSV('Date,Description,Amount\n2026-01-01,Groceries,150.50')
    expect(data).toHaveLength(1)
    expect(data[0]!.category).toBe('')
  })

  it('should parse quoted fields containing commas', () => {
    const { data, error } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,"AMAZON MKTPLACE PMTS, SEATTLE WA",42.99,Shopping',
    )
    expect(error).toBe('')
    expect(data).toHaveLength(1)
    expect(data[0]).toEqual({
      date: '2026-01-01',
      description: 'AMAZON MKTPLACE PMTS, SEATTLE WA',
      amount: 42.99,
      category: 'Shopping',
    })
  })

  it('should parse escaped quotes inside quoted fields', () => {
    const { data } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,"Coffee ""To Go""",4.50,Dining',
    )
    expect(data).toHaveLength(1)
    expect(data[0]!.description).toBe('Coffee "To Go"')
  })

  it('should parse CRLF line endings', () => {
    const { data, error } = parseCSV(
      'Date,Description,Amount,Category\r\n2026-01-01,Groceries,150.50,Food\r\n2026-01-05,Utilities,89.99,Utilities\r\n',
    )
    expect(error).toBe('')
    expect(data).toHaveLength(2)
    expect(data[1]!.description).toBe('Utilities')
  })

  it('should not treat a data row with "date" in the description as a header', () => {
    const { data } = parseCSV('2026-01-01,Date night,50.00,Dining')
    expect(data).toHaveLength(1)
    expect(data[0]!.description).toBe('Date night')
  })

  it('should parse the full sample data set', () => {
    const sample = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities
2026-01-10,Entertainment,45.00,Entertainment
2026-01-15,Groceries,180.00,Food
2026-01-20,Medical,120.75,Health
2026-01-25,Bill Payment,350.00,Finance`
    const { data, error } = parseCSV(sample)
    expect(data).toHaveLength(6)
    expect(data[0]!.description).toBe('Groceries')
    expect(data[0]!.amount).toBe(150.5)
    expect(error).toBe('')
  })
})

describe('aggregateByCategory', () => {
  it('should sum amounts per category', () => {
    const { data } = parseCSV(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-15,Groceries,180.00,Food
2026-01-05,Utilities,89.99,Utilities`)
    const totals = aggregateByCategory(data)
    expect(totals.Food).toBeCloseTo(330.5)
    expect(totals.Utilities).toBeCloseTo(89.99)
  })

  it('should ignore rows without a category', () => {
    const { data } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,')
    const totals = aggregateByCategory(data)
    expect(Object.keys(totals)).toHaveLength(0)
  })

  it('should return an empty object for no data', () => {
    expect(aggregateByCategory([])).toEqual({})
  })
})

describe('parseBudgetCSV', () => {
  it('should derive category totals from the same rows as the table', () => {
    const { data, categories, error } = parseBudgetCSV(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities`)

    expect(error).toBe('')
    expect(data).toHaveLength(2)
    expect(categories).toEqual({ Food: 150.5, Utilities: 89.99 })
  })

  it('should still derive totals from valid rows when another row is invalid', () => {
    const { data, categories, error } = parseBudgetCSV(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
not-a-date,Broken,10.00,Other`)

    expect(error).toContain('Invalid date')
    expect(data).toHaveLength(1)
    expect(categories).toEqual({ Food: 150.5 })
  })
})

describe('transactionsToCSV', () => {
  it('should quote fields containing commas', () => {
    const csv = transactionsToCSV([
      {
        date: '2026-01-01',
        description: 'AMAZON MKTPLACE PMTS, SEATTLE WA',
        amount: 42.99,
        category: 'Shopping',
      },
    ])

    expect(csv).toContain('"AMAZON MKTPLACE PMTS, SEATTLE WA"')
  })

  it('should round-trip transactions through parseCSV', () => {
    const original = [
      {
        date: '2026-01-01',
        description: 'AMAZON MKTPLACE PMTS, SEATTLE WA',
        amount: 42.99,
        category: 'Shopping',
      },
      {
        date: '2026-01-05',
        description: 'Coffee "To Go"',
        amount: 4.5,
        category: 'Dining',
      },
    ]

    const { data, error } = parseCSV(transactionsToCSV(original))

    expect(error).toBe('')
    expect(data).toEqual(original)
  })

  it('should include the header row for empty data', () => {
    expect(transactionsToCSV([])).toBe('Date,Description,Amount,Category\n')
  })
})
