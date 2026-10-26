import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type PendingSale = {
  id: string
  total_amount: number
  sold_at: string
  recorded_by: string
  payment_method: string
  payment_status: string
}

export default function PaymentVerification() {
  const [sales, setSales] = useState<PendingSale[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadSales = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data, error: requestError } = await supabase
      .from('sales')
      .select('id, total_amount, sold_at, recorded_by, payment_method, payment_status')
      .eq('payment_method', 'bank_transfer')
      .eq('payment_status', 'pending_verification')
      .eq('status', 'completed')
      .order('sold_at', { ascending: false })

    if (requestError) {
      setError(requestError.message)
      setSales([])
    } else {
      setSales((data ?? []) as PendingSale[])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadSales()
  }, [loadSales])

  async function decide(saleId: string, decision: 'verified' | 'rejected') {
    setBusyId(saleId)
    setError('')
    setMessage('')

    const { error: requestError } = await supabase.rpc(
      'verify_bank_transfer',
      {
        p_sale_id: saleId,
        p_decision: decision,
        p_notes: notes[saleId]?.trim() || null,
      },
    )

    setBusyId(null)

    if (requestError) {
      setError(requestError.message)
      return
    }

    setMessage(
      decision === 'verified'
        ? 'Bank transfer verified successfully.'
        : 'Bank transfer rejected.',
    )

    await loadSales()
  }

  function money(value: number) {
    return `${Number(value).toLocaleString()} ETB`
  }

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <h1>Payment Verification</h1>
          <p>Review bank transfers and confirm received payments.</p>
        </div>

        <button onClick={() => void loadSales()} disabled={loading}>
          Refresh
        </button>
      </header>

      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}

      <section className="panel">
        <h2>Pending bank transfers ({sales.length})</h2>

        {loading ? (
          <p>Loading pending transfers...</p>
        ) : sales.length === 0 ? (
          <p>No bank transfers are awaiting verification.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Sale reference</th>
                  <th>Amount</th>
                  <th>Notes</th>
                  <th>Decision</th>
                </tr>
              </thead>

              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{new Date(sale.sold_at).toLocaleString()}</td>
                    <td title={sale.id}>{sale.id.slice(0, 8)}</td>
                    <td>{money(sale.total_amount)}</td>
                    <td>
                      <input
                        value={notes[sale.id] ?? ''}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [sale.id]: event.target.value,
                          }))
                        }
                        placeholder="Optional note"
                        aria-label={`Notes for sale ${sale.id.slice(0, 8)}`}
                      />
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => {
                            if (
                              window.confirm(
                                'Have you confirmed that this money arrived in the bank account?',
                              )
                            ) {
                              void decide(sale.id, 'verified')
                            }
                          }}
                        >
                          {busyId === sale.id ? 'Saving...' : 'Verify'}
                        </button>

                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => {
                            if (
                              window.confirm(
                                'Reject this transfer? Verify the bank record before deciding.',
                              )
                            ) {
                              void decide(sale.id, 'rejected')
                            }
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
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