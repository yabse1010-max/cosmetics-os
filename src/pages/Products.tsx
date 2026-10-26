import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import ProductForm from '../components/ProductForm'

type Category = {
  id: string
  name: string
}

type Product = {
  id: string
  name: string
  brand: string | null
  category_id: string | null
  sku: string | null
  selling_price: number
  low_stock_threshold: number
  is_active: boolean
  product_categories: { name: string } | null
}

export default function Products() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [newCategory, setNewCategory] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isOwner, setIsOwner] = useState(false)
  const [showInactive, setShowInactive] = useState(false)

  const loadProducts = useCallback(async () => {
    setLoading(true)

    const { data, error: queryError } = await supabase
      .from('products')
      .select(`
        id,
        name,
        brand,
        category_id,
        sku,
        selling_price,
        low_stock_threshold,
        is_active,
        product_categories ( name )
      `)
      .order('name')

    if (queryError) {
      setError(queryError.message)
    } else {
      setProducts((data ?? []) as unknown as Product[])
    }

    setLoading(false)
  }, [])

  const loadCategories = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from('product_categories')
      .select('id, name')
      .order('name')

    if (queryError) {
      setError(queryError.message)
    } else {
      setCategories(data ?? [])
    }
  }, [])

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
      await Promise.all([loadProducts(), loadCategories()])
    }

    void initialize()

    return () => {
      active = false
    }
  }, [loadProducts, loadCategories])

  async function saveProduct(product: {
    name: string
    brand: string
    category_id: string | null
    sku: string | null
    selling_price: number
    low_stock_threshold: number
  }) {
    setError('')
    setMessage('')

    const { error: insertError } = await supabase
      .from('products')
      .insert({
        ...product,
        brand: product.brand || null,
      })

    if (insertError) throw new Error(insertError.message)

    setShowForm(false)
    setMessage('Product added successfully.')
    await loadProducts()
  }

  async function addCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = newCategory.trim()
    if (!name) return

    setError('')
    setMessage('')

    const { error: insertError } = await supabase
      .from('product_categories')
      .insert({ name })

    if (insertError) {
      setError(
        insertError.code === '23505'
          ? 'That category already exists.'
          : insertError.message,
      )
      return
    }

    setNewCategory('')
    setMessage('Category added.')
    await loadCategories()
  }

  async function toggleActive(product: Product) {
    if (!isOwner) return

    const action = product.is_active ? 'deactivate' : 'reactivate'

    if (
      !window.confirm(
        `Are you sure you want to ${action} "${product.name}"?`,
      )
    ) {
      return
    }

    setError('')
    setMessage('')

    const { error: updateError } = await supabase
      .from('products')
      .update({ is_active: !product.is_active })
      .eq('id', product.id)

    if (updateError) {
      setError(updateError.message)
      return
    }

    setMessage(
      product.is_active
        ? 'Product deactivated. Its historical records are preserved.'
        : 'Product reactivated.',
    )

    await loadProducts()
  }

  const visibleProducts = products.filter((product) => {
    if (!showInactive && !product.is_active) return false

    const query = search.trim().toLowerCase()

    return (
      product.name.toLowerCase().includes(query) ||
      (product.brand ?? '').toLowerCase().includes(query) ||
      (product.sku ?? '').toLowerCase().includes(query) ||
      (product.product_categories?.name ?? '')
        .toLowerCase()
        .includes(query)
    )
  })

  const activeCount = products.filter((product) => product.is_active).length

  return (
    <main className="products-page">
      <style>{`
        .products-page {
          max-width: 1250px;
          margin: 0 auto;
          padding: 36px 24px;
        }

        .products-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 16px;
          margin-bottom: 24px;
        }

        .products-heading h1 {
          margin-bottom: 8px;
        }

        .products-heading p,
        .products-count {
          color: #6c7483;
          font-size: 14px;
        }

        .products-card {
          background: white;
          border: 1px solid #e5e8ef;
          border-radius: 12px;
          padding: 22px;
          margin-bottom: 20px;
        }

        .product-form {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
          margin-bottom: 20px;
        }

        .product-form h2,
        .product-form .form-error,
        .product-form .form-actions {
          grid-column: 1 / -1;
        }

        .form-actions {
          display: flex;
          gap: 10px;
        }

        .form-actions button[type="button"] {
          background: #eef0f7;
          color: #30384a;
        }

        .category-form {
          display: flex;
          align-items: end;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 20px;
        }

        .category-form label {
          min-width: 100px;
        }

        .category-form input {
          max-width: 260px;
        }

        .category-form button {
          white-space: nowrap;
        }

        .product-search {
          max-width: 480px;
          margin-bottom: 18px;
        }

        .product-table-wrap {
          overflow-x: auto;
          background: white;
          border: 1px solid #e5e8ef;
          border-radius: 12px;
        }

        .product-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 14px;
        }

        .product-table th,
        .product-table td {
          padding: 15px 16px;
          border-bottom: 1px solid #edf0f5;
          white-space: nowrap;
        }

        .product-table th {
          background: #f9fafc;
          color: #596273;
          font-weight: 600;
        }

        .product-table tbody tr:last-child td {
          border-bottom: none;
        }

        .product-table tbody tr:hover {
          background: #fafbff;
        }

        .product-status {
          display: inline-block;
          padding: 5px 9px;
          border-radius: 20px;
          background: #e6f7ed;
          color: #207447;
          font-size: 12px;
          font-weight: 600;
        }

        .product-status.inactive {
          background: #f0f1f4;
          color: #626978;
        }

        .product-table .small-button {
          padding: 7px 10px;
          background: #eef0f7;
          color: #30384a;
          font-size: 12px;
        }

        .form-error {
          color: #b42318;
          font-size: 14px;
        }

        .success-message {
          padding: 12px 14px;
          border-radius: 8px;
          background: #e6f7ed;
          color: #207447;
          font-size: 14px;
        }

        .products-count {
          margin-top: 16px;
        }

        .filter-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
        }

        .filter-row label {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .filter-row input {
          width: auto;
        }

        @media (max-width: 600px) {
          .products-page {
            padding: 24px 14px;
          }

          .product-form {
            grid-template-columns: 1fr;
          }

          .product-form h2,
          .product-form .form-error,
          .product-form .form-actions {
            grid-column: auto;
          }

          .app-header {
            padding: 12px 14px;
          }
        }
      `}</style>

      <div className="products-heading">
        <div>
          <h1>Products</h1>
          <p>Manage the shop's product catalogue.</p>
        </div>

        {isOwner && (
          <button onClick={() => setShowForm((current) => !current)}>
            {showForm ? 'Close form' : '+ Add product'}
          </button>
        )}
      </div>

      {error && <p role="alert" className="form-error">{error}</p>}
      {message && <p className="success-message">{message}</p>}

      {isOwner && showForm && (
        <section className="products-card">
          <ProductForm
            categories={categories}
            onSave={saveProduct}
            onCancel={() => setShowForm(false)}
          />
        </section>
      )}

      {isOwner && (
        <section className="products-card">
          <h2>Product categories</h2>
          <form className="category-form" onSubmit={addCategory}>
            <label htmlFor="new-category">Category name</label>
            <input
              id="new-category"
              value={newCategory}
              onChange={(event) => setNewCategory(event.target.value)}
              placeholder="e.g. Skincare"
              required
            />
            <button type="submit">Add category</button>
          </form>
        </section>
      )}

      <section className="products-card">
        <div className="filter-row">
          <div>
            <h2>Product catalogue</h2>
            <p>{activeCount} active products</p>
          </div>

          {isOwner && (
            <label>
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(event) => setShowInactive(event.target.checked)}
              />
              Show inactive products
            </label>
          )}
        </div>

        <input
          className="product-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, brand, SKU, or category..."
          aria-label="Search products"
        />

        {loading ? (
          <p>Loading products...</p>
        ) : visibleProducts.length === 0 ? (
          <p>No matching products found.</p>
        ) : (
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Brand</th>
                  <th>Category</th>
                  <th>SKU</th>
                  <th>Selling price</th>
                  <th>Status</th>
                  {isOwner && <th>Action</th>}
                </tr>
              </thead>

              <tbody>
                {visibleProducts.map((product) => (
                  <tr key={product.id}>
                    <td>{product.name}</td>
                    <td>{product.brand || '—'}</td>
                    <td>{product.product_categories?.name || '—'}</td>
                    <td>{product.sku || '—'}</td>
                    <td>{Number(product.selling_price).toFixed(2)} ETB</td>
                    <td>
                      <span
                        className={`product-status ${product.is_active ? '' : 'inactive'}`}
                      >
                        {product.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {isOwner && (
                      <td>
                        <button
                          className="small-button"
                          onClick={() => void toggleActive(product)}
                        >
                          {product.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="products-count">
          Showing {visibleProducts.length} of {products.length} products
        </p>
      </section>
    </main>
  )
}