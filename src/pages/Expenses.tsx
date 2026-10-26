import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Expense = {
  id: string
  description: string
  amount: number
  category: string
  expense_date: string
  notes: string | null
}

const categories = [
  'Rent',
  'Transportation',
  'Utilities',
  'Employee Payments',
  'Supplies',
  'Other',
]

export default function Expenses() {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('Other')
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10),
  )
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadExpenses = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data, error } = await supabase
      .from('expenses')
      .select('id, description, amount, category, expense_date, notes')
      .order('expense_date', { ascending: false })
      .limit(200)

    if (error) {
      setError(error.message)
    } else {
      setExpenses((data ?? []) as Expense[])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadExpenses()
  }, [loadExpenses])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    const parsedAmount = Number(amount)

    if (!description.trim()) {
      setError('Enter an expense description.')
      return
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter an amount greater than zero.')
      return
    }

    setSaving(true)

    const { error: saveError } = await supabase.rpc('record_expense', {
      p_description: description.trim(),
      p_amount: parsedAmount,
      p_category: category,
      p_expense_date: new Date(`${expenseDate}T12:00:00`).toISOString(),
      p_notes: notes.trim() || null,
    })

    setSaving(false)

    if (saveError) {
      setError(saveError.message)
      return
    }

    setDescription('')
    setAmount('')
    setCategory('Other')
    setNotes('')
    setMessage('Expense recorded successfully.')
    await loadExpenses()
  }

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <h1>Expenses</h1>
          <p>Record and review shop operating expenses.</p>
        </div>
      </header>

      <section className="panel">
        <h2>Record expense</h2>

        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            Description
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Shop rent"
              required
            />
          </label>

          <label>
            Amount (ETB)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </label>

          <label>
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label>
            Expense date
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />
          </label>

          <label className="full-width">
            Notes (optional)
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
            />
          </label>

          {error && <p className="error-message">{error}</p>}
          {message && <p className="success-message">{message}</p>}

          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Record expense'}
          </button>
        </form>
      </section>

      <section className="panel">
        <h2>Recent expenses</h2>

        {loading ? (
          <p>Loading expenses…</p>
        ) : error && expenses.length === 0 ? (
          <p className="error-message">{error}</p>
        ) : expenses.length === 0 ? (
          <p>No expenses recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{new Date(expense.expense_date).toLocaleDateString()}</td>
                    <td>{expense.description}</td>
                    <td>{expense.category}</td>
                    <td>
                      {Number(expense.amount).toLocaleString()} ETB
                    </td>
                    <td>{expense.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  )
}