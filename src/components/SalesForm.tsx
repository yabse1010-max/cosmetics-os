import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  saveOfflineSale,
  getPendingOfflineSales,
  updateOfflineSaleStatus,
  cacheProducts,
  getCachedProducts,
  type OfflineSale,
  type CachedProduct,
} from '../lib/OfflineSales'

interface SalesFormProps {
  onSaved?: () => void | Promise<void>
  onCancel?: () => void
}

interface Product {
  id: string
  name: string
  selling_price: number
}

interface CartItem {
  product_id: string
  quantity: number
}

interface PendingSale {
  id: string
  paymentMethod: 'cash' | 'bank_transfer'
  items: {
    productId: string
    quantity: number
    unitSellingPrice: number
  }[]
}

const formatETB = (amount: number) =>
  new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    maximumFractionDigits: 2,
  }).format(amount)

export default function SalesForm({
  onSaved,
  onCancel,
}: SalesFormProps) {
  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [paymentMethod, setPaymentMethod] =
    useState<'cash' | 'bank_transfer'>('cash')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [pendingCount, setPendingCount] = useState(0)

  const [selectedProduct, setSelectedProduct] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadPendingCount = useCallback(async () => {
    try {
      const pending = await getPendingOfflineSales()
      setPendingCount(pending.length)
    } catch {
      setPendingCount(0)
    }
  }, [])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError('')

    // Offline requests can hang for a long time instead of rejecting.
    // Use IndexedDB immediately when the browser knows it is offline.
    const showCachedProducts = async () => {
      const cachedProducts = await getCachedProducts()
      setProducts(
        cachedProducts.map((product) => ({
          id: product.id,
          name: product.name,
          selling_price: Number(product.selling_price),
        })),
      )

      if (cachedProducts.length === 0) {
        setError(
          'No products are saved on this device yet. Connect to the internet and load products once before using offline sales.',
        )
      } else {
        setMessage('Offline mode: showing saved products. Prices and stock may have changed.')
      }
    }

    try {
      if (!navigator.onLine) {
        await showCachedProducts()
        return
      }

      const request = supabase
        .from('products')
        .select('id, name, selling_price')
        .eq('is_active', true)
        .order('name')

      // Bound the network wait. If Supabase does not respond, use the local cache.
      const timeout = new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error('Product request timed out')), 5000)
      })
      const { data, error: queryError } = await Promise.race([request, timeout])

      if (queryError) throw queryError

      const fetchedProducts: Product[] = (data ?? []).map((product) => ({
        id: product.id,
        name: product.name,
        selling_price: Number(product.selling_price),
      }))

      setProducts(fetchedProducts)
      const cached: CachedProduct[] = fetchedProducts.map((product) => ({
        ...product,
        cachedAt: new Date().toISOString(),
      }))
      await cacheProducts(cached)
    } catch {
      try {
        await showCachedProducts()
      } catch {
        setError('Could not load products or read the local cache.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
    }

    const handleOffline = () => {
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    void loadProducts()
    void loadPendingCount()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [loadProducts, loadPendingCount])

  const addProduct = () => {
    setError('')
    setMessage('')

    if (!selectedProduct) {
      setError('Select a product first.')
      return
    }

    const product = products.find((item) => item.id === selectedProduct)

    if (!product) {
      setError('That product could not be found.')
      return
    }

    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) => item.product_id === product.id,
      )

      if (existing) {
        return currentCart.map((item) =>
          item.product_id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        )
      }

      return [
        ...currentCart,
        {
          product_id: product.id,
          quantity: 1,
        },
      ]
    })

    setSelectedProduct('')
  }

  const changeQuantity = (productId: string, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1) {
      return
    }

    setCart((currentCart) =>
      currentCart.map((item) =>
        item.product_id === productId ? { ...item, quantity } : item,
      ),
    )
  }

  const removeProduct = (productId: string) => {
    setCart((currentCart) =>
      currentCart.filter((item) => item.product_id !== productId),
    )
  }

  const getCartItems = (): PendingSale['items'] => {
    return cart.map((item) => {
      const product = products.find(
        (candidate) => candidate.id === item.product_id,
      )

      if (!product) {
        throw new Error('A product in the cart is no longer available.')
      }

      return {
        productId: product.id,
        quantity: item.quantity,
        unitSellingPrice: product.selling_price,
      }
    })
  }

  const submitSale = async () => {
    setError('')
    setMessage('')

    if (cart.length === 0) {
      setError('Add at least one product to the sale.')
      return
    }

    setSaving(true)

    try {
      // getSession reads the locally stored session and does not require
      // a network round-trip, unlike getUser(). Offline sales require the
      // employee to have signed in on this device previously.
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession()

      const user = session?.user

      if (sessionError || !user) {
        throw new Error(
          'Sign in while online on this device before recording offline sales.',
        )
      }

      const clientSaleId = crypto.randomUUID()
      const items = getCartItems()

      const offlineSale: OfflineSale = {
        id: clientSaleId,
        recordedBy: user.id,
        paymentMethod,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitSellingPrice: item.unitSellingPrice,
        })),
        createdAt: new Date().toISOString(),
        syncStatus: 'pending',
      }

      if (!navigator.onLine) {
        await saveOfflineSale(offlineSale)

        setCart([])
        setMessage(
          'Sale saved on this device. It will need to sync when you reconnect.',
        )

        await loadPendingCount()
        await onSaved?.()
        return
      }

      const { error: saleError } = await supabase.rpc('record_sale', {
        p_client_sale_id: clientSaleId,
        p_payment_method: paymentMethod,
        p_items: items.map((item) => ({
          product_id: item.productId,
          quantity: item.quantity,
          unit_selling_price: item.unitSellingPrice,
        })),
      })

      if (saleError) {
        const networkProblem =
          !navigator.onLine ||
          /fetch|network|timeout|failed to connect/i.test(saleError.message)

        if (networkProblem) {
          await saveOfflineSale(offlineSale)

          setCart([])
          setMessage(
            'Connection interrupted. Sale saved on this device for syncing later.',
          )

          await loadPendingCount()
          await onSaved?.()
          return
        }

        throw new Error(saleError.message)
      }

      setCart([])
      setMessage(
        paymentMethod === 'bank_transfer'
          ? 'Sale recorded. Bank transfer is awaiting owner verification.'
          : 'Sale recorded successfully.',
      )

      await loadPendingCount()
      await onSaved?.()
      await loadProducts()
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Could not record the sale.',
      )
    } finally {
      setSaving(false)
    }
  }

  const syncPendingSales = async () => {
    if (!navigator.onLine) {
      setError('Connect to the internet before syncing sales.')
      return
    }

    setSyncing(true)
    setError('')
    setMessage('')

    let syncedCount = 0
    let failedCount = 0

    try {
      const pendingSales = await getPendingOfflineSales()

      for (const sale of pendingSales) {
        await updateOfflineSaleStatus(sale.id, 'syncing')

        try {
          const { error: syncError } = await supabase.rpc('record_sale', {
            p_client_sale_id: sale.id,
            p_payment_method: sale.paymentMethod,
            p_items: sale.items.map((item) => ({
              product_id: item.productId,
              quantity: item.quantity,
              unit_selling_price: item.unitSellingPrice,
            })),
          })

          if (syncError) {
            throw new Error(syncError.message)
          }

          await updateOfflineSaleStatus(sale.id, 'synced')
          syncedCount++
        } catch (caughtError) {
          const errorMessage =
            caughtError instanceof Error
              ? caughtError.message
              : 'Sync failed.'

          await updateOfflineSaleStatus(
            sale.id,
            'failed',
            errorMessage,
          )

          failedCount++
        }
      }

      await loadPendingCount()

      if (syncedCount > 0) {
        setMessage(
          `${syncedCount} offline sale(s) synced successfully.`,
        )
        await loadProducts()
        await onSaved?.()
      }

      if (failedCount > 0) {
        setError(
          `${failedCount} sale(s) could not sync. They remain saved on this device. Check the connection, stock, prices, and database permissions before retrying.`,
        )
      }

      if (syncedCount === 0 && failedCount === 0) {
        setMessage('There are no pending sales to sync.')
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Could not sync pending sales.',
      )
    } finally {
      setSyncing(false)
    }
  }

  const total = cart.reduce((sum, item) => {
    const product = products.find(
      (candidate) => candidate.id === item.product_id,
    )

    return sum + (product?.selling_price ?? 0) * item.quantity
  }, 0)

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Record a Sale</h2>
          <p className="mt-1 text-sm text-gray-500">
            Add products, check the total, and record the payment.
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-sm font-medium ${
            isOnline
              ? 'bg-green-100 text-green-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          {isOnline ? 'Online' : 'Offline'}
        </span>
      </div>

      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <div>
            <p className="font-medium text-amber-900">
              {pendingCount} sale(s) waiting to sync
            </p>
            <p className="text-sm text-amber-800">
              Keep this device and its stored sales safe until syncing succeeds.
            </p>
          </div>

          <button
            type="button"
            onClick={syncPendingSales}
            disabled={!isOnline || syncing || saving}
            className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {syncing ? 'Syncing...' : 'Sync pending sales'}
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <section className="space-y-4 rounded-xl border bg-white p-4 shadow-sm">
        <h3 className="text-lg font-semibold">Add Products</h3>

        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            value={selectedProduct}
            onChange={(event) => setSelectedProduct(event.target.value)}
            disabled={loading || products.length === 0 || saving}
            className="min-w-0 flex-1 rounded-lg border p-3"
          >
            <option value="">
              {loading ? 'Loading products...' : 'Choose a product'}
            </option>

            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} · {formatETB(product.selling_price)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={addProduct}
            disabled={!selectedProduct || saving}
            className="rounded-lg bg-blue-600 px-5 py-3 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add Product
          </button>

          <button
            type="button"
            onClick={loadProducts}
            disabled={loading || saving}
            className="rounded-lg border px-4 py-3 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {!loading && products.length === 0 && (
          <p className="text-sm text-gray-500">
            No products are available. Check your connection or add products
            first.
          </p>
        )}
      </section>

      <section className="space-y-4 rounded-xl border bg-white p-4 shadow-sm">
        <h3 className="text-lg font-semibold">Sale Items</h3>

        {cart.length === 0 ? (
          <p className="rounded-lg bg-gray-50 p-6 text-center text-gray-500">
            No products added yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Unit Price</th>
                  <th className="px-3 py-3">Quantity</th>
                  <th className="px-3 py-3">Subtotal</th>
                  <th className="px-3 py-3">Action</th>
                </tr>
              </thead>

              <tbody>
                {cart.map((item) => {
                  const product = products.find(
                    (candidate) => candidate.id === item.product_id,
                  )

                  if (!product) return null

                  return (
                    <tr key={item.product_id} className="border-b">
                      <td className="px-3 py-3 font-medium">
                        {product.name}
                      </td>

                      <td className="px-3 py-3">
                        {formatETB(product.selling_price)}
                      </td>

                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          disabled={saving}
                          onChange={(event) =>
                            changeQuantity(
                              item.product_id,
                              Number(event.target.value),
                            )
                          }
                          className="w-20 rounded-lg border p-2"
                        />
                      </td>

                      <td className="px-3 py-3 font-medium">
                        {formatETB(
                          product.selling_price * item.quantity,
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => removeProduct(item.product_id)}
                          disabled={saving}
                          className="text-red-600 hover:underline disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-xl border bg-white p-4 shadow-sm">
        <h3 className="text-lg font-semibold">Payment</h3>

        <label className="block text-sm font-medium">
          Payment method
          <select
            value={paymentMethod}
            onChange={(event) =>
              setPaymentMethod(
                event.target.value as 'cash' | 'bank_transfer',
              )
            }
            disabled={saving}
            className="mt-2 block w-full rounded-lg border p-3"
          >
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank Transfer</option>
          </select>
        </label>

        {paymentMethod === 'bank_transfer' && (
          <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
            The sale will be marked as awaiting owner verification.
          </p>
        )}

        <div className="flex items-center justify-between border-t pt-4">
          <span className="text-lg font-semibold">Total</span>
          <span className="text-2xl font-bold">{formatETB(total)}</span>
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="rounded-lg border px-5 py-3 disabled:opacity-50"
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            onClick={submitSale}
            disabled={saving || syncing || loading || cart.length === 0}
            className="rounded-lg bg-green-600 px-6 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? 'Recording...'
              : isOnline
                ? 'Record Sale'
                : 'Save Sale Offline'}
          </button>
        </div>
      </section>
    </div>
  )
}