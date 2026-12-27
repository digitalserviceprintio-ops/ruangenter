import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  Account,
  AppSettings,
  AuditLog,
  BackupLog,
  BusinessUnit,
  CashTransaction,
  Category,
  Customer,
  ExtendedUnitCode,
  FixedAsset,
  JournalEntry,
  JournalLine,
  Product,
  RentalItem,
  RentalOrder,
  Sale,
  SaleItemSnapshot,
  ServiceItem,
  ServiceOrder,
  ServiceOrderStatus,
  StockMovement,
  Supplier,
} from '../types.ts';
import {
  calculateMovingWeightedAverage,
  hasBookingConflict,
  validateJournalLines,
} from './accounting.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  formatIDR,
  generateDocNumber,
  generateSafeId,
  getJakartaNowISO,
  getJakartaToday,
  getPeriodKey,
  roundMoney,
} from './format.ts';
import {
  buildDefaultAccounts,
  buildDefaultBusinessUnits,
  buildDefaultCategories,
  buildDefaultSettings,
  buildKonterSampleCatalog,
} from './seedData.ts';

function ensurePeriodOpen(dateStr: string, closedPeriods: string[] = []) {
  const period = getPeriodKey(dateStr);
  if (closedPeriods.includes(period)) {
    throw new Error(`Periode ${period} sudah ditutup buku. Buka kembali periode di menu Tutup Buku & Audit Log dengan otorisasi pemilik.`);
  }
}

function getAccountName(accounts: Account[], code: string, fallback = code): string {
  return accounts.find((a) => a.code === code)?.name || fallback;
}

function buildAuditLog(
  ownerId: string,
  action: string,
  entity: string,
  summary: string,
  entityId?: string
): AuditLog {
  return {
    id: generateSafeId('aud'),
    ownerId,
    action: action.slice(0, 80),
    entity: entity.slice(0, 60),
    ...(entityId ? { entityId: entityId.slice(0, 128) } : {}),
    summary: summary.slice(0, 300),
    timestamp: getJakartaNowISO(),
  };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function initializeOwnerMasterData(
  ownerId: string,
  email?: string | null,
  ownerName?: string | null
): Promise<AppSettings> {
  const settingsRef = doc(db, 'settings', ownerId);
  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      return snap.data() as AppSettings;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `settings/${ownerId}`);
  }

  // Seed ONLY master data & configuration (PRD Section 22: zero fake transactions/balances)
  const settings = buildDefaultSettings(ownerId, email, ownerName);
  const units = buildDefaultBusinessUnits(ownerId);
  const accounts = buildDefaultAccounts(ownerId);
  const categories = buildDefaultCategories(ownerId);

  const batch = writeBatch(db);
  batch.set(settingsRef, stripUndefined({ ...settings }));
  for (const u of units) {
    const { id, ...rest } = u;
    batch.set(doc(db, 'business_units', id), stripUndefined(rest));
  }
  for (const a of accounts) {
    const { id, ...rest } = a;
    batch.set(doc(db, 'accounts', id), stripUndefined(rest));
  }
  for (const c of categories) {
    const { id, ...rest } = c;
    batch.set(doc(db, 'categories', id), stripUndefined(rest));
  }
  const audit = buildAuditLog(ownerId, 'INIT_MASTER', 'settings', 'Inisialisasi master data 5 unit bisnis dan 25 akun CoA MPOS Kasir.');
  const { id: auditId, ...auditRest } = audit;
  batch.set(doc(db, 'audit_logs', auditId), stripUndefined(auditRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/init');
  }
  return settings;
}

async function listOwned<T>(colName: string, ownerId: string, maxRows = 300): Promise<T[]> {
  try {
    const q = query(collection(db, colName), where('ownerId', '==', ownerId), limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) } as T));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export interface WorkspaceSnapshot {
  settings: AppSettings;
  businessUnits: BusinessUnit[];
  accounts: Account[];
  categories: Category[];
  suppliers: Supplier[];
  customers: Customer[];
  products: Product[];
  services: ServiceItem[];
  stockMovements: StockMovement[];
  journalEntries: JournalEntry[];
  sales: Sale[];
  cashTransactions: CashTransaction[];
  serviceOrders: ServiceOrder[];
  rentalItems: RentalItem[];
  rentalOrders: RentalOrder[];
  fixedAssets: FixedAsset[];
  auditLogs: AuditLog[];
  backupLogs: BackupLog[];
}

export async function loadAllWorkspaceData(
  ownerId: string,
  email?: string | null,
  ownerName?: string | null
): Promise<WorkspaceSnapshot> {
  const settings = await initializeOwnerMasterData(ownerId, email, ownerName);
  const [
    businessUnits,
    accounts,
    categories,
    suppliers,
    customers,
    products,
    services,
    stockMovements,
    journalEntries,
    sales,
    cashTransactions,
    serviceOrders,
    rentalItems,
    rentalOrders,
    fixedAssets,
    auditLogs,
    backupLogs,
  ] = await Promise.all([
    listOwned<BusinessUnit>('business_units', ownerId, 20),
    listOwned<Account>('accounts', ownerId, 60),
    listOwned<Category>('categories', ownerId, 100),
    listOwned<Supplier>('suppliers', ownerId, 150),
    listOwned<Customer>('customers', ownerId, 200),
    listOwned<Product>('products', ownerId, 300),
    listOwned<ServiceItem>('services', ownerId, 150),
    listOwned<StockMovement>('stock_movements', ownerId, 300),
    listOwned<JournalEntry>('journal_entries', ownerId, 500),
    listOwned<Sale>('sales', ownerId, 300),
    listOwned<CashTransaction>('cash_transactions', ownerId, 300),
    listOwned<ServiceOrder>('service_orders', ownerId, 300),
    listOwned<RentalItem>('rental_items', ownerId, 150),
    listOwned<RentalOrder>('rental_orders', ownerId, 300),
    listOwned<FixedAsset>('fixed_assets', ownerId, 150),
    listOwned<AuditLog>('audit_logs', ownerId, 200),
    listOwned<BackupLog>('backup_logs', ownerId, 60),
  ]);

  return {
    settings,
    businessUnits: businessUnits.sort((a, b) => a.code.localeCompare(b.code)),
    accounts: accounts.sort((a, b) => a.code.localeCompare(b.code)),
    categories,
    suppliers,
    customers,
    products,
    services,
    stockMovements: stockMovements.sort((a, b) => b.movementDate.localeCompare(a.movementDate)),
    journalEntries: journalEntries.sort((a, b) => {
      const dc = b.entryDate.localeCompare(a.entryDate);
      return dc !== 0 ? dc : (b.createdAt || '').localeCompare(a.createdAt || '');
    }),
    sales: sales.sort((a, b) => (b.createdAt || b.saleDate).localeCompare(a.createdAt || a.saleDate)),
    cashTransactions: cashTransactions.sort((a, b) => (b.createdAt || b.txDate).localeCompare(a.createdAt || a.txDate)),
    serviceOrders: serviceOrders.sort((a, b) => (b.createdAt || b.orderDate).localeCompare(a.createdAt || a.orderDate)),
    rentalItems,
    rentalOrders: rentalOrders.sort((a, b) => b.startDate.localeCompare(a.startDate)),
    fixedAssets,
    auditLogs: auditLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    backupLogs: backupLogs.sort((a, b) => b.backupDate.localeCompare(a.backupDate)),
  };
}

// Generic CRUD helpers for simple masters
export async function saveSettings(ownerId: string, next: AppSettings, auditSummary?: string) {
  const payload = { ...next, ownerId, updatedAt: getJakartaNowISO() };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', ownerId), stripUndefined(payload));
    if (auditSummary) {
      const log = buildAuditLog(ownerId, 'UPDATE_SETTINGS', 'settings', auditSummary, ownerId);
      const { id, ...rest } = log;
      batch.set(doc(db, 'audit_logs', id), stripUndefined(rest));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `settings/${ownerId}`);
  }
}

export async function updateBusinessUnit(
  ownerId: string,
  unit: BusinessUnit,
  auditSummary?: string
) {
  const name = unit.name.trim();
  const revenueModel = unit.revenueModel.trim();
  if (!name || name.length > 80) {
    throw new Error('Nama unit usaha wajib diisi (maksimal 80 karakter).');
  }
  if (!revenueModel || revenueModel.length > 300) {
    throw new Error('Deskripsi / model pendapatan wajib diisi (maksimal 300 karakter).');
  }
  const plannedCapital = Math.max(0, roundMoney(Number(unit.plannedCapital) || 0));
  const monthlyTarget = Math.max(0, roundMoney(Number(unit.monthlyTarget) || 0));
  const payload = {
    ownerId,
    code: unit.code,
    name,
    revenueModel,
    plannedCapital,
    monthlyTarget,
    active: Boolean(unit.active),
  };
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'business_units', unit.id), payload);
    if (auditSummary) {
      const log = buildAuditLog(ownerId, 'UPDATE_BUSINESS_UNIT', 'business_units', auditSummary, unit.id);
      const { id, ...rest } = log;
      batch.set(doc(db, 'audit_logs', id), stripUndefined(rest));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `business_units/${unit.id}`);
  }
}

export async function deleteBusinessUnit(ownerId: string, unit: BusinessUnit) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'business_units', unit.id));
    const log = buildAuditLog(
      ownerId,
      'DELETE_BUSINESS_UNIT',
      'business_units',
      `Unit usaha ${unit.code} ("${unit.name}") dihapus oleh pemilik.`,
      unit.id
    );
    const { id, ...rest } = log;
    batch.set(doc(db, 'audit_logs', id), stripUndefined(rest));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `business_units/${unit.id}`);
  }
}

export async function saveCategory(ownerId: string, cat: Omit<Category, 'id' | 'ownerId'>, existingId?: string) {
  const id = existingId || generateSafeId('cat');
  try {
    await setDoc(doc(db, 'categories', id), stripUndefined({ ...cat, ownerId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
  }
}

export async function deleteCategory(id: string) {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

export async function saveSupplier(ownerId: string, sup: Omit<Supplier, 'id' | 'ownerId'>, existingId?: string) {
  const id = existingId || generateSafeId('sup');
  try {
    await setDoc(doc(db, 'suppliers', id), stripUndefined({ ...sup, ownerId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `suppliers/${id}`);
  }
}

export async function deleteSupplier(id: string) {
  try {
    await deleteDoc(doc(db, 'suppliers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `suppliers/${id}`);
  }
}

export async function saveCustomer(ownerId: string, cust: Omit<Customer, 'id' | 'ownerId'>, existingId?: string) {
  const id = existingId || generateSafeId('cus');
  try {
    await setDoc(doc(db, 'customers', id), stripUndefined({ ...cust, ownerId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `customers/${id}`);
  }
}

export async function deleteCustomer(id: string) {
  try {
    await deleteDoc(doc(db, 'customers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
  }
}

export async function saveProduct(ownerId: string, data: Omit<Product, 'id' | 'ownerId'>, existing?: Product) {
  const id = existing?.id || generateSafeId('prd');
  const priceHistory = existing?.priceHistory ? [...existing.priceHistory] : [];
  if (
    existing &&
    (existing.sellPrice !== data.sellPrice || existing.purchasePrice !== data.purchasePrice)
  ) {
    priceHistory.unshift({
      date: getJakartaToday(),
      oldPurchase: existing.purchasePrice,
      newPurchase: data.purchasePrice,
      oldSell: existing.sellPrice,
      newSell: data.sellPrice,
      reason: 'Perubahan harga disetujui pemilik',
    });
  }
  const payload = stripUndefined({
    ...data,
    ownerId,
    priceHistory: priceHistory.slice(0, 30),
    updatedAt: getJakartaNowISO(),
  });
  const batch = writeBatch(db);
  batch.set(doc(db, 'products', id), payload);
  const log = buildAuditLog(
    ownerId,
    existing ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
    'products',
    `${existing ? 'Perbarui' : 'Tambah'} produk ${data.sku} - ${data.name} (Jual: ${formatIDR(data.sellPrice)})`,
    id
  );
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
  }
  return id;
}

export async function deleteProduct(product: Product) {
  if (product.usedInTransactions) {
    throw new Error('Produk yang sudah dipakai dalam transaksi tidak boleh dihapus permanen. Gunakan Arsip.');
  }
  try {
    await deleteDoc(doc(db, 'products', product.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
  }
}

export async function saveServiceItem(ownerId: string, item: Omit<ServiceItem, 'id' | 'ownerId'>, existingId?: string) {
  const id = existingId || generateSafeId('srv');
  try {
    await setDoc(doc(db, 'services', id), stripUndefined({ ...item, ownerId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `services/${id}`);
  }
}

export async function deleteServiceItem(id: string) {
  try {
    await deleteDoc(doc(db, 'services', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `services/${id}`);
  }
}

export async function seedKonterSampleCatalog(params: {
  ownerId: string;
  existingCategories: Category[];
  existingProducts: Product[];
  existingServices: ServiceItem[];
}): Promise<{ addedCategories: number; addedProducts: number; addedServices: number; updatedImages: number }> {
  const { ownerId, existingCategories, existingProducts, existingServices } = params;
  const sample = buildKonterSampleCatalog(ownerId);
  const existingCatNames = new Set(existingCategories.map((c) => c.name.trim().toLowerCase()));
  const existingProdBySku = new Map(existingProducts.map((p) => [p.sku.trim().toUpperCase(), p]));
  const existingSrvByCode = new Map(existingServices.map((s) => [s.code.trim().toUpperCase(), s]));

  const batch = writeBatch(db);
  let addedCategories = 0;
  let addedProducts = 0;
  let addedServices = 0;
  let updatedImages = 0;

  for (const cat of sample.categories) {
    if (!existingCatNames.has(cat.name.trim().toLowerCase())) {
      const { id, ...rest } = cat;
      batch.set(doc(db, 'categories', id), stripUndefined(rest));
      addedCategories += 1;
    }
  }

  for (const prod of sample.products) {
    const existing = existingProdBySku.get(prod.sku.trim().toUpperCase());
    if (!existing) {
      const { id, ...rest } = prod;
      batch.set(doc(db, 'products', id), stripUndefined(rest));
      addedProducts += 1;
    } else if (!existing.imageUrl && prod.imageUrl) {
      batch.update(doc(db, 'products', existing.id), {
        imageUrl: prod.imageUrl,
        updatedAt: getJakartaNowISO(),
      });
      updatedImages += 1;
    }
  }

  for (const srv of sample.services) {
    const existing = existingSrvByCode.get(srv.code.trim().toUpperCase());
    if (!existing) {
      const { id, ...rest } = srv;
      batch.set(doc(db, 'services', id), stripUndefined(rest));
      addedServices += 1;
    } else if (!existing.imageUrl && srv.imageUrl) {
      batch.update(doc(db, 'services', existing.id), {
        imageUrl: srv.imageUrl,
      });
      updatedImages += 1;
    }
  }

  if (addedCategories + addedProducts + addedServices + updatedImages === 0) {
    return { addedCategories: 0, addedProducts: 0, addedServices: 0, updatedImages: 0 };
  }

  const log = buildAuditLog(
    ownerId,
    'SEED_KONTER_CATALOG',
    'products',
    `Sinkron katalog Konter: +${addedProducts} produk, +${addedServices} jasa, +${addedCategories} kategori, ${updatedImages} gambar dilengkapi.`
  );
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'konter_sample_catalog');
  }
  return { addedCategories, addedProducts, addedServices, updatedImages };
}

/**
 * Atomic stock purchase (persediaan + moving weighted average + jurnal)
 */
export async function recordStockPurchase(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  product: Product;
  qty: number;
  unitCost: number;
  date: string;
  paymentType: 'CASH' | 'CREDIT';
  cashAccountCode: string;
  notes?: string;
}) {
  const { ownerId, accounts, settings, product, qty, unitCost, date, paymentType, cashAccountCode, notes } = params;
  ensurePeriodOpen(date, settings.closedPeriods);
  if (qty <= 0 || unitCost < 0) throw new Error('Kuantitas harus > 0 dan harga beli valid.');

  const totalCost = roundMoney(qty * unitCost);
  const newAvgCost = calculateMovingWeightedAverage(product.stock, product.avgCost, qty, unitCost);
  const newStock = roundMoney(product.stock + qty);

  const creditCode = paymentType === 'CREDIT' ? '2001' : cashAccountCode;
  const lines: JournalLine[] = [
    { accountCode: '1101', accountName: getAccountName(accounts, '1101', 'Persediaan Barang'), debit: totalCost, credit: 0, memo: `Beli ${qty} ${product.name}` },
    { accountCode: creditCode, accountName: getAccountName(accounts, creditCode), debit: 0, credit: totalCost, memo: paymentType === 'CREDIT' ? 'Utang supplier' : 'Pembayaran stok' },
  ];
  const check = validateJournalLines(lines);
  if (!check.valid) throw new Error(check.error);

  const entryId = generateSafeId('jrn');
  const movId = generateSafeId('mov');
  const batch = writeBatch(db);

  // Do NOT auto-change sellPrice (FR-04 requires owner approval); store pendingSupplierCost if changed
  const productUpdate: Record<string, unknown> = {
    stock: newStock,
    avgCost: newAvgCost,
    usedInTransactions: true,
    updatedAt: getJakartaNowISO(),
  };
  if (Math.abs(unitCost - product.purchasePrice) > 0.01) {
    productUpdate.pendingSupplierCost = unitCost;
  }
  batch.update(doc(db, 'products', product.id), productUpdate);

  batch.set(doc(db, 'stock_movements', movId), stripUndefined({
    ownerId,
    movementDate: date,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    type: 'PURCHASE',
    qtyDelta: qty,
    unitCost,
    avgCostAfter: newAvgCost,
    stockAfter: newStock,
    refType: 'PURCHASE',
    refId: entryId,
    notes: notes || `Pembelian stok ${product.name}`,
  }));

  batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
    ownerId,
    entryNumber: generateDocNumber('JRN', date),
    entryDate: date,
    unitCode: 'STORE',
    refType: 'PURCHASE',
    refId: movId,
    description: `Pembelian stok ${qty}x ${product.name}${notes ? ` (${notes})` : ''}`,
    lines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    status: 'POSTED',
    createdAt: getJakartaNowISO(),
  }));

  const log = buildAuditLog(ownerId, 'STOCK_PURCHASE', 'products', `Pembelian ${qty}x ${product.name} @${formatIDR(unitCost)} (HPP rata-rata baru: ${formatIDR(newAvgCost)})`, product.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'stock_purchase');
  }
}

/**
 * Atomic manual stock adjustment
 */
export async function recordStockAdjustment(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  product: Product;
  qtyDelta: number; // positive = add, negative = reduce
  date: string;
  notes: string;
}) {
  const { ownerId, accounts, settings, product, qtyDelta, date, notes } = params;
  ensurePeriodOpen(date, settings.closedPeriods);
  if (qtyDelta === 0) throw new Error('Perubahan stok tidak boleh nol.');
  const newStock = roundMoney(product.stock + qtyDelta);
  if (newStock < 0) throw new Error('Stok akhir tidak boleh negatif.');

  const value = roundMoney(Math.abs(qtyDelta) * product.avgCost);
  const movId = generateSafeId('mov');
  const entryId = generateSafeId('jrn');
  const batch = writeBatch(db);

  batch.update(doc(db, 'products', product.id), {
    stock: newStock,
    usedInTransactions: true,
    updatedAt: getJakartaNowISO(),
  });

  batch.set(doc(db, 'stock_movements', movId), stripUndefined({
    ownerId,
    movementDate: date,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    type: qtyDelta > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
    qtyDelta,
    unitCost: product.avgCost,
    avgCostAfter: product.avgCost,
    stockAfter: newStock,
    refType: 'ADJUSTMENT',
    refId: entryId,
    notes,
  }));

  if (value > 0) {
    const lines: JournalLine[] =
      qtyDelta > 0
        ? [
            { accountCode: '1101', accountName: getAccountName(accounts, '1101'), debit: value, credit: 0 },
            { accountCode: '3001', accountName: getAccountName(accounts, '3001'), debit: 0, credit: value, memo: 'Penyesuaian stok masuk' },
          ]
        : [
            { accountCode: '5001', accountName: getAccountName(accounts, '5001'), debit: value, credit: 0, memo: 'Selisih stok opname' },
            { accountCode: '1101', accountName: getAccountName(accounts, '1101'), debit: 0, credit: value },
          ];
    const check = validateJournalLines(lines);
    if (check.valid) {
      batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
        ownerId,
        entryNumber: generateDocNumber('ADJ', date),
        entryDate: date,
        unitCode: 'STORE',
        refType: 'ADJUSTMENT',
        refId: movId,
        description: `Penyesuaian stok ${product.name}: ${qtyDelta > 0 ? '+' : ''}${qtyDelta} (${notes})`,
        lines,
        totalDebit: check.totalDebit,
        totalCredit: check.totalCredit,
        status: 'POSTED',
        createdAt: getJakartaNowISO(),
      }));
    }
  }

  const log = buildAuditLog(ownerId, 'STOCK_ADJUST', 'products', `Opname ${product.name}: ${qtyDelta > 0 ? '+' : ''}${qtyDelta} (${notes})`, product.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'stock_adjustment');
  }
}

/**
 * FR-05 Atomic Integrated POS Sale
 */
export async function recordPOSSale(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  products: Product[];
  existingSales: Sale[];
  saleDate: string;
  customerName: string;
  cart: { productId: string; qty: number }[];
  discount: number;
  paymentMethod: 'TUNAI' | 'TRANSFER' | 'QRIS';
  cashAccountCode: string;
  paidAmount: number;
  idempotencyKey: string;
  unitCode?: ExtendedUnitCode;
}): Promise<Sale> {
  const {
    ownerId, accounts, settings, products, existingSales, saleDate, customerName,
    cart, discount, paymentMethod, cashAccountCode, paidAmount, idempotencyKey,
    unitCode = 'STORE',
  } = params;
  ensurePeriodOpen(saleDate, settings.closedPeriods);

  if (existingSales.some((s) => s.idempotencyKey === idempotencyKey)) {
    throw new Error('Transaksi ganda dicegah (idempotency key sudah tercatat).');
  }
  if (cart.length === 0) throw new Error('Keranjang belanja kosong.');

  const items: SaleItemSnapshot[] = [];
  let subtotal = 0;
  let hppTotal = 0;
  const prodUpdates: { product: Product; qty: number; newStock: number }[] = [];

  for (const row of cart) {
    const prod = products.find((p) => p.id === row.productId);
    if (!prod) throw new Error('Produk tidak ditemukan.');
    if (row.qty <= 0) throw new Error(`Kuantitas ${prod.name} harus > 0.`);
    if (prod.stock < row.qty) {
      throw new Error(`Stok ${prod.name} tidak cukup (tersedia ${prod.stock}, diminta ${row.qty}).`);
    }
    const lineTotal = roundMoney(prod.sellPrice * row.qty);
    const lineHpp = roundMoney(prod.avgCost * row.qty);
    subtotal = roundMoney(subtotal + lineTotal);
    hppTotal = roundMoney(hppTotal + lineHpp);
    items.push({
      productId: prod.id,
      sku: prod.sku,
      name: prod.name,
      qty: row.qty,
      sellPrice: prod.sellPrice,
      avgCostSnapshot: prod.avgCost,
      lineTotal,
      lineHpp,
    });
    prodUpdates.push({ product: prod, qty: row.qty, newStock: roundMoney(prod.stock - row.qty) });
  }

  const safeDiscount = Math.min(subtotal, Math.max(0, roundMoney(discount)));
  const total = roundMoney(subtotal - safeDiscount);
  const appliedPaid = Math.min(total, Math.max(0, roundMoney(paidAmount)));
  const changeAmount = paidAmount > total ? roundMoney(paidAmount - total) : 0;
  const remainingReceivable = roundMoney(total - appliedPaid);

  if (remainingReceivable > 0 && !settings.allowPartialPayment) {
    throw new Error('Pembayaran sebagian sedang dinonaktifkan di pengaturan.');
  }

  const lines: JournalLine[] = [];
  if (appliedPaid > 0) {
    lines.push({
      accountCode: cashAccountCode,
      accountName: getAccountName(accounts, cashAccountCode),
      debit: appliedPaid,
      credit: 0,
      memo: `Penerimaan ${paymentMethod}`,
    });
  }
  if (remainingReceivable > 0) {
    lines.push({
      accountCode: '1004',
      accountName: getAccountName(accounts, '1004', 'Piutang Usaha'),
      debit: remainingReceivable,
      credit: 0,
      memo: `Piutang ${customerName || 'Pelanggan'}`,
    });
  }
  lines.push({
    accountCode: '4001',
    accountName: getAccountName(accounts, '4001', 'Penjualan Barang'),
    debit: 0,
    credit: total,
  });
  if (hppTotal > 0) {
    lines.push({
      accountCode: '5001',
      accountName: getAccountName(accounts, '5001', 'HPP Barang'),
      debit: hppTotal,
      credit: 0,
    });
    lines.push({
      accountCode: '1101',
      accountName: getAccountName(accounts, '1101', 'Persediaan Barang'),
      debit: 0,
      credit: hppTotal,
    });
  }

  const check = validateJournalLines(lines);
  if (!check.valid) throw new Error(check.error);

  const saleId = generateSafeId('sls');
  const entryId = generateSafeId('jrn');
  const invoiceNumber = generateDocNumber('POS', saleDate);
  const nowIso = getJakartaNowISO();

  const sale: Sale = {
    id: saleId,
    ownerId,
    invoiceNumber,
    saleDate,
    unitCode,
    customerName: (customerName || 'Pelanggan Umum').slice(0, 120),
    items,
    subtotal,
    discount: safeDiscount,
    total,
    hppTotal,
    paidAmount: appliedPaid,
    changeAmount,
    remainingReceivable,
    paymentMethod,
    cashAccountCode,
    status: 'COMPLETED',
    journalEntryId: entryId,
    idempotencyKey,
    createdAt: nowIso,
  };

  const batch = writeBatch(db);
  const { id: _sid, ...saleRest } = sale;
  batch.set(doc(db, 'sales', saleId), stripUndefined(saleRest));

  for (const upd of prodUpdates) {
    batch.update(doc(db, 'products', upd.product.id), {
      stock: upd.newStock,
      usedInTransactions: true,
      updatedAt: nowIso,
    });
    const movId = generateSafeId('mov');
    batch.set(doc(db, 'stock_movements', movId), stripUndefined({
      ownerId,
      movementDate: saleDate,
      productId: upd.product.id,
      productName: upd.product.name,
      sku: upd.product.sku,
      type: 'SALE',
      qtyDelta: -upd.qty,
      unitCost: upd.product.avgCost,
      avgCostAfter: upd.product.avgCost,
      stockAfter: upd.newStock,
      refType: 'POS',
      refId: saleId,
      notes: `Penjualan ${invoiceNumber}`,
    }));
  }

  batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
    ownerId,
    entryNumber: generateDocNumber('JRN', saleDate),
    entryDate: saleDate,
    unitCode,
    refType: 'POS',
    refId: saleId,
    description: `Penjualan POS ${invoiceNumber} - ${sale.customerName}`.slice(0, 300),
    lines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    status: 'POSTED',
    idempotencyKey,
    createdAt: nowIso,
  }));

  const log = buildAuditLog(ownerId, 'POS_SALE', 'sales', `Nota ${invoiceNumber} total ${formatIDR(total)} (HPP ${formatIDR(hppTotal)}, piutang ${formatIDR(remainingReceivable)})`, saleId);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sales');
  }
  return sale;
}

/**
 * BR-004 Void/Return POS sale with reversing journal entry and stock restore
 */
export async function voidOrReturnPOSSale(params: {
  ownerId: string;
  settings: AppSettings;
  sale: Sale;
  products: Product[];
  journalEntries: JournalEntry[];
  mode: 'VOIDED' | 'RETURNED';
  reason: string;
}) {
  const { ownerId, settings, sale, products, journalEntries, mode, reason } = params;
  const today = getJakartaToday();
  ensurePeriodOpen(today, settings.closedPeriods);
  if (sale.status !== 'COMPLETED') throw new Error('Transaksi ini sudah dibatalkan/diretur sebelumnya.');

  const origJournal = journalEntries.find((j) => j.id === sale.journalEntryId);
  const batch = writeBatch(db);

  batch.update(doc(db, 'sales', sale.id), {
    status: mode,
    voidReason: reason.slice(0, 240),
  });

  // Restore inventory
  for (const item of sale.items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) continue;
    const newStock = roundMoney(prod.stock + item.qty);
    batch.update(doc(db, 'products', prod.id), {
      stock: newStock,
      updatedAt: getJakartaNowISO(),
    });
    const movId = generateSafeId('mov');
    batch.set(doc(db, 'stock_movements', movId), stripUndefined({
      ownerId,
      movementDate: today,
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      type: mode === 'RETURNED' ? 'RETURN_IN' : 'VOID_RESTORE',
      qtyDelta: item.qty,
      unitCost: item.avgCostSnapshot,
      avgCostAfter: prod.avgCost,
      stockAfter: newStock,
      refType: mode,
      refId: sale.id,
      notes: `${mode === 'RETURNED' ? 'Retur' : 'Batal'} ${sale.invoiceNumber}: ${reason}`,
    }));
  }

  // Reversing journal entry (swap debit & credit)
  if (origJournal && origJournal.status === 'POSTED') {
    const revLines: JournalLine[] = origJournal.lines.map((l) => ({
      accountCode: l.accountCode,
      accountName: l.accountName,
      debit: l.credit,
      credit: l.debit,
      memo: `Pembalik ${origJournal.entryNumber}`,
    }));
    const revId = generateSafeId('jrn');
    batch.update(doc(db, 'journal_entries', origJournal.id), { status: 'REVERSED' });
    batch.set(doc(db, 'journal_entries', revId), stripUndefined({
      ownerId,
      entryNumber: generateDocNumber('REV', today),
      entryDate: today,
      unitCode: origJournal.unitCode,
      refType: mode,
      refId: sale.id,
      description: `Jurnal pembalik ${mode === 'RETURNED' ? 'retur' : 'batal'} ${sale.invoiceNumber}: ${reason}`,
      lines: revLines,
      totalDebit: origJournal.totalDebit,
      totalCredit: origJournal.totalCredit,
      status: 'POSTED',
      reversesId: origJournal.id,
      createdAt: getJakartaNowISO(),
    }));
  }

  const log = buildAuditLog(ownerId, `POS_${mode}`, 'sales', `${mode === 'RETURNED' ? 'Retur' : 'Pembatalan'} nota ${sale.invoiceNumber}: ${reason}`, sale.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sales/void');
  }
}

/**
 * FR-06 & BR-007: Enter Cash transaction (separate principal from fee!)
 */
export async function recordCashTransaction(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  txDate: string;
  principalAmount: number;
  customerFee: number;
  providerFee: number;
  sourceAccountCode: string; // e.g., 1002 Kas Enter Cash paid out to customer
  destAccountCode: string;   // e.g., 1003 Bank received transfer from customer
  providerRef?: string;
  status: 'SUCCESS' | 'FAILED' | 'CANCELLED';
  notes?: string;
}) {
  const {
    ownerId, accounts, settings, txDate, principalAmount, customerFee, providerFee,
    sourceAccountCode, destAccountCode, providerRef, status, notes,
  } = params;
  ensurePeriodOpen(txDate, settings.closedPeriods);

  const netFee = roundMoney(customerFee - providerFee);
  const txId = generateSafeId('csh');
  const entryId = generateSafeId('jrn');
  const txNumber = generateDocNumber('CSH', txDate);
  const nowIso = getJakartaNowISO();

  const batch = writeBatch(db);
  batch.set(doc(db, 'cash_transactions', txId), stripUndefined({
    ownerId,
    txNumber,
    txDate,
    principalAmount,
    customerFee,
    providerFee,
    netFee,
    sourceAccountCode,
    destAccountCode,
    providerRef: (providerRef || '').slice(0, 120),
    status,
    notes: (notes || '').slice(0, 240),
    journalEntryId: status === 'SUCCESS' ? entryId : undefined,
    createdAt: nowIso,
  }));

  // Only SUCCESS transactions impact revenue and cash balances!
  if (status === 'SUCCESS') {
    const lines: JournalLine[] = [];
    // Transfer of principal (NOT revenue!)
    if (principalAmount > 0 && sourceAccountCode !== destAccountCode) {
      lines.push({ accountCode: destAccountCode, accountName: getAccountName(accounts, destAccountCode), debit: principalAmount, credit: 0, memo: 'Dana pokok tarik tunai' });
      lines.push({ accountCode: sourceAccountCode, accountName: getAccountName(accounts, sourceAccountCode), debit: 0, credit: principalAmount, memo: 'Penyerahan tunai pokok' });
    }
    // Customer Fee = Revenue (4002)
    if (customerFee > 0) {
      lines.push({ accountCode: destAccountCode, accountName: getAccountName(accounts, destAccountCode), debit: customerFee, credit: 0, memo: 'Fee pelanggan' });
      lines.push({ accountCode: '4002', accountName: getAccountName(accounts, '4002', 'Fee Transaksi'), debit: 0, credit: customerFee });
    }
    // Provider Fee = Direct Expense (5002)
    if (providerFee > 0) {
      lines.push({ accountCode: '5002', accountName: getAccountName(accounts, '5002', 'Biaya Provider'), debit: providerFee, credit: 0 });
      lines.push({ accountCode: destAccountCode, accountName: getAccountName(accounts, destAccountCode), debit: 0, credit: providerFee, memo: 'Potongan provider' });
    }
    const check = validateJournalLines(lines);
    if (!check.valid) throw new Error(check.error);

    batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
      ownerId,
      entryNumber: generateDocNumber('JRN', txDate),
      entryDate: txDate,
      unitCode: 'CASH',
      refType: 'ENTER_CASH',
      refId: txId,
      description: `Tarik Tunai ${txNumber} pokok ${formatIDR(principalAmount)} · Fee bersih ${formatIDR(netFee)}`,
      lines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      status: 'POSTED',
      createdAt: nowIso,
    }));
  }

  const log = buildAuditLog(ownerId, 'ENTER_CASH', 'cash_transactions', `${txNumber} (${status}) pokok ${formatIDR(principalAmount)}, fee bersih ${formatIDR(netFee)}`, txId);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
    return { id: txId, txNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'cash_transactions');
    throw err;
  }
}

/**
 * FR-07 & FR-09: Enter Legal / Enter Digital accrual service order
 */
export async function recordServiceOrder(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  unitCode: 'LEGAL' | 'DIGITAL';
  orderDate: string;
  targetDate?: string;
  customerName: string;
  serviceName: string;
  quantity: number;
  unitPrice: number;
  directCost: number;
  paidAmount: number;
  cashAccountCode: string;
  status: ServiceOrderStatus;
  documentChecklist?: string;
  notes?: string;
}) {
  const {
    ownerId, accounts, settings, unitCode, orderDate, targetDate, customerName,
    serviceName, quantity, unitPrice, directCost, paidAmount, cashAccountCode,
    status, documentChecklist, notes,
  } = params;
  ensurePeriodOpen(orderDate, settings.closedPeriods);

  const totalFee = roundMoney(quantity * unitPrice);
  const appliedPaid = Math.min(totalFee, Math.max(0, roundMoney(paidAmount)));
  const remainingReceivable = roundMoney(totalFee - appliedPaid);
  const orderId = generateSafeId('srvord');
  const entryId = generateSafeId('jrn');
  const orderNumber = generateDocNumber(unitCode === 'LEGAL' ? 'LGL' : 'DGT', orderDate);
  const nowIso = getJakartaNowISO();
  const revCode = unitCode === 'LEGAL' ? '4003' : '4005';

  const lines: JournalLine[] = [];
  if (status !== 'Dibatalkan') {
    if (appliedPaid > 0) {
      lines.push({ accountCode: cashAccountCode, accountName: getAccountName(accounts, cashAccountCode), debit: appliedPaid, credit: 0, memo: 'DP / Pelunasan jasa' });
    }
    if (remainingReceivable > 0) {
      lines.push({ accountCode: '1004', accountName: getAccountName(accounts, '1004'), debit: remainingReceivable, credit: 0, memo: `Piutang ${customerName}` });
    }
    if (totalFee > 0) {
      lines.push({ accountCode: revCode, accountName: getAccountName(accounts, revCode), debit: 0, credit: totalFee });
    }
    if (directCost > 0) {
      lines.push({ accountCode: '5003', accountName: getAccountName(accounts, '5003', 'Biaya Langsung Jasa'), debit: directCost, credit: 0 });
      lines.push({ accountCode: cashAccountCode, accountName: getAccountName(accounts, cashAccountCode), debit: 0, credit: directCost, memo: 'Pembayaran biaya langsung jasa' });
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'service_orders', orderId), stripUndefined({
    ownerId,
    orderNumber,
    orderDate,
    targetDate: targetDate || orderDate,
    unitCode,
    customerName: customerName.slice(0, 120),
    serviceName: serviceName.slice(0, 160),
    quantity,
    unitPrice,
    totalFee,
    directCost,
    paidAmount: appliedPaid,
    remainingReceivable,
    cashAccountCode,
    status,
    documentChecklist: (documentChecklist || '').slice(0, 300),
    notes: (notes || '').slice(0, 300),
    revenueRecognized: status !== 'Dibatalkan' && totalFee > 0,
    journalEntryId: lines.length >= 2 ? entryId : undefined,
    createdAt: nowIso,
  }));

  if (lines.length >= 2) {
    const check = validateJournalLines(lines);
    if (!check.valid) throw new Error(check.error);
    batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
      ownerId,
      entryNumber: generateDocNumber('JRN', orderDate),
      entryDate: orderDate,
      unitCode,
      refType: unitCode,
      refId: orderId,
      description: `${unitCode === 'LEGAL' ? 'Jasa' : 'Konter'} ${orderNumber} - ${serviceName} (${customerName})`.slice(0, 300),
      lines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      status: 'POSTED',
      createdAt: nowIso,
    }));
  }

  const log = buildAuditLog(ownerId, `CREATE_${unitCode}`, 'service_orders', `${orderNumber} ${serviceName} ${formatIDR(totalFee)} (${customerName})`, orderId);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
    return { id: orderId, orderNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'service_orders');
    throw err;
  }
}

export async function updateServiceOrderStatus(ownerId: string, order: ServiceOrder, newStatus: ServiceOrderStatus) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'service_orders', order.id), { status: newStatus });
  const log = buildAuditLog(ownerId, 'STATUS_SERVICE', 'service_orders', `Status ${order.orderNumber} diubah ke ${newStatus}`, order.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `service_orders/${order.id}`);
  }
}

/**
 * FR-08: Rental Item CRUD & Booking with Deposit Liability + Overlap Prevention (BR-008, BR-016)
 */
export async function saveRentalItem(ownerId: string, item: Omit<RentalItem, 'id' | 'ownerId'>, existingId?: string) {
  const id = existingId || generateSafeId('cst');
  try {
    await setDoc(doc(db, 'rental_items', id), stripUndefined({ ...item, ownerId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rental_items/${id}`);
  }
}

export async function recordRentalBooking(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  existingOrders: RentalOrder[];
  rentalItem: RentalItem;
  customerName: string;
  customerPhone: string;
  startDate: string;
  endDate: string;
  rentalFee: number;
  depositAmount: number;
  paidAmount: number;
  cashAccountCode: string;
  notes?: string;
}) {
  const {
    ownerId, accounts, settings, existingOrders, rentalItem, customerName, customerPhone,
    startDate, endDate, rentalFee, depositAmount, paidAmount, cashAccountCode, notes,
  } = params;
  if (endDate < startDate) throw new Error('Tanggal selesai sewa tidak boleh lebih awal dari tanggal mulai.');
  ensurePeriodOpen(startDate, settings.closedPeriods);

  // BR-016: Prevent booking conflict
  const conflict = hasBookingConflict(existingOrders, rentalItem.id, startDate, endDate);
  if (conflict) {
    throw new Error(`Bentrok jadwal! Koleksi "${rentalItem.name}" sudah dibooking oleh ${conflict.customerName} (${conflict.startDate} s/d ${conflict.endDate}, No: ${conflict.orderNumber}).`);
  }

  const orderId = generateSafeId('rnt');
  const entryId = generateSafeId('jrn');
  const orderNumber = generateDocNumber('RNT', startDate);
  const appliedPaid = Math.min(rentalFee, Math.max(0, roundMoney(paidAmount)));
  const remainingReceivable = roundMoney(rentalFee - appliedPaid);
  const nowIso = getJakartaNowISO();

  // BR-008: Deposit recorded as liability (2002), NOT revenue!
  const lines: JournalLine[] = [];
  if (appliedPaid + depositAmount > 0) {
    lines.push({
      accountCode: cashAccountCode,
      accountName: getAccountName(accounts, cashAccountCode),
      debit: roundMoney(appliedPaid + depositAmount),
      credit: 0,
      memo: `Sewa ${formatIDR(appliedPaid)} + Deposit ${formatIDR(depositAmount)}`,
    });
  }
  if (remainingReceivable > 0) {
    lines.push({ accountCode: '1004', accountName: getAccountName(accounts, '1004'), debit: remainingReceivable, credit: 0 });
  }
  if (rentalFee > 0) {
    lines.push({ accountCode: '4004', accountName: getAccountName(accounts, '4004', 'Pendapatan Sewa'), debit: 0, credit: rentalFee });
  }
  if (depositAmount > 0) {
    lines.push({ accountCode: '2002', accountName: getAccountName(accounts, '2002', 'Deposit Rental'), debit: 0, credit: depositAmount, memo: 'Kewajiban deposit jaminan' });
  }

  const check = validateJournalLines(lines);
  if (!check.valid) throw new Error(check.error);

  const batch = writeBatch(db);
  batch.set(doc(db, 'rental_orders', orderId), stripUndefined({
    ownerId,
    orderNumber,
    rentalItemId: rentalItem.id,
    rentalItemName: rentalItem.name.slice(0, 140),
    customerName: customerName.slice(0, 120),
    customerPhone: customerPhone.slice(0, 40),
    startDate,
    endDate,
    rentalFee,
    depositAmount,
    depositStatus: depositAmount > 0 ? 'HELD' : 'NONE',
    lateFee: 0,
    damageFee: 0,
    paidAmount: appliedPaid,
    remainingReceivable,
    cashAccountCode,
    status: 'Dipesan',
    notes: (notes || '').slice(0, 240),
    createdAt: nowIso,
  }));

  batch.update(doc(db, 'rental_items', rentalItem.id), { status: 'Dipesan' });

  batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
    ownerId,
    entryNumber: generateDocNumber('JRN', startDate),
    entryDate: startDate,
    unitCode: 'COSTUME',
    refType: 'RENTAL_BOOKING',
    refId: orderId,
    description: `Booking Sewa Baju ${orderNumber} - ${rentalItem.name} (${customerName})`.slice(0, 300),
    lines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    status: 'POSTED',
    createdAt: nowIso,
  }));

  const log = buildAuditLog(ownerId, 'RENTAL_BOOKING', 'rental_orders', `${orderNumber} ${rentalItem.name} (${startDate} s/d ${endDate}) Deposit ${formatIDR(depositAmount)}`, orderId);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
    return { id: orderId, orderNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'rental_orders');
    throw err;
  }
}

export async function updateRentalOrderStatus(
  ownerId: string,
  order: RentalOrder,
  newStatus: RentalOrder['status'],
  newItemStatus?: RentalItem['status']
) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'rental_orders', order.id), { status: newStatus });
  if (newItemStatus) {
    batch.update(doc(db, 'rental_items', order.rentalItemId), { status: newItemStatus });
  }
  const log = buildAuditLog(ownerId, 'STATUS_RENTAL', 'rental_orders', `Status ${order.orderNumber} diubah ke ${newStatus}`, order.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rental_orders/${order.id}`);
  }
}

export async function returnRentalOrder(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  order: RentalOrder;
  returnDate: string;
  returnCondition: string;
  lateFee: number;
  damageFee: number;
  cashAccountCode: string;
  newItemStatus: RentalItem['status'];
}) {
  const { ownerId, accounts, settings, order, returnDate, returnCondition, lateFee, damageFee, cashAccountCode, newItemStatus } = params;
  ensurePeriodOpen(returnDate, settings.closedPeriods);

  const totalPenalty = roundMoney(lateFee + damageFee);
  const depositHeld = order.depositStatus === 'HELD' ? order.depositAmount : 0;
  const depositApplied = Math.min(depositHeld, totalPenalty);
  const depositRefund = roundMoney(depositHeld - depositApplied);
  const extraCashNeeded = roundMoney(totalPenalty - depositApplied);

  const batch = writeBatch(db);
  batch.update(doc(db, 'rental_orders', order.id), {
    status: 'Dikembalikan',
    depositStatus: depositHeld > 0 ? (depositRefund === 0 ? 'APPLIED' : 'REFUNDED') : 'NONE',
    lateFee,
    damageFee,
    returnCondition: returnCondition.slice(0, 200),
  });
  batch.update(doc(db, 'rental_items', order.rentalItemId), {
    status: newItemStatus,
    condition: returnCondition.slice(0, 120),
  });

  const lines: JournalLine[] = [];
  if (depositHeld > 0) {
    lines.push({ accountCode: '2002', accountName: getAccountName(accounts, '2002'), debit: depositHeld, credit: 0, memo: 'Penyelesaian deposit rental' });
  }
  if (extraCashNeeded > 0) {
    lines.push({ accountCode: cashAccountCode, accountName: getAccountName(accounts, cashAccountCode), debit: extraCashNeeded, credit: 0, memo: 'Tambahan denda keterlambatan/kerusakan' });
  }
  if (totalPenalty > 0) {
    lines.push({ accountCode: '4004', accountName: getAccountName(accounts, '4004'), debit: 0, credit: totalPenalty, memo: `Denda terlambat ${formatIDR(lateFee)} & rusak ${formatIDR(damageFee)}` });
  }
  if (depositRefund > 0) {
    lines.push({ accountCode: cashAccountCode, accountName: getAccountName(accounts, cashAccountCode), debit: 0, credit: depositRefund, memo: 'Pengembalian deposit pelanggan' });
  }

  if (lines.length >= 2) {
    const check = validateJournalLines(lines);
    if (!check.valid) throw new Error(check.error);
    const entryId = generateSafeId('jrn');
    batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
      ownerId,
      entryNumber: generateDocNumber('JRN', returnDate),
      entryDate: returnDate,
      unitCode: 'COSTUME',
      refType: 'RENTAL_RETURN',
      refId: order.id,
      description: `Pengembalian ${order.orderNumber} (Refund deposit ${formatIDR(depositRefund)}, denda ${formatIDR(totalPenalty)})`,
      lines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      status: 'POSTED',
      createdAt: getJakartaNowISO(),
    }));
  }

  const log = buildAuditLog(ownerId, 'RENTAL_RETURN', 'rental_orders', `Kembali ${order.orderNumber} kondisi: ${returnCondition}, denda ${formatIDR(totalPenalty)}`, order.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'rental_orders/return');
  }
}

/**
 * FR-10 Financial Journal Poster (Income, Expense, Transfer, Capital, Prive, Receivable Settlement, Fixed Asset Purchase)
 */
export async function postManualJournalTransaction(params: {
  ownerId: string;
  settings: AppSettings;
  entryDate: string;
  unitCode: ExtendedUnitCode;
  refType: string;
  description: string;
  lines: JournalLine[];
}) {
  const { ownerId, settings, entryDate, unitCode, refType, description, lines } = params;
  ensurePeriodOpen(entryDate, settings.closedPeriods);

  const check = validateJournalLines(lines);
  if (!check.valid) throw new Error(check.error);

  const entryId = generateSafeId('jrn');
  const batch = writeBatch(db);
  batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
    ownerId,
    entryNumber: generateDocNumber('JRN', entryDate),
    entryDate,
    unitCode,
    refType,
    description: description.slice(0, 300),
    lines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    status: 'POSTED',
    createdAt: getJakartaNowISO(),
  }));

  const log = buildAuditLog(ownerId, `JOURNAL_${refType}`, 'journal_entries', `${description} (${formatIDR(check.totalDebit)})`, entryId);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'journal_entries');
  }
  return entryId;
}

/**
 * Reversing entry for any POSTED journal entry (BR-004)
 */
export async function reverseJournalEntry(ownerId: string, settings: AppSettings, entry: JournalEntry, reason: string) {
  const today = getJakartaToday();
  ensurePeriodOpen(today, settings.closedPeriods);
  if (entry.status !== 'POSTED') throw new Error('Jurnal ini sudah pernah dibalik.');

  const revLines: JournalLine[] = entry.lines.map((l) => ({
    accountCode: l.accountCode,
    accountName: l.accountName,
    debit: l.credit,
    credit: l.debit,
    memo: `Pembalik ${entry.entryNumber}`,
  }));

  const revId = generateSafeId('jrn');
  const batch = writeBatch(db);
  batch.update(doc(db, 'journal_entries', entry.id), { status: 'REVERSED' });
  batch.set(doc(db, 'journal_entries', revId), stripUndefined({
    ownerId,
    entryNumber: generateDocNumber('REV', today),
    entryDate: today,
    unitCode: entry.unitCode,
    refType: 'REVERSAL',
    refId: entry.id,
    description: `Jurnal pembalik ${entry.entryNumber}: ${reason}`.slice(0, 300),
    lines: revLines,
    totalDebit: entry.totalDebit,
    totalCredit: entry.totalCredit,
    status: 'POSTED',
    reversesId: entry.id,
    createdAt: getJakartaNowISO(),
  }));

  const log = buildAuditLog(ownerId, 'REVERSE_JOURNAL', 'journal_entries', `Pembalik jurnal ${entry.entryNumber}: ${reason}`, entry.id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'journal_entries/reverse');
  }
}

/**
 * Receivable settlement for POS Sale or ServiceOrder
 */
export async function settleReceivable(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  kind: 'SALE' | 'SERVICE' | 'RENTAL';
  docId: string;
  docNumber: string;
  unitCode: ExtendedUnitCode;
  currentPaid: number;
  currentRemaining: number;
  paymentAmount: number;
  cashAccountCode: string;
  date: string;
}) {
  const { ownerId, accounts, settings, kind, docId, docNumber, unitCode, currentPaid, currentRemaining, paymentAmount, cashAccountCode, date } = params;
  ensurePeriodOpen(date, settings.closedPeriods);
  if (paymentAmount <= 0 || paymentAmount > currentRemaining) {
    throw new Error('Nominal pelunasan harus antara Rp1 dan sisa piutang.');
  }

  const lines: JournalLine[] = [
    { accountCode: cashAccountCode, accountName: getAccountName(accounts, cashAccountCode), debit: paymentAmount, credit: 0, memo: `Pelunasan ${docNumber}` },
    { accountCode: '1004', accountName: getAccountName(accounts, '1004'), debit: 0, credit: paymentAmount, memo: `Pengurangan piutang ${docNumber}` },
  ];
  const check = validateJournalLines(lines);
  if (!check.valid) throw new Error(check.error);

  const col = kind === 'SALE' ? 'sales' : kind === 'SERVICE' ? 'service_orders' : 'rental_orders';
  const entryId = generateSafeId('jrn');
  const batch = writeBatch(db);
  batch.update(doc(db, col, docId), {
    paidAmount: roundMoney(currentPaid + paymentAmount),
    remainingReceivable: roundMoney(currentRemaining - paymentAmount),
  });
  batch.set(doc(db, 'journal_entries', entryId), stripUndefined({
    ownerId,
    entryNumber: generateDocNumber('JRN', date),
    entryDate: date,
    unitCode,
    refType: 'RECEIVABLE_PAYMENT',
    refId: docId,
    description: `Pelunasan piutang ${docNumber} sebesar ${formatIDR(paymentAmount)}`,
    lines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    status: 'POSTED',
    createdAt: getJakartaNowISO(),
  }));

  const log = buildAuditLog(ownerId, 'PAY_RECEIVABLE', col, `Pelunasan piutang ${docNumber}: ${formatIDR(paymentAmount)}`, docId);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'receivable_payment');
  }
}

export async function saveFixedAsset(ownerId: string, asset: Omit<FixedAsset, 'id' | 'ownerId'>, existingId?: string) {
  const id = existingId || generateSafeId('ast');
  try {
    await setDoc(doc(db, 'fixed_assets', id), stripUndefined({ ...asset, ownerId }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fixed_assets/${id}`);
  }
}

export async function logBackupAction(ownerId: string, payload: Omit<BackupLog, 'id' | 'ownerId'>) {
  const id = generateSafeId('bkp');
  const batch = writeBatch(db);
  batch.set(doc(db, 'backup_logs', id), stripUndefined({ ...payload, ownerId }));
  const log = buildAuditLog(ownerId, `BACKUP_${payload.status}`, 'backup_logs', payload.notes || `Backup ${payload.recordCount} data (${payload.sizeBytes} bytes)`, id);
  const { id: logId, ...logRest } = log;
  batch.set(doc(db, 'audit_logs', logId), stripUndefined(logRest));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'backup_logs');
  }
}

export async function postOpeningCapitalAllocation(params: {
  ownerId: string;
  accounts: Account[];
  settings: AppSettings;
  date: string;
  allocations: { label: string; amount: number; debitAccount: string; unit: ExtendedUnitCode }[];
}) {
  const { ownerId, accounts, settings, date, allocations } = params;
  ensurePeriodOpen(date, settings.closedPeriods);
  const active = allocations.filter((a) => a.amount > 0);
  if (active.length === 0) throw new Error('Masukkan minimal satu alokasi modal > Rp0.');

  const totalCapital = roundMoney(active.reduce((s, a) => s + a.amount, 0));
  const lines: JournalLine[] = active.map((a) => ({
    accountCode: a.debitAccount,
    accountName: getAccountName(accounts, a.debitAccount),
    debit: roundMoney(a.amount),
    credit: 0,
    memo: a.label,
  }));
  lines.push({
    accountCode: '3001',
    accountName: getAccountName(accounts, '3001', 'Modal Pemilik'),
    debit: 0,
    credit: totalCapital,
    memo: 'Setoran modal awal pemilik',
  });

  await postManualJournalTransaction({
    ownerId,
    settings,
    entryDate: date,
    unitCode: 'GENERAL',
    refType: 'OPENING_CAPITAL',
    description: `Setoran & alokasi modal awal pemilik (${active.length} pos)`,
    lines,
  });
}
