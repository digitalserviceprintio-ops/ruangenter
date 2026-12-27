import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import type { Sale } from '../types.ts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';

interface UseRealtimeSalesOptions {
  ownerId?: string | null;
  enabled: boolean;
  fallbackSales: Sale[];
  maxRows?: number;
}

interface UseRealtimeSalesResult {
  sales: Sale[];
  isLive: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
}

/**
 * Listener real-time Firestore (`onSnapshot`) untuk koleksi `sales` (transaksi POS).
 * - Selalu dibatasi `where('ownerId', '==', ownerId)` dan `limit(maxRows)`.
 * - Hanya aktif saat `enabled` (authReady && user terverifikasi).
 * - Tidak pernah menulis balik ke Firestore di dalam callback.
 */
export function useRealtimeSales({
  ownerId,
  enabled,
  fallbackSales,
  maxRows = 150,
}: UseRealtimeSalesOptions): UseRealtimeSalesResult {
  const [liveSales, setLiveSales] = useState<Sale[] | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !ownerId) {
      setIsLive(false);
      setLiveSales(null);
      return;
    }

    const salesPath = 'sales';
    const boundedQuery = query(
      collection(db, salesPath),
      where('ownerId', '==', ownerId),
      limit(Math.min(Math.max(maxRows, 1), 300))
    );

    const unsubscribe = onSnapshot(
      boundedQuery,
      (snapshot) => {
        const rows = snapshot.docs.map(
          (docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Record<string, unknown>) } as Sale)
        );
        rows.sort((a, b) => {
          const dateCmp = (b.saleDate || '').localeCompare(a.saleDate || '');
          if (dateCmp !== 0) return dateCmp;
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
        setLiveSales(rows);
        setIsLive(true);
        setSyncError(null);
        setLastSyncedAt(new Date().toISOString());
      },
      (error) => {
        setIsLive(false);
        setSyncError('Gagal menyinkronkan data POS secara real-time.');
        try {
          handleFirestoreError(error, OperationType.LIST, salesPath);
        } catch {
          // Structured error sudah dicatat ke console oleh handleFirestoreError;
          // pertahankan tampilan fallbackSales agar dashboard tidak crash.
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [enabled, ownerId, maxRows]);

  return {
    sales: liveSales ?? fallbackSales,
    isLive,
    lastSyncedAt,
    syncError,
  };
}
