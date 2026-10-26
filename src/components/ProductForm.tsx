import { useState } from 'react'

type Category = {
  id: string
  name: string
}

type ProductFormProps = {
  categories: Category[]
  onSave: (product: {
    name: string
    brand: string
    category_id: string | null
    sku: string | null
    selling_price: number
    low_stock_threshold: number
  }) => Promise<void>
  onCancel: () => void
}

export default function ProductForm({
  categories,
  onSave,
  onCancel,
}: ProductFormProps) {
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [sku, setSku] = useState('')
  const [sellingPrice, setSellingPrice] = useState('')
  const [lowStockThreshold, setLowStockThreshold] = useState('5')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const price = Number(sellingPrice)
    const threshold = Number(lowStockThreshold)

    if (!name.trim()) {
      setError('Product name is required.')
      return
    }

    if (!sellingPrice.trim() || !Number.isFinite(price) || price < 0) {
      setError('Enter a valid selling price.')
      return
    }

    if (
      !lowStockThreshold.trim() ||
      !Number.isInteger(threshold) ||
      threshold < 0
    ) {
      setError('Low-stock threshold must be a whole number of 0 or more.')
      return
    }

    setSaving(true)

    try {
      await onSave({
        name: name.trim(),
        brand: brand.trim(),
        category_id: categoryId || null,
        sku: sku.trim() || null,
        selling_price: price,
        low_stock_threshold: threshold,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="product-form">
      <h2>Add product</h2>

      <label>
        Product name *
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="e.g. Face moisturizer"
        />
      </label>

      <label>
        Brand
        <input
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          placeholder="e.g. Nivea"
        />
      </label>

      <label>
        Category
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">No category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        SKU / product code
        <input
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          placeholder="Optional unique code"
        />
      </label>

      <label>
        Selling price *
        <input
          type="number"
          min="0"
          step="0.01"
          value={sellingPrice}
          onChange={(e) => setSellingPrice(e.target.value)}
          required
        />
      </label>

      <label>
        Low-stock warning quantity
        <input
          type="number"
          min="0"
          step="1"
          value={lowStockThreshold}
          onChange={(e) => setLowStockThreshold(e.target.value)}
          required
        />
      </label>

      {error && <p role="alert" className="form-error">{error}</p>}

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save product'}
        </button>

        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}