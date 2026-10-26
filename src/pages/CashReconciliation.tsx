import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Reconciliation = {
  id: string
  period_start: string
  period_end: string
  expected_cash: number
  actual_cash: number
  difference: number
  notes: string | null
  created_at: string
}

function CashReconciliation() {
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')
  const [actualCash, setActualCash] = useState('')
  const [notes, setNotes] = useState('')
  const [records, setRecords] = useState<Reconciliation[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const formatMoney = (value: number) =>
    new Intl.NumberFormat('en-ET', {
      style: 'currency',
      currency: 'ETB',
      maximumFractionDigits: 2,
    }).format(value)

  const formatDate = (value: string) =>
    new Date(value).toLocaleString()

  const loadRecords = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data, error: fetchError } = await supabase
      .from('cash_reconciliations')
      .select(
        'id, period_start, period_end, expected_cash, actual_cash, difference, notes, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(50)

    if (fetchError) {
      setError(fetchError.message)
    } else {
      setRecords((data ?? []) as Reconciliation[])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadRecords()
  }, [loadRecords])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')

    const actual = Number(actualCash)
    const start = new Date(periodStart)
    const end = new Date(periodEnd)

    if (!periodStart || !periodEnd || !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) || end <= start) {
      setError('Choose a valid start and end time.')
      return
    }

    if (!actualCash.trim() || !Number.isFinite(actual) || actual < 0) {
      setError('Enter the actual cash amount. It cannot be negative.')
      return
    }

    setSaving(true)

    const { data, error: rpcError } = await supabase.rpc(
      'record_cash_reconciliation',
      {
        p_period_start: start.toISOString(),
        p_period_end: end.toISOString(),
        p_actual_cash: actual,
        p_notes: notes.trim() || null,
      },
    )

    if (rpcError) {
      setError(rpcError.message)
    } else {
      setSuccess(`Cash reconciliation saved. Reference: ${data}`)
      setActualCash('')
      setNotes('')
      await loadRecords()
    }

    setSaving(false)
  }

  return (
    <section className="page-content">
      <div className="page-heading">
        <h1>Cash Reconciliation</h1>
        <p>
          Compare recorded cash sales with the physical cash received
          from the shop.
        </p>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <h2>Record a cash handover</h2>
          <p>
            Enter the period covered and count the actual cash received.
            The expected amount is calculated from recorded cash sales.
          </p>

          <form onSubmit={handleSubmit} className="form-stack">
            <label>
              Period starts
              <input
                type="datetime-local"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                required
              />
            </label>

            <label>
              Period ends
              <input
                type="datetime-local"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                required
              />
            </label>

            <label>
              Actual cash received (ETB)
              <input
                type="number"
                min="0"
                step="0.01"
                value={actualCash}
                onChange={(e) => setActualCash(e.target.value)}
                placeholder="e.g. 4500"
                required
              />
            </label>

            <label>
              Notes (optional)
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Handover details or explanation of a difference"
                rows={3}
              />
            </label>

            {error && <p role="alert" className="error-message">{error}</p>}
            {success && <p role="status" className="success-message">{success}</p>}

            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save reconciliation'}
            </button>
          </form>
        </div>

        <div className="dashboard-card">
          <h2>Recent reconciliations</h2>

          {loading ? (
            <p>Loading records...</p>
          ) : records.length === 0 ? (
            <p>No reconciliations recorded yet.</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Expected</th>
                    <th>Actual</th>
                    <th>Difference</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <td>
                        {formatDate(record.period_start)}
                        <br />
                        to {formatDate(record.period_end)}
                      </td>
                      <td>{formatMoney(Number(record.expected_cash))}</td>
                      <td>{formatMoney(Number(record.actual_cash))}</td>
                      <td>
                        <strong>
                          {formatMoney(Number(record.difference))}
                        </strong>
                        {record.notes && (
                          <div><small>{record.notes}</small></div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <button type="button" onClick={() => void loadRecords()} disabled={loading}>
            Refresh records
          </button>
        </div>
      </div>
    </section>
  )
}

export default CashReconciliation