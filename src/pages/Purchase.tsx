import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import PurchaseForm from '../components/PurchaseForm'

type ProductStock = {
  id: string
  name: string
  sku: string | null
  is_active: boolean
  current_stock: number
}

type Purchase = {
  id: string
  supplier_name: string | null
  total_amount: number
  purchased_at: string
  notes: string | null
}

export default function Purchases() {
  const [stock, setStock] = useState<ProductStock[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isOwner, setIsOwner] = useState(false)
  const [roleLoaded, setRoleLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data: products, error: productError } = await supabase
      .from('products')
      .select('id, name, sku, is_active')
      .order('name')

    if (productError) {
      setError(productError.message)
      setLoading(false)
      return
    }

    const stockResults = await Promise.all(
      (products ?? []).map(async (product) => {
        const { data, error: stockError } = await supabase.rpc(
          'get_product_stock',
          { p_product_id: product.id },
        )

        if (stockError) {
          throw new Error(stockError.message)
        }

        return {
          ...product,
          current_stock: Number(data ?? 0),
        }
      }),
    ).catch((err: unknown) => {
      setError(
        err instanceof Error ? err.message : 'Could not load stock.',
      )
      return null
    })

    if (stockResults === null) {
      setLoading(false)
      return
    }

    setStock(stockResults)

    if (isOwner) {
      const { data, error: purchaseError } = await supabase
        .from('purchases')
        .select('id, supplier_name, total_amount, purchased_at, notes')
        .order('purchased_at', { ascending: false })
        .limit(100)

      if (purchaseError) {
        setError(purchaseError.message)
      } else {
        setPurchases((data ?? []) as Purchase[])
      }
    }

    setLoading(false)
  }, [isOwner])

  useEffect(() => {
    let active = true

    async function initialize() {
      const { data: userData, error: userError } =
        await supabase.auth.getUser()

      if (userError || !userData.user) {
        if (active) {
          setError('Please sign in again.')
          setLoading(false)
        }
        return
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .single()

      if (!active) return

      if (profileError) {
        setError(profileError.message)
        setLoading(false)
        return
      }

      setIsOwner(profile.role === 'owner')
      setRoleLoaded(true)
    }

    void initialize()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
  if (roleLoaded) {
    void loadData()
  }
}, [roleLoaded, loadData])
  const filteredStock = stock.filter((product) => {
    if (!showInactive && !product.is_active) return false

    const query = search.toLowerCase()

    return (
      product.name.toLowerCase().includes(query) ||
      (product.sku ?? '').toLowerCase().includes(query)
    )
  })

  async function handlePurchaseSaved() {
    setShowForm(false)
    setMessage('Purchase recorded and stock updated.')
    await loadData()
  }

  return (
    <main className="products-page">
      <h1>Purchases & Inventory</h1>
      <p>Record incoming stock and monitor product quantities.</p>

      {error && <p role="alert" className="form-error">{error}</p>}
      {message && <p className="success-message">{message}</p>}

      {isOwner && (
        <section className="products-card">
          <button onClick={() => setShowForm((current) => !current)}>
            {showForm ? 'Close form' : '+ Record purchase'}
          </button>

          {showForm && (
            <div style={{ marginTop: 24 }}>
              <PurchaseForm
                onSaved={handlePurchaseSaved}
                onCancel={() => setShowForm(false)}
              />
            </div>
          )}
        </section>
      )}

      <section className="products-card">
        <h2>Current stock</h2>

        <input
          className="product-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search products or SKU..."
          aria-label="Search stock"
        />

        {isOwner && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
            />
            Show inactive products
          </label>
        )}

        {loading ? (
          <p>Loading inventory...</p>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Current quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.map((product) => (
                  <tr key={product.id}>
                    <td>{product.name}</td>
                    <td>{product.sku || '—'}</td>
                    <td>
                      <strong>{product.current_stock}</strong> units
                    </td>
                    <td>
                      {!product.is_active
                        ? 'Inactive'
                        : product.current_stock === 0
                          ? 'Out of stock'
                          : 'In stock'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredStock.length === 0 && (
              <p>No matching products found.</p>
            )}
          </div>
        )}
      </section>

      {isOwner && (
        <section className="products-card">
          <h2>Recent purchases</h2>

          {loading ? (
            <p>Loading purchases...</p>
          ) : purchases.length === 0 ? (
            <p>No purchases recorded yet.</p>
          ) : (
            <div className="product-table-wrap">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Supplier</th>
                    <th>Total</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((purchase) => (
                    <tr key={purchase.id}>
                      <td>
                        {new Date(purchase.purchased_at).toLocaleString()}
                      </td>
                      <td>{purchase.supplier_name || '—'}</td>
                      <td>
                        {Number(purchase.total_amount).toFixed(2)} ETB
                      </td>
                      <td>{purchase.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  )
}