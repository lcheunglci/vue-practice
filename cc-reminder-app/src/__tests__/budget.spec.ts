import { describe, it, expect } from 'vitest';
import { parseCSV, aggregateByCategory, summarizeErrors, transactionsToCSV } from '../lib/csv';

describe('parseCSV', () => {
  it('should parse sample data into transactions', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,Food\n2026-01-05,Utilities,89.99,Utilities',
    );
    expect(data).toHaveLength(2);
    expect(data[0]).toEqual({
      date: '2026-01-01',
      description: 'Groceries',
      amount: 150.5,
      category: 'Food',
    });
    expect(errors).toEqual([]);
  });

  it('should skip a header row that contains "date"', () => {
    const { data } = parseCSV('Date,Description,Amount,Category\n2026-01-15,Groceries,180.00,Food');
    expect(data).toHaveLength(1);
    expect(data[0]!.date).toBe('2026-01-15');
  });

  it('should not treat a data-only CSV as having a header', () => {
    const { data, errors } = parseCSV('2026-01-15,Groceries,180.00,Food');
    expect(data).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it('should report an error for insufficient columns', () => {
    const { data, errors } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries');
    expect(data).toHaveLength(0);
    expect(errors.join(' ')).toContain('Insufficient columns');
  });

  it('should report an error for an invalid date format', () => {
    const { errors } = parseCSV('Date,Description,Amount\nnot-a-date,Groceries,100,Food');
    expect(errors.join(' ')).toContain('Invalid date');
  });

  it('should report an error for an impossible calendar date', () => {
    const { errors } = parseCSV('Date,Description,Amount,Category\n2026-02-31,Groceries,100,Food');
    expect(errors.join(' ')).toContain('Invalid date');
  });

  it('should accept a valid leap day and reject a non-leap one', () => {
    const leap = parseCSV('Date,Description,Amount,Category\n2024-02-29,Groceries,100,Food');
    const nonLeap = parseCSV('Date,Description,Amount,Category\n2025-02-29,Groceries,100,Food');

    expect(leap.data).toHaveLength(1);
    expect(leap.errors).toEqual([]);
    expect(nonLeap.data).toHaveLength(0);
    expect(nonLeap.errors.join(' ')).toContain('Invalid date');
  });

  it('should report an error for a non-numeric amount', () => {
    const { errors } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,abc,Food');
    expect(errors.join(' ')).toContain('Invalid amount');
  });

  it('should reject amounts with trailing characters', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Groceries,12abc,Food',
    );
    expect(data).toHaveLength(0);
    expect(errors.join(' ')).toContain('Invalid amount');
  });

  it('should reject thousands separators instead of truncating them', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Groceries,"1,234.56",Food',
    );
    expect(data).toHaveLength(0);
    expect(errors.join(' ')).toContain('Invalid amount');
  });

  it('should reject an empty amount', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Groceries,,Food',
    );
    expect(data).toHaveLength(0);
    expect(errors.join(' ')).toContain('Invalid amount');
  });

  it('should accept negative and decimal amounts', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,Refund,-45.00,Income\n2026-01-02,Snack,.99,Food',
    );
    expect(errors).toEqual([]);
    expect(data.map((row) => row.amount)).toEqual([-45, 0.99]);
  });

  it('should return empty data with no error for empty text', () => {
    const { data, errors } = parseCSV('');
    expect(data).toHaveLength(0);
    expect(errors).toEqual([]);
  });

  it('should return empty data for a header-only CSV', () => {
    const { data, errors } = parseCSV('Date,Description,Amount,Category');
    expect(data).toHaveLength(0);
    expect(errors).toEqual([]);
  });

  it('should ignore blank lines', () => {
    const { data } = parseCSV(
      'Date,Description,Amount,Category\n\n2026-01-01,Groceries,150.50,Food\n',
    );
    expect(data).toHaveLength(1);
  });

  it('should handle extra columns gracefully', () => {
    const { data } = parseCSV(
      'Date,Description,Amount,Category,Notes\n2026-01-01,Groceries,150.50,Food,extra',
    );
    expect(data).toHaveLength(1);
    expect(data[0]!.category).toBe('Food');
  });

  it('should default a missing category to an empty string', () => {
    const { data } = parseCSV('Date,Description,Amount\n2026-01-01,Groceries,150.50');
    expect(data).toHaveLength(1);
    expect(data[0]!.category).toBe('');
  });

  it('should parse quoted fields containing commas', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,"AMAZON MKTPLACE PMTS, SEATTLE WA",42.99,Shopping',
    );
    expect(errors).toEqual([]);
    expect(data).toHaveLength(1);
    expect(data[0]).toEqual({
      date: '2026-01-01',
      description: 'AMAZON MKTPLACE PMTS, SEATTLE WA',
      amount: 42.99,
      category: 'Shopping',
    });
  });

  it('should parse escaped quotes inside quoted fields', () => {
    const { data } = parseCSV(
      'Date,Description,Amount,Category\n2026-01-01,"Coffee ""To Go""",4.50,Dining',
    );
    expect(data).toHaveLength(1);
    expect(data[0]!.description).toBe('Coffee "To Go"');
  });

  it('should parse CRLF line endings', () => {
    const { data, errors } = parseCSV(
      'Date,Description,Amount,Category\r\n2026-01-01,Groceries,150.50,Food\r\n2026-01-05,Utilities,89.99,Utilities\r\n',
    );
    expect(errors).toEqual([]);
    expect(data).toHaveLength(2);
    expect(data[1]!.description).toBe('Utilities');
  });

  it('should not treat a data row with "date" in the description as a header', () => {
    const { data } = parseCSV('2026-01-01,Date night,50.00,Dining');
    expect(data).toHaveLength(1);
    expect(data[0]!.description).toBe('Date night');
  });

  it('should parse the full sample data set', () => {
    const sample = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities
2026-01-10,Entertainment,45.00,Entertainment
2026-01-15,Groceries,180.00,Food
2026-01-20,Medical,120.75,Health
2026-01-25,Bill Payment,350.00,Finance`;
    const { data, errors } = parseCSV(sample);
    expect(data).toHaveLength(6);
    expect(data[0]!.description).toBe('Groceries');
    expect(data[0]!.amount).toBe(150.5);
    expect(errors).toEqual([]);
  });

  it('should report every invalid row instead of only the last', () => {
    const { data, errors } = parseCSV(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
not-a-date,Broken,10.00,Other
2026-01-03,Broken amount,abc,Other
2026-02-31,Broken date,10.00,Other`);

    expect(data).toHaveLength(1);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toContain('Line 3: Invalid date');
    expect(errors[1]).toContain('Line 4: Invalid amount');
    expect(errors[2]).toContain('Line 5: Invalid date');
  });

  it('maps reordered header aliases to the standard transaction fields', () => {
    const { data, errors, warnings } = parseCSV(`Posted Date,Merchant,Category,Amount,Memo
01/15/2026,Coffee Shop,Food,4.50,Morning latte`);

    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(data).toEqual([
      { date: '2026-01-15', description: 'Coffee Shop', amount: 4.5, category: 'Food' },
    ]);
  });

  it('supports separate debit and credit columns', () => {
    const { data, errors } = parseCSV(`Transaction Date,Description,Debit,Credit,Category
2026-01-01,Groceries,150.50,,Food
2026-01-02,Refund,,20.00,Income
2026-01-03,Zero,0.00,0.00,Other
2026-01-04,Both,5.00,5.00,Other
2026-01-05,Blank,,,Other`);

    expect(data).toEqual([
      { date: '2026-01-01', description: 'Groceries', amount: 150.5, category: 'Food' },
      { date: '2026-01-02', description: 'Refund', amount: -20, category: 'Income' },
      { date: '2026-01-03', description: 'Zero', amount: 0, category: 'Other' },
    ]);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('Line 5: Invalid amount');
    expect(errors[1]).toContain('Line 6: Invalid amount');
  });

  it('normalizes common bank date formats while rejecting impossible dates', () => {
    const { data, errors } = parseCSV(`Date,Description,Amount,Category
1/5/2026,Slash date,1.00,Food
2026/02/03,Year first slash,2.00,Food
25/12/2026,Day first,3.00,Food
"Jan 6, 2026",Month name,4.00,Food
06-Jan-2026,Hyphen month,5.00,Food
20260207,Compact,6.00,Food
02/30/2026,Impossible,7.00,Food`);

    expect(data.map((row) => row.date)).toEqual([
      '2026-01-05',
      '2026-02-03',
      '2026-12-25',
      '2026-01-06',
      '2026-01-06',
      '2026-02-07',
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Line 8: Invalid date');
  });

  it('warns about likely duplicate rows within the file without dropping them', () => {
    const { data, errors, warnings } = parseCSV(`Date,Description,Amount,Category
2026-01-01,Coffee,4.50,Food
2026-01-01,  coffee  ,4.50,Dining
2026-01-01,Coffee,5.50,Food
2026-01-02,Lunch,10.00,Food`);

    expect(errors).toEqual([]);
    expect(data).toHaveLength(4);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Line 3: Possible duplicate of line 2');
  });

  it('warns about likely duplicates against existing statement transactions', () => {
    const existingTransactions = [
      { date: '2026-01-01', description: 'Coffee', amount: 4.5, category: 'Food' },
    ];
    const { errors, warnings } = parseCSV(
      `Date,Description,Amount,Category
2026-01-01,Coffee,4.50,Food
2026-01-02,Lunch,10.00,Food`,
      { existingTransactions },
    );

    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Line 2: Possible duplicate of an existing transaction');
    expect(warnings[0]).toContain('Coffee');
  });
});

describe('summarizeErrors', () => {
  it('should return an empty string when there are no errors', () => {
    expect(summarizeErrors([])).toBe('');
  });

  it('should use the singular form for one skipped row', () => {
    expect(summarizeErrors(['Line 2: Invalid date'])).toBe('1 row was skipped');
  });

  it('should count multiple skipped rows', () => {
    expect(summarizeErrors(['a', 'b', 'c'])).toBe('3 rows were skipped');
  });
});

describe('aggregateByCategory', () => {
  it('should sum amounts per category', () => {
    const { data } = parseCSV(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-15,Groceries,180.00,Food
2026-01-05,Utilities,89.99,Utilities`);
    const totals = aggregateByCategory(data);
    expect(totals.Food).toBeCloseTo(330.5);
    expect(totals.Utilities).toBeCloseTo(89.99);
  });

  it('should bucket rows without a category under Uncategorized', () => {
    const { data } = parseCSV('Date,Description,Amount,Category\n2026-01-01,Groceries,150.50,');
    const totals = aggregateByCategory(data);
    expect(totals).toEqual({ Uncategorized: 150.5 });
  });

  it('should keep category totals equal to the sum of all amounts', () => {
    const { data } = parseCSV(`Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-02,Mystery,25.00,
2026-01-03,Snack,4.50,Dining`);
    const totals = aggregateByCategory(data);

    const categorizedTotal = Object.values(totals).reduce((sum, amount) => sum + amount, 0);
    const transactionsTotal = data.reduce((sum, row) => sum + row.amount, 0);
    expect(categorizedTotal).toBeCloseTo(transactionsTotal);
  });

  it('should return an empty object for no data', () => {
    expect(aggregateByCategory([])).toEqual({});
  });
});

describe('transactionsToCSV', () => {
  it('should quote fields containing commas', () => {
    const csv = transactionsToCSV([
      {
        date: '2026-01-01',
        description: 'AMAZON MKTPLACE PMTS, SEATTLE WA',
        amount: 42.99,
        category: 'Shopping',
      },
    ]);

    expect(csv).toContain('"AMAZON MKTPLACE PMTS, SEATTLE WA"');
  });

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
    ];

    const { data, errors } = parseCSV(transactionsToCSV(original));

    expect(errors).toEqual([]);
    expect(data).toEqual(original);
  });

  it('should include the header row for empty data', () => {
    expect(transactionsToCSV([])).toBe('Date,Description,Amount,Category\n');
  });
});
