import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import SaleForm from '../components/SalesForm'

type Sale = {
  id: string
  total_amount: number
  payment_method: 'cash' | 'bank_transfer'
  payment_status: string
  sold_at: string
  status: string
}

export default function Sales() {
  const [sales, setSales] = useState<Sale[]>([])
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadSales = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data, error } = await supabase
      .from('sales')
      .select('id, total_amount, payment_method, payment_status, sold_at, status')
      .order('sold_at', { ascending: false })
      .limit(100)

    if (error) {
      setError(error.message)
      setSales([])
    } else {
      setSales((data ?? []) as Sale[])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadSales()
  }, [loadSales])

  async function handleSaleSaved() {
    setShowForm(false)
    setMessage('Sale recorded successfully.')
    await loadSales()
  }

  return (
    <main className="products-page">
      <h1>Sales</h1>
      <p>Record customer purchases and payment methods.</p>

      {message && <p className="success-message">{message}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}

      <section className="products-card">
        <button onClick={() => setShowForm((value) => !value)}>
          {showForm ? 'Close sale form' : '+ Record sale'}
        </button>

        {showForm && (
          <div style={{ marginTop: 24 }}>
            <SaleForm
              onSaved={handleSaleSaved}
              onCancel={() => setShowForm(false)}
            />
          </div>
        )}
      </section>

      <section className="products-card">
        <h2>Recent sales</h2>

        {loading ? (
          <p>Loading sales...</p>
        ) : sales.length === 0 ? (
          <p>No sales recorded yet.</p>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Sale total</th>
                  <th>Payment method</th>
                  <th>Payment status</th>
                </tr>
              </thead>

              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{new Date(sale.sold_at).toLocaleString()}</td>
                    <td>{Number(sale.total_amount).toFixed(2)} ETB</td>
                    <td>
                      {sale.payment_method === 'cash'
                        ? 'Cash'
                        : 'Bank transfer'}
                    </td>
                    <td>
                      {sale.payment_status === 'pending_verification'
                        ? 'Awaiting verification'
                        : sale.payment_status === 'verified'
                          ? 'Verified'
                          : sale.payment_status === 'rejected'
                            ? 'Rejected'
                            : 'Completed'}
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