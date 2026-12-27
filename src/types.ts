export type UnitCode = 'STORE' | 'CASH' | 'LEGAL' | 'COSTUME' | 'DIGITAL';
export type ExtendedUnitCode = UnitCode | 'GENERAL';

export type AccountGroup =
  | 'Aset'
  | 'Kewajiban'
  | 'Ekuitas'
  | 'Pengurang Ekuitas'
  | 'Pendapatan'
  | 'Beban';

export type NormalBalance = 'DEBIT' | 'CREDIT';

export type NavRoute =
  | 'dashboard'
  | 'notifications'
  | 'targets'
  | 'units'
  | 'products'
  | 'master_partners'
  | 'price_calc'
  | 'pos'
  | 'cash'
  | 'legal'
  | 'costume'
  | 'digital'
  | 'inventory'
  | 'assets'
  | 'cash_accounts'
  | 'finance_tx'
  | 'receivables'
  | 'deposits'
  | 'journal'
  | 'ledger'
  | 'trial_balance'
  | 'income_statement'
  | 'balance_sheet'
  | 'profit_center'
  | 'health'
  | 'margin_bep'
  | 'reports'
  | 'settings'
  | 'printer'
  | 'backup'
  | 'audit'
  | 'guide'
  | 'about';

export interface AppSettings {
  ownerId: string;
  businessName: string;
  ownerName?: string;
  address?: string;
  phone?: string;
  email?: string;
  planningCapital: number;
  initialProfitTarget: number;
  growthProfitTarget: number;
  currency?: string;
  timezone?: string;
  accountingMethod?: string;
  costingMethod?: string;
  thermalPaperWidth: '58mm' | '80mm';
  receiptFooter?: string;
  allocationMethod: 'revenue' | 'equal';
  closedPeriods?: string[];
  masterSeeded: boolean;
  allowPartialPayment?: boolean;
  updatedAt?: string;
}

export interface BusinessUnit {
  id: string;
  ownerId: string;
  code: UnitCode;
  name: string;
  revenueModel: string;
  plannedCapital: number;
  monthlyTarget: number;
  active: boolean;
}

export interface Account {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  group: AccountGroup;
  normalBalance: NormalBalance;
  isCashAccount: boolean;
  active: boolean;
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  kind: 'PRODUCT' | 'SERVICE' | 'EXPENSE' | 'COSTUME';
  unitCode?: string;
}

export interface Supplier {
  id: string;
  ownerId: string;
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface PriceHistoryEntry {
  date: string;
  oldPurchase: number;
  newPurchase: number;
  oldSell: number;
  newSell: number;
  reason: string;
}

export interface Product {
  id: string;
  ownerId: string;
  sku: string;
  name: string;
  brand?: string;
  categoryName?: string;
  supplierName?: string;
  unitCode: ExtendedUnitCode;
  purchasePrice: number;
  shippingCost?: number;
  extraCost?: number;
  avgCost: number;
  sellPrice: number;
  targetMarginPct?: number;
  stock: number;
  minStock: number;
  unitLabel?: string;
  status: 'ACTIVE' | 'ARCHIVED';
  usedInTransactions?: boolean;
  pendingSupplierCost?: number;
  priceHistory?: PriceHistoryEntry[];
  imageUrl?: string;
  updatedAt?: string;
}

export interface ServiceItem {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  unitCode: 'LEGAL' | 'DIGITAL';
  standardRate: number;
  directCostEstimate: number;
  estimatedTime?: string;
  unitLabel?: string;
  imageUrl?: string;
  status: 'ACTIVE' | 'ARCHIVED';
}

export interface StockMovement {
  id: string;
  ownerId: string;
  movementDate: string;
  productId: string;
  productName?: string;
  sku?: string;
  type: 'PURCHASE' | 'SALE' | 'RETURN_IN' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'VOID_RESTORE';
  qtyDelta: number;
  unitCost: number;
  avgCostAfter?: number;
  stockAfter: number;
  refType?: string;
  refId?: string;
  notes?: string;
}

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  ownerId: string;
  entryNumber: string;
  entryDate: string;
  unitCode: ExtendedUnitCode;
  refType: string;
  refId?: string;
  description: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  status: 'POSTED' | 'REVERSED';
  reversesId?: string;
  idempotencyKey?: string;
  createdAt?: string;
}

export interface SaleItemSnapshot {
  productId: string;
  sku: string;
  name: string;
  qty: number;
  sellPrice: number;
  avgCostSnapshot: number;
  lineTotal: number;
  lineHpp: number;
}

export interface Sale {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  saleDate: string;
  unitCode: ExtendedUnitCode;
  customerName?: string;
  items: SaleItemSnapshot[];
  subtotal: number;
  discount: number;
  total: number;
  hppTotal: number;
  paidAmount: number;
  changeAmount?: number;
  remainingReceivable: number;
  paymentMethod: 'TUNAI' | 'TRANSFER' | 'QRIS';
  cashAccountCode?: string;
  status: 'COMPLETED' | 'RETURNED' | 'VOIDED';
  voidReason?: string;
  journalEntryId?: string;
  idempotencyKey?: string;
  createdAt?: string;
}

export interface CashTransaction {
  id: string;
  ownerId: string;
  txNumber: string;
  txDate: string;
  principalAmount: number;
  customerFee: number;
  providerFee: number;
  netFee: number;
  sourceAccountCode: string;
  destAccountCode: string;
  providerRef?: string;
  status: 'SUCCESS' | 'FAILED' | 'CANCELLED';
  notes?: string;
  journalEntryId?: string;
  createdAt?: string;
}

export type ServiceOrderStatus =
  | 'Baru'
  | 'Menunggu Dokumen'
  | 'Diproses'
  | 'Selesai'
  | 'Diserahkan'
  | 'Dibatalkan';

export interface ServiceOrder {
  id: string;
  ownerId: string;
  orderNumber: string;
  orderDate: string;
  targetDate?: string;
  unitCode: 'LEGAL' | 'DIGITAL';
  customerName: string;
  serviceName: string;
  quantity: number;
  unitPrice?: number;
  totalFee: number;
  directCost: number;
  paidAmount: number;
  remainingReceivable: number;
  cashAccountCode?: string;
  status: ServiceOrderStatus;
  documentChecklist?: string;
  notes?: string;
  revenueRecognized?: boolean;
  journalEntryId?: string;
  createdAt?: string;
}

export type RentalItemStatus =
  | 'Tersedia'
  | 'Dipesan'
  | 'Disewa'
  | 'Terlambat'
  | 'Perawatan'
  | 'Rusak'
  | 'Tidak Aktif';

export interface RentalItem {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  size: string;
  categoryName?: string;
  purchaseCost: number;
  rentalPrice: number;
  defaultDeposit?: number;
  condition?: string;
  status: RentalItemStatus;
}

export type RentalOrderStatus =
  | 'Dipesan'
  | 'Disewa'
  | 'Terlambat'
  | 'Dikembalikan'
  | 'Dibatalkan';

export interface RentalOrder {
  id: string;
  ownerId: string;
  orderNumber: string;
  rentalItemId: string;
  rentalItemName?: string;
  customerName: string;
  customerPhone?: string;
  startDate: string;
  endDate: string;
  rentalFee: number;
  depositAmount: number;
  depositStatus: 'HELD' | 'REFUNDED' | 'APPLIED' | 'NONE';
  lateFee?: number;
  damageFee?: number;
  paidAmount?: number;
  remainingReceivable?: number;
  cashAccountCode?: string;
  status: RentalOrderStatus;
  returnCondition?: string;
  notes?: string;
  createdAt?: string;
}

export interface FixedAsset {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  unitCode: ExtendedUnitCode;
  accountCode?: string;
  acquisitionDate?: string;
  acquisitionCost: number;
  usefulLifeMonths: number;
  accumulatedDepreciation?: number;
  maintenanceNote?: string;
  status: 'ACTIVE' | 'MAINTENANCE' | 'DISPOSED';
}

export interface AuditLog {
  id: string;
  ownerId: string;
  action: string;
  entity: string;
  entityId?: string;
  summary: string;
  timestamp: string;
}

export interface BackupLog {
  id: string;
  ownerId: string;
  backupDate: string;
  sizeBytes: number;
  recordCount: number;
  status: 'SUCCESS' | 'FAILED' | 'RESTORED';
  notes?: string;
}

export interface ReceiptData {
  businessName: string;
  address?: string;
  phone?: string;
  footer?: string;
  paperWidth: '58mm' | '80mm';
  receiptNumber: string;
  date: string;
  unitName: string;
  customerName?: string;
  paymentMethod: string;
  items: { name: string; qty: number; price: number; total: number }[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  changeAmount: number;
  remainingReceivable?: number;
  depositNote?: string;
}
