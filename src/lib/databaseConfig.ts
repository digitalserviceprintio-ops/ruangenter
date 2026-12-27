import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, probeDatabaseHealth, type DatabaseProbeResult } from './firebase.ts';

export const SCHEMA_VERSION = 1;

export interface DatabaseConnectionConfig {
  engine: 'firestore';
  projectId: string;
  databaseId: string;
  schemaVersion: number;
  maxBatchWrites: number;
  defaultQueryLimit: number;
}

/**
 * Konfigurasi koneksi database cloud terpusat untuk MPOS Kasir.
 * Memakai konfigurasi Firebase Firestore aktif tanpa menyimpan kredensial rahasia di kode.
 */
export const DATABASE_CONFIG: DatabaseConnectionConfig = {
  engine: 'firestore',
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  schemaVersion: SCHEMA_VERSION,
  maxBatchWrites: 450,
  defaultQueryLimit: 100,
};

export interface CoreCollectionSchemaSpec {
  collection: 'business_units' | 'journal_entries' | 'products' | 'sales';
  label: string;
  requiredFields: readonly string[];
  immutableAfterCreate: boolean;
  maxStringLengths: Readonly<Record<string, number>>;
  allowedUnits?: readonly string[];
  allowedStatuses?: readonly string[];
}

/**
 * Definisi skema 4 koleksi utama MPOS Kasir yang disinkronkan dengan
 * firebase-blueprint.json dan firestore.rules.
 */
export const CORE_COLLECTION_SCHEMAS: Readonly<
  Record<CoreCollectionSchemaSpec['collection'], CoreCollectionSchemaSpec>
> = {
  business_units: {
    collection: 'business_units',
    label: 'Unit Bisnis',
    requiredFields: [
      'ownerId',
      'code',
      'name',
      'revenueModel',
      'plannedCapital',
      'monthlyTarget',
      'active',
    ],
    immutableAfterCreate: false,
    maxStringLengths: {
      ownerId: 128,
      name: 80,
      revenueModel: 300,
    },
    allowedUnits: ['STORE', 'CASH', 'LEGAL', 'COSTUME', 'DIGITAL'],
  },
  journal_entries: {
    collection: 'journal_entries',
    label: 'Jurnal Akuntansi',
    requiredFields: [
      'ownerId',
      'entryNumber',
      'entryDate',
      'unitCode',
      'refType',
      'description',
      'lines',
      'totalDebit',
      'totalCredit',
      'status',
    ],
    immutableAfterCreate: true,
    maxStringLengths: {
      ownerId: 128,
      entryNumber: 60,
      entryDate: 20,
      unitCode: 20,
      refType: 40,
      refId: 128,
      description: 300,
      reversesId: 128,
      idempotencyKey: 128,
      createdAt: 40,
    },
    allowedUnits: ['STORE', 'CASH', 'LEGAL', 'COSTUME', 'DIGITAL', 'GENERAL'],
    allowedStatuses: ['POSTED', 'REVERSED'],
  },
  products: {
    collection: 'products',
    label: 'Produk',
    requiredFields: [
      'ownerId',
      'sku',
      'name',
      'unitCode',
      'purchasePrice',
      'avgCost',
      'sellPrice',
      'stock',
      'minStock',
      'status',
    ],
    immutableAfterCreate: false,
    maxStringLengths: {
      ownerId: 128,
      sku: 40,
      name: 140,
      brand: 80,
      categoryName: 80,
      supplierName: 120,
      unitCode: 20,
      unitLabel: 20,
      imageUrl: 300,
      updatedAt: 40,
    },
    allowedUnits: ['STORE', 'CASH', 'LEGAL', 'COSTUME', 'DIGITAL', 'GENERAL'],
    allowedStatuses: ['ACTIVE', 'ARCHIVED'],
  },
  sales: {
    collection: 'sales',
    label: 'Transaksi POS',
    requiredFields: [
      'ownerId',
      'invoiceNumber',
      'saleDate',
      'unitCode',
      'items',
      'subtotal',
      'discount',
      'total',
      'hppTotal',
      'paidAmount',
      'remainingReceivable',
      'paymentMethod',
      'status',
    ],
    immutableAfterCreate: true,
    maxStringLengths: {
      ownerId: 128,
      invoiceNumber: 60,
      saleDate: 20,
      unitCode: 20,
      customerName: 120,
      cashAccountCode: 16,
      voidReason: 240,
      journalEntryId: 128,
      idempotencyKey: 128,
      createdAt: 40,
    },
    allowedUnits: ['STORE', 'CASH', 'LEGAL', 'COSTUME', 'DIGITAL', 'GENERAL'],
    allowedStatuses: ['COMPLETED', 'RETURNED', 'VOIDED'],
  },
};

export interface ConnectionHealthResult {
  connected: boolean;
  status: DatabaseProbeResult['status'];
  latencyMs: number;
  message: string;
  engine: DatabaseConnectionConfig['engine'];
  databaseId: string;
  authenticated: boolean;
  schemaVersion: number;
  checkedAt: string;
}

/**
 * Memverifikasi kesiapan koneksi database cloud aktif, latensi, dan status autentikasi sesi.
 */
export async function verifyDatabaseConnection(): Promise<ConnectionHealthResult> {
  const probe = await probeDatabaseHealth();
  return {
    connected: probe.connected,
    status: probe.status,
    latencyMs: probe.latencyMs,
    message: probe.message,
    engine: DATABASE_CONFIG.engine,
    databaseId: DATABASE_CONFIG.databaseId,
    authenticated: Boolean(auth.currentUser && auth.currentUser.emailVerified),
    schemaVersion: SCHEMA_VERSION,
    checkedAt: probe.checkedAt,
  };
}

export { db, auth };
