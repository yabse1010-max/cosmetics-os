import { openDB, type DBSchema } from 'idb'

export interface OfflineSaleItem {
  productId: string
  quantity: number
  unitSellingPrice: number
}

export interface OfflineSale {
  id: string
  recordedBy: string
  paymentMethod: 'cash' | 'bank_transfer'
  items: OfflineSaleItem[]
  createdAt: string
  syncStatus: 'pending' | 'syncing' | 'synced' | 'failed'
  errorMessage?: string
}

export interface CachedProduct {
  id: string
  name: string
  selling_price: number
  cachedAt: string
}

interface CosmeticsOfflineDB extends DBSchema {
  offlineSales: {
    key: string
    value: OfflineSale
    indexes: {
      'by-sync-status': string
      'by-created-at': string
    }
  }

  products: {
    key: string
    value: CachedProduct
    indexes: {
      'by-name': string
    }
  }
}

const DB_NAME = 'cosmetics-shop-offline'
const DB_VERSION = 2

async function getDatabase() {
  return openDB<CosmeticsOfflineDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (!db.objectStoreNames.contains('offlineSales')) {
        const store = db.createObjectStore('offlineSales', {
          keyPath: 'id',
        })

        store.createIndex('by-sync-status', 'syncStatus')
        store.createIndex('by-created-at', 'createdAt')
      }

      if (
        oldVersion < 2 &&
        !db.objectStoreNames.contains('products')
      ) {
        const store = db.createObjectStore('products', {
          keyPath: 'id',
        })

        store.createIndex('by-name', 'name')
      }
    },
  })
}

/* ---------------- OFFLINE SALES ---------------- */

export async function saveOfflineSale(
  sale: Omit<OfflineSale, 'syncStatus'>,
): Promise<void> {
  const db = await getDatabase()

  const existing = await db.get('offlineSales', sale.id)

  if (existing) {
    throw new Error(
      'A sale with this ID already exists. It was not overwritten.',
    )
  }

  await db.add('offlineSales', {
    ...sale,
    syncStatus: 'pending',
  })
}

export async function getPendingOfflineSales(): Promise<OfflineSale[]> {
  const db = await getDatabase()
  const sales = await db.getAll('offlineSales')

  return sales.filter(
    (sale) =>
      sale.syncStatus === 'pending' ||
      sale.syncStatus === 'failed' ||
      sale.syncStatus === 'syncing',
  )
}

export async function getAllOfflineSales(): Promise<OfflineSale[]> {
  const db = await getDatabase()
  return db.getAll('offlineSales')
}

export async function getOfflineSale(
  id: string,
): Promise<OfflineSale | undefined> {
  const db = await getDatabase()
  return db.get('offlineSales', id)
}

export async function updateOfflineSaleStatus(
  id: string,
  status: OfflineSale['syncStatus'],
  errorMessage?: string,
): Promise<void> {
  const db = await getDatabase()
  const sale = await db.get('offlineSales', id)

  if (!sale) {
    throw new Error(`Offline sale not found: ${id}`)
  }

  await db.put('offlineSales', {
    ...sale,
    syncStatus: status,
    errorMessage,
  })
}

export async function deleteOfflineSale(id: string): Promise<void> {
  const db = await getDatabase()
  await db.delete('offlineSales', id)
}

/* ---------------- CACHED PRODUCTS ---------------- */

export async function cacheProducts(
  products: Omit<CachedProduct, 'cachedAt'>[],
): Promise<void> {
  const db = await getDatabase()
  const tx = db.transaction('products', 'readwrite')
  const cachedAt = new Date().toISOString()

  try {
    await Promise.all([
      ...products.map((product) =>
        tx.store.put({
          ...product,
          cachedAt,
        }),
      ),
      tx.done,
    ])
  } catch (error) {
    tx.abort()
    throw error
  }
}

export async function getCachedProducts(): Promise<CachedProduct[]> {
  const db = await getDatabase()
  const products = await db.getAllFromIndex('products', 'by-name')

  return products
}

/**
 * Removes cached products that are no longer active.
 * Call only after successfully retrieving the complete active product list
 * from the server.
 */
export async function replaceCachedProducts(
  products: Omit<CachedProduct, 'cachedAt'>[],
): Promise<void> {
  const db = await getDatabase()
  const tx = db.transaction('products', 'readwrite')
  const cachedAt = new Date().toISOString()

  try {
    await tx.store.clear()

    for (const product of products) {
      await tx.store.put({
        ...product,
        cachedAt,
      })
    }

    await tx.done
  } catch (error) {
    tx.abort()
    throw error
  }
}