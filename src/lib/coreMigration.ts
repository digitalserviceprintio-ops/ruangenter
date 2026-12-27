import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { BusinessUnit, JournalEntry, Product, Sale } from '../types.ts';
import {
  CORE_COLLECTION_SCHEMAS,
  DATABASE_CONFIG,
  SCHEMA_VERSION,
} from './databaseConfig.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { getJakartaNowISO } from './format.ts';
import { buildDefaultBusinessUnits } from './seedData.ts';

export interface CollectionIssue {
  collection: keyof typeof CORE_COLLECTION_SCHEMAS;
  documentId: string;
  reason: string;
}

export interface CoreCollectionSummary {
  collection: keyof typeof CORE_COLLECTION_SCHEMAS;
  label: string;
  checked: number;
  seeded: number;
  valid: number;
  issues: CollectionIssue[];
}

export interface CoreMigrationReport {
  schemaVersion: number;
  ownerId: string;
  dryRun: boolean;
  executedAt: string;
  summaries: CoreCollectionSummary[];
  totalIssues: number;
}

function isNonNegativeFinite(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

export function validateBusinessUnitRecord(unit: Partial<BusinessUnit>): string[] {
  const spec = CORE_COLLECTION_SCHEMAS.business_units;
  const errors: string[] = [];
  if (!unit.code || !spec.allowedUnits?.includes(unit.code)) {
    errors.push('Kode unit bisnis tidak valid.');
  }
  if (!unit.name || unit.name.trim().length === 0 || unit.name.length > spec.maxStringLengths.name) {
    errors.push('Nama unit bisnis wajib diisi (maks 80 karakter).');
  }
  if (!unit.revenueModel || unit.revenueModel.length > spec.maxStringLengths.revenueModel) {
    errors.push('Model pendapatan wajib diisi (maks 300 karakter).');
  }
  if (!isNonNegativeFinite(unit.plannedCapital)) errors.push('plannedCapital harus >= 0.');
  if (!isNonNegativeFinite(unit.monthlyTarget)) errors.push('monthlyTarget harus >= 0.');
  if (typeof unit.active !== 'boolean') errors.push('Status active harus boolean.');
  return errors;
}

export function validateJournalEntryRecord(entry: Partial<JournalEntry>): string[] {
  const spec = CORE_COLLECTION_SCHEMAS.journal_entries;
  const errors: string[] = [];
  if (!entry.entryNumber || entry.entryNumber.length > spec.maxStringLengths.entryNumber) {
    errors.push('entryNumber tidak valid.');
  }
  if (!entry.unitCode || !spec.allowedUnits?.includes(entry.unitCode)) {
    errors.push('unitCode jurnal tidak valid.');
  }
  if (!Array.isArray(entry.lines) || entry.lines.length < 2 || entry.lines.length > 20) {
    errors.push('Jurnal harus memiliki 2 hingga 20 baris akun.');
  }
  if (!isNonNegativeFinite(entry.totalDebit) || !isNonNegativeFinite(entry.totalCredit)) {
    errors.push('Total debit/kredit harus angka non-negatif.');
  } else if (entry.totalDebit <= 0 || Math.abs(entry.totalDebit - entry.totalCredit) > 0.01) {
    errors.push('Jurnal tidak seimbang (totalDebit harus sama dengan totalCredit dan > 0).');
  }
  if (!entry.status || !spec.allowedStatuses?.includes(entry.status)) {
    errors.push('Status jurnal harus POSTED atau REVERSED.');
  }
  return errors;
}

export function validateProductRecord(product: Partial<Product>): string[] {
  const spec = CORE_COLLECTION_SCHEMAS.products;
  const errors: string[] = [];
  if (!product.sku || product.sku.length > spec.maxStringLengths.sku) {
    errors.push('SKU produk wajib diisi (maks 40 karakter).');
  }
  if (!product.name || product.name.length > spec.maxStringLengths.name) {
    errors.push('Nama produk wajib diisi (maks 140 karakter).');
  }
  if (!product.unitCode || !spec.allowedUnits?.includes(product.unitCode)) {
    errors.push('unitCode produk tidak valid.');
  }
  if (!isNonNegativeFinite(product.purchasePrice)) errors.push('purchasePrice harus >= 0.');
  if (!isNonNegativeFinite(product.avgCost)) errors.push('avgCost harus >= 0.');
  if (!isNonNegativeFinite(product.sellPrice)) errors.push('sellPrice harus >= 0.');
  if (!isFiniteNum(product.stock)) errors.push('stock harus angka valid.');
  if (!isNonNegativeFinite(product.minStock)) errors.push('minStock harus >= 0.');
  if (!product.status || !spec.allowedStatuses?.includes(product.status)) {
    errors.push('Status produk harus ACTIVE atau ARCHIVED.');
  }
  return errors;
}

export function validateSaleRecord(sale: Partial<Sale>): string[] {
  const spec = CORE_COLLECTION_SCHEMAS.sales;
  const errors: string[] = [];
  if (!sale.invoiceNumber || sale.invoiceNumber.length > spec.maxStringLengths.invoiceNumber) {
    errors.push('invoiceNumber transaksi POS tidak valid.');
  }
  if (!sale.unitCode || !spec.allowedUnits?.includes(sale.unitCode)) {
    errors.push('unitCode transaksi POS tidak valid.');
  }
  if (!Array.isArray(sale.items) || sale.items.length < 1 || sale.items.length > 50) {
    errors.push('Transaksi POS harus memiliki 1 hingga 50 item.');
  }
  if (
    !isNonNegativeFinite(sale.subtotal) ||
    !isNonNegativeFinite(sale.discount) ||
    !isNonNegativeFinite(sale.total) ||
    !isNonNegativeFinite(sale.hppTotal) ||
    !isNonNegativeFinite(sale.paidAmount) ||
    !isNonNegativeFinite(sale.remainingReceivable)
  ) {
    errors.push('Nominal transaksi POS harus angka non-negatif.');
  }
  if (!sale.paymentMethod || !['TUNAI', 'TRANSFER', 'QRIS'].includes(sale.paymentMethod)) {
    errors.push('Metode pembayaran POS harus TUNAI, TRANSFER, atau QRIS.');
  }
  if (!sale.status || !spec.allowedStatuses?.includes(sale.status)) {
    errors.push('Status transaksi POS tidak valid.');
  }
  return errors;
}

async function fetchOwnedBounded<T extends { id: string }>(
  colName: keyof typeof CORE_COLLECTION_SCHEMAS,
  ownerId: string,
  maxRows: number
): Promise<T[]> {
  try {
    const q = query(
      collection(db, colName),
      where('ownerId', '==', ownerId),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) } as T));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

/**
 * Menjalankan migrasi idempoten & validasi integritas untuk 4 koleksi utama:
 * - business_units (mengisi unit bisnis default yang belum ada; tidak pernah membuat transaksi fiktif)
 * - journal_entries (memeriksa keseimbangan debit = kredit)
 * - products (memeriksa validitas harga, HPP, SKU, stok, status)
 * - sales (memeriksa kelengkapan snapshot item, metode bayar, dan nominal POS)
 *
 * Aman dijalankan berulang kali (tidak menghapus atau menimpa data transaksi).
 */
export async function runCoreCollectionMigration(
  ownerId: string,
  options: { dryRun?: boolean; queryLimit?: number } = {}
): Promise<CoreMigrationReport> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || currentUser.uid !== ownerId) {
    throw new Error('Autentikasi pemilik terverifikasi diperlukan untuk menjalankan migrasi database.');
  }

  const dryRun = options.dryRun ?? true;
  const maxRows = Math.min(Math.max(options.queryLimit ?? DATABASE_CONFIG.defaultQueryLimit, 1), 300);

  // 1. Business Units
  const existingUnits = await fetchOwnedBounded<BusinessUnit>('business_units', ownerId, 20);
  const existingCodes = new Set(existingUnits.map((u) => u.code));
  const missingUnits = buildDefaultBusinessUnits(ownerId).filter((u) => !existingCodes.has(u.code));

  let seededUnits = 0;
  if (!dryRun && missingUnits.length > 0) {
    const batch = writeBatch(db);
    for (const unit of missingUnits) {
      const { id, ...rest } = unit;
      batch.set(doc(db, 'business_units', id), stripUndefined(rest));
    }
    try {
      await batch.commit();
      seededUnits = missingUnits.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'business_units');
    }
  }

  const unitIssues: CollectionIssue[] = [];
  for (const unit of existingUnits) {
    for (const reason of validateBusinessUnitRecord(unit)) {
      unitIssues.push({ collection: 'business_units', documentId: unit.id, reason });
    }
  }

  // 2. Journal Entries
  const journals = await fetchOwnedBounded<JournalEntry>('journal_entries', ownerId, maxRows);
  const journalIssues: CollectionIssue[] = [];
  for (const entry of journals) {
    for (const reason of validateJournalEntryRecord(entry)) {
      journalIssues.push({ collection: 'journal_entries', documentId: entry.id, reason });
    }
  }

  // 3. Products
  const products = await fetchOwnedBounded<Product>('products', ownerId, maxRows);
  const productIssues: CollectionIssue[] = [];
  for (const product of products) {
    for (const reason of validateProductRecord(product)) {
      productIssues.push({ collection: 'products', documentId: product.id, reason });
    }
  }

  // 4. POS Sales
  const sales = await fetchOwnedBounded<Sale>('sales', ownerId, maxRows);
  const saleIssues: CollectionIssue[] = [];
  for (const sale of sales) {
    for (const reason of validateSaleRecord(sale)) {
      saleIssues.push({ collection: 'sales', documentId: sale.id, reason });
    }
  }

  const summaries: CoreCollectionSummary[] = [
    {
      collection: 'business_units',
      label: CORE_COLLECTION_SCHEMAS.business_units.label,
      checked: existingUnits.length,
      seeded: dryRun ? 0 : seededUnits,
      valid: Math.max(existingUnits.length - new Set(unitIssues.map((i) => i.documentId)).size, 0),
      issues: unitIssues,
    },
    {
      collection: 'journal_entries',
      label: CORE_COLLECTION_SCHEMAS.journal_entries.label,
      checked: journals.length,
      seeded: 0,
      valid: Math.max(journals.length - new Set(journalIssues.map((i) => i.documentId)).size, 0),
      issues: journalIssues,
    },
    {
      collection: 'products',
      label: CORE_COLLECTION_SCHEMAS.products.label,
      checked: products.length,
      seeded: 0,
      valid: Math.max(products.length - new Set(productIssues.map((i) => i.documentId)).size, 0),
      issues: productIssues,
    },
    {
      collection: 'sales',
      label: CORE_COLLECTION_SCHEMAS.sales.label,
      checked: sales.length,
      seeded: 0,
      valid: Math.max(sales.length - new Set(saleIssues.map((i) => i.documentId)).size, 0),
      issues: saleIssues,
    },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    ownerId,
    dryRun,
    executedAt: getJakartaNowISO(),
    summaries,
    totalIssues: summaries.reduce((acc, s) => acc + s.issues.length, 0),
  };
}
