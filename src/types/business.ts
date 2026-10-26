export type PaymentMethod = 'cash' | 'bank_transfer'

export type UserRole = 'owner' | 'employee'

export interface Product {
  id: string
  name: string
  brand?: string
  category: string
  sku: string
  sellingPrice: number
  stockQuantity: number
  lowStockThreshold: number
  isActive: boolean
}

export interface Purchase {
  id: string
  productId: string
  quantity: number
  unitCost: number
  purchaseDate: string
  supplierName?: string
}

export interface SaleItem {
  productId: string
  productName: string
  quantity: number
  unitSellingPrice: number
  unitCostAtSale: number
}

export interface Sale {
  id: string
  items: SaleItem[]
  paymentMethod: PaymentMethod
  totalAmount: number
  recordedBy: string
  soldAt: string
  status: 'completed' | 'cancelled'
}

export interface Expense {
  id: string
  description: string
  amount: number
  category: string
  expenseDate: string
  recordedBy: string
}

export interface InventoryMovement {
  id: string
  productId: string
  type:
    | 'purchase'
    | 'sale'
    | 'customer_return'
    | 'supplier_return'
    | 'damage'
    | 'adjustment'
  quantityChange: number
  referenceId: string
  occurredAt: string
}