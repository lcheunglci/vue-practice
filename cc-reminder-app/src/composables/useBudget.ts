import { ref } from 'vue'

// Chart.js components
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
} from 'chart.js'

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
)

export interface Transaction {
  date: string
  description: string
  amount: number
  category: string
}

export function useBudget() {
  const csvData = ref<Transaction[]>([])
  const spendingCategories = ref<Record<string, number>>({})
  const loading = ref(true)
  const csvError = ref('')

  // Sample CSV data for demonstration
  const sampleData = `Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,Utilities,89.99,Utilities
2026-01-10,Entertainment,45.00,Entertainment
2026-01-15,Groceries,180.00,Food
2026-01-20,Medical,120.75,Health
2026-01-25,Bill Payment,350.00,Finance
`

  const loadCSV = (file?: File) => {
    loading.value = true
    csvError.value = ''
    if (file) {
      const reader = new FileReader()
      reader.onload = (e) => {
        processCSV(e.target?.result as string)
      }
      reader.readAsText(file)
      return
    }

    // Fallback to sample data
    setTimeout(() => {
      const rows = sampleData.split('\n').slice(1)
      const data: Transaction[] = []
      for (const row of rows) {
        const values = row.split(',')
        if (values.length < 3) continue
        const amount = parseFloat(values[2] ?? '')
        if (isNaN(amount)) continue
        data.push({
          date: values[0]!,
          description: values[1]!,
          amount,
          category: values[3] ?? '',
        })
      }
      applyData(data)
    }, 500)
  }

  const processCSV = (text: string) => {
    const lines = text.split('\n')
    const data: Transaction[] = []
    let localCsvError = ''
    let startIndex = 0

    if (lines.length > 0 && lines[0]!.trim().toLowerCase().includes('date')) {
      startIndex = 1
    }

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i]!.trim()
      if (!line) continue

      const values = line.split(',')
      if (values.length < 3) {
        localCsvError = `Line ${i + 1}: Insufficient columns (need at least 3)`
        continue
      }

      const dateStr = values[0]!
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        localCsvError = `Line ${i + 1}: Invalid date format (expected YYYY-MM-DD)`
        continue
      }

      const amount = parseFloat(values[2] ?? '')
      if (isNaN(amount)) {
        localCsvError = `Line ${i + 1}: Invalid amount (must be a number)`
        continue
      }

      data.push({
        date: dateStr,
        description: values[1]!,
        amount,
        category: values[3] ?? '',
      })
    }

    applyData(data)
    csvError.value = localCsvError
  }

  const applyData = (data: Transaction[]) => {
    csvData.value = data
    spendingCategories.value = {}
    data.forEach((row) => {
      if (row.category) {
        spendingCategories.value[row.category] =
          (spendingCategories.value[row.category] || 0) + row.amount
      }
    })
    loading.value = false
  }

  const reset = () => {
    csvData.value = []
    spendingCategories.value = {}
    csvError.value = ''
    loading.value = true
  }

  const totalSpending = () =>
    Object.values(spendingCategories.value).reduce((sum, v) => sum + v, 0)

  return {
    csvData,
    spendingCategories,
    loading,
    csvError,
    loadCSV,
    processCSV,
    reset,
    totalSpending,
    sampleData,
  }
}
