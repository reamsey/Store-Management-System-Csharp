export const Permissions = {
  ProductView: 'Product.View',
  ProductCreate: 'Product.Create',
  ProductUpdate: 'Product.Update',
  ProductDelete: 'Product.Delete',
  InventoryView: 'Inventory.View',
  InventoryAdjust: 'Inventory.Adjust',
  SalesCreate: 'Sales.Create',
  SalesRefund: 'Sales.Refund',
  ReportsView: 'Reports.View',
} as const;

export type Permission = (typeof Permissions)[keyof typeof Permissions];

export interface TenantContext {
  businessId: string;
  branchId: string;
  warehouseId?: string;
}

export interface ModuleHealth {
  module?: string;
  service?: string;
  schema?: string;
  status: string;
}

export interface ProductDto {
  id: string;
  businessId: string;
  categoryId: string;
  sku: string;
  barcode: string;
  name: string;
  description?: string;
  unitCode: string;
  costPrice: number;
  basePrice: number;
  taxRatePercent: number;
  trackInventory: boolean;
  primaryMediaKey?: string;
  isActive: boolean;
  createdAt: string;
}

export interface CartItem {
  product: ProductDto;
  quantity: number;
  discountAmount: number;
}

export interface CashierShiftDto {
  id: string;
  businessId: string;
  branchId: string;
  cashierUserId: string;
  drawerCode: string;
  status: number;
  openingFloat: number;
  cashSalesTotal: number;
  cashRefundsTotal: number;
  expectedCash: number;
  openedAt?: string;
  closedAt?: string;
}
