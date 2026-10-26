import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Product = {
  id: string
  name: string
  sku: string | null
}

type PurchaseItemInput = {
  product_id: string
  quantity: number
  unit_cost: number
}

type PurchaseFormProps = {
  onSaved: () => Promise<void>
  onCancel: () => void
}

export default function PurchaseForm({
  onSaved,
  onCancel,
}: PurchaseFormProps) {
  const [products, setProducts] = useState<Product[]>([])
  const [supplier, setSupplier] = useState('')
  const [purchasedAt, setPurchasedAt] = useState(
    new Date().toISOString().slice(0, 16),
  )
  const [notes, setNotes] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unitCost, setUnitCost] = useState('')
  const [items, setItems] = useState<PurchaseItemInput[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadProducts() {
      const { data, error } = await supabase
        .from('products')
        .select('id, name, sku')
        .eq('is_active', true)
        .order('name')

      if (error) {
        setError(error.message)
        return
      }

      setProducts(data ?? [])
    }

    void loadProducts()
  }, [])

  function addItem() {
    setError('')

    const qty = Number(quantity)
    const cost = Number(unitCost)

    if (!productId) {
      setError('Select a product.')
      return
    }

    if (!Number.isInteger(qty) || qty <= 0) {
      setError('Quantity must be a positive whole number.')
      return
    }

    if (unitCost.trim() === '' || !Number.isFinite(cost) || cost < 0) {
      setError('Enter a valid unit purchase cost.')
      return
    }

    setItems((current) => [
      ...current,
      {
        product_id: productId,
        quantity: qty,
        unit_cost: cost,
      },
    ])

    setProductId('')
    setQuantity('1')
    setUnitCost('')
  }

  async function submitPurchase(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (items.length === 0) {
      setError('Add at least one product to the purchase.')
      return
    }

    setSaving(true)

    try {
      const { error: purchaseError } = await supabase.rpc(
        'record_purchase',
        {
          p_supplier_name: supplier,
          p_purchased_at: new Date(purchasedAt).toISOString(),
          p_items: items,
          p_notes: notes,
        },
      )

      if (purchaseError) throw new Error(purchaseError.message)

      await onSaved()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not record purchase.',
      )
    } finally {
      setSaving(false)
    }
  }

  const total = items.reduce(
    (sum, item) => sum + item.quantity * item.unit_cost,
    0,
  )

  return (
    <form onSubmit={submitPurchase} className="purchase-form">
      <h2>Record stock purchase</h2>

      <label>
        Supplier
        <input
          value={supplier}
          onChange={(event) => setSupplier(event.target.value)}
          placeholder="Supplier name"
        />
      </label>

      <label>
        Purchase date and time
        <input
          type="datetime-local"
          value={purchasedAt}
          onChange={(event) => setPurchasedAt(event.target.value)}
          required
        />
      </label>

      <label>
        Product
        <select
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
        >
          <option value="">Select a product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}{product.sku ? ` (${product.sku})` : ''}
            </option>
          ))}
        </select>
      </label>

      <label>
        Quantity received
        <input
          type="number"
          min="1"
          step="1"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </label>

      <label>
        Unit purchase cost (ETB)
        <input
          type="number"
          min="0"
          step="0.01"
          value={unitCost}
          onChange={(event) => setUnitCost(event.target.value)}
          placeholder="Cost per unit"
        />
      </label>

      <button type="button" onClick={addItem}>
        Add item to purchase
      </button>

      {items.length > 0 && (
        <div className="purchase-items">
          <h3>Purchase items</h3>
          {items.map((item, index) => {
            const product = products.find(
              (entry) => entry.id === item.product_id,
            )

            return (
              <div key={`${item.product_id}-${index}`}>
                {product?.name ?? 'Product'}: {item.quantity} ×{' '}
                {item.unit_cost.toFixed(2)} ETB
                <button
                  type="button"
                  onClick={() =>
                    setItems((current) =>
                      current.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                >
                  Remove
                </button>
              </div>
            )
          })}
          <p>
            <strong>Purchase total: {total.toFixed(2)} ETB</strong>
          </p>
        </div>
      )}

      <label>
        Notes
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Optional purchase notes"
        />
      </label>

      {error && <p role="alert" className="form-error">{error}</p>}

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Recording...' : 'Record purchase'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}