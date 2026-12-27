import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import type {
  BusinessUnit,
  CashTransaction,
  JournalEntry,
  Product,
  RentalItem,
  RentalOrder,
  Sale,
  ServiceOrder,
} from '../types.ts';
import type { WorkspaceSnapshot } from '../lib/dataStore.ts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';

export type SyncedCollectionKey =
  | 'business_units'
  | 'products'
  | 'sales'
  | 'cash_transactions'
  | 'service_orders'
  | 'rental_orders'
  | 'rental_items'
  | 'journal_entries';

export interface CollectionSyncStatus {
  key: SyncedCollectionKey;
  label: string;
  isLive: boolean;
  rowCount: number;
  lastSyncedAt: string | null;
  error: string | null;
}

export interface RealtimeWorkspaceSyncState {
  isFullyLive: boolean;
  activeListeners: number;
  totalListeners: number;
  lastSyncedAt: string | null;
  hasError: boolean;
  salesLive: boolean;
  salesSyncedAt: string | null;
  salesError: string | null;
  collections: Record<SyncedCollectionKey, CollectionSyncStatus>;
}

const SYNC_SPECS: readonly { key: SyncedCollectionKey; label: string; maxRows: number }[] = [
  { key: 'business_units', label: 'Unit Usaha', maxRows: 20 },
  { key: 'products', label: 'Produk & Stok', maxRows: 300 },
  { key: 'sales', label: 'POS / Enter Store', maxRows: 300 },
  { key: 'cash_transactions', label: 'Tarik Tunai', maxRows: 300 },
  { key: 'service_orders', label: 'Jasa & Konter', maxRows: 300 },
  { key: 'rental_orders', label: 'Transaksi Sewa Baju', maxRows: 300 },
  { key: 'rental_items', label: 'Katalog Sewa Baju', maxRows: 150 },
  { key: 'journal_entries', label: 'Jurnal Akuntansi', maxRows: 500 },
];

function buildInitialStatuses(): Record<SyncedCollectionKey, CollectionSyncStatus> {
  const map = {} as Record<SyncedCollectionKey, CollectionSyncStatus>;
  for (const spec of SYNC_SPECS) {
    map[spec.key] = {
      key: spec.key,
      label: spec.label,
      isLive: false,
      rowCount: 0,
      lastSyncedAt: null,
      error: null,
    };
  }
  return map;
}

function sortCollection(key: SyncedCollectionKey, rows: unknown[]): unknown[] {
  switch (key) {
    case 'business_units':
      return (rows as BusinessUnit[]).sort((a, b) => a.code.localeCompare(b.code));
    case 'sales':
      return (rows as Sale[]).sort((a, b) =>
        (b.createdAt || b.saleDate).localeCompare(a.createdAt || a.saleDate)
      );
    case 'cash_transactions':
      return (rows as CashTransaction[]).sort((a, b) =>
        (b.createdAt || b.txDate).localeCompare(a.createdAt || a.txDate)
      );
    case 'service_orders':
      return (rows as ServiceOrder[]).sort((a, b) =>
        (b.createdAt || b.orderDate).localeCompare(a.createdAt || a.orderDate)
      );
    case 'rental_orders':
      return (rows as RentalOrder[]).sort((a, b) => b.startDate.localeCompare(a.startDate));
    case 'journal_entries':
      return (rows as JournalEntry[]).sort((a, b) => {
        const dc = b.entryDate.localeCompare(a.entryDate);
        return dc !== 0 ? dc : (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    default:
      return rows;
  }
}

function applySlice(
  prev: WorkspaceSnapshot,
  key: SyncedCollectionKey,
  rows: unknown[]
): WorkspaceSnapshot {
  switch (key) {
    case 'business_units':
      return { ...prev, businessUnits: rows as BusinessUnit[] };
    case 'products':
      return { ...prev, products: rows as Product[] };
    case 'sales':
      return { ...prev, sales: rows as Sale[] };
    case 'cash_transactions':
      return { ...prev, cashTransactions: rows as CashTransaction[] };
    case 'service_orders':
      return { ...prev, serviceOrders: rows as ServiceOrder[] };
    case 'rental_orders':
      return { ...prev, rentalOrders: rows as RentalOrder[] };
    case 'rental_items':
      return { ...prev, rentalItems: rows as RentalItem[] };
    case 'journal_entries':
      return { ...prev, journalEntries: rows as JournalEntry[] };
  }
}

/**
 * Listener real-time terpadu (`onSnapshot`) untuk sinkronisasi lintas unit usaha
 * dan lintas perangkat di MPOS Kasir.
 * - Setiap query selalu dibatasi `where('ownerId', '==', ownerId)` dan `limit(...)`.
 * - Bersifat read-only (tidak pernah menulis balik ke Firestore di callback).
 */
export function useRealtimeUnitSync(options: {
  ownerId?: string | null;
  enabled: boolean;
  setData: React.Dispatch<React.SetStateAction<WorkspaceSnapshot | null>>;
}): RealtimeWorkspaceSyncState {
  const { ownerId, enabled, setData } = options;
  const [collections, setCollections] = useState<Record<SyncedCollectionKey, CollectionSyncStatus>>(
    () => buildInitialStatuses()
  );

  useEffect(() => {
    if (!enabled || !ownerId) {
      setCollections(buildInitialStatuses());
      return;
    }

    const unsubscribers = SYNC_SPECS.map((spec) => {
      const q = query(
        collection(db, spec.key),
        where('ownerId', '==', ownerId),
        limit(spec.maxRows)
      );

      return onSnapshot(
        q,
        (snapshot) => {
          const rawRows = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Record<string, unknown>),
          }));
          const sorted = sortCollection(spec.key, rawRows);
          const nowIso = new Date().toISOString();

          setData((prev) => (prev ? applySlice(prev, spec.key, sorted) : prev));
          setCollections((prev) => ({
            ...prev,
            [spec.key]: {
              key: spec.key,
              label: spec.label,
              isLive: true,
              rowCount: sorted.length,
              lastSyncedAt: nowIso,
              error: null,
            },
          }));
        },
        (error) => {
          setCollections((prev) => ({
            ...prev,
            [spec.key]: {
              ...prev[spec.key],
              isLive: false,
              error: `Sinkronisasi ${spec.label} terhenti sementara.`,
            },
          }));
          try {
            handleFirestoreError(error, OperationType.LIST, spec.key);
          } catch {
            // Dicatat secara terstruktur tanpa menjatuhkan aplikasi
          }
        }
      );
    });

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [enabled, ownerId, setData]);

  const list = Object.values(collections);
  const activeListeners = list.filter((c) => c.isLive).length;
  const hasError = list.some((c) => Boolean(c.error));
  const latest = list
    .map((c) => c.lastSyncedAt)
    .filter((t): t is string => Boolean(t))
    .sort()
    .at(-1) ?? null;

  return {
    isFullyLive: activeListeners === SYNC_SPECS.length && !hasError,
    activeListeners,
    totalListeners: SYNC_SPECS.length,
    lastSyncedAt: latest,
    hasError,
    salesLive: collections.sales.isLive,
    salesSyncedAt: collections.sales.lastSyncedAt,
    salesError: collections.sales.error,
    collections,
  };
}
