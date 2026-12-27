import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  APP_VERSION,
  APP_VERSION_STORAGE_KEY,
  fetchRemoteVersion,
  isNewerVersion,
  type RemoteVersionInfo,
} from '../lib/appVersion.ts';

const CHECK_INTERVAL_MS = 60_000;

export interface VersionCheckState {
  currentVersion: string;
  availableUpdate: RemoteVersionInfo | null;
  upgradedBanner: string | null;
  checking: boolean;
  updating: boolean;
  lastCheckedAt: string | null;
  upToDateFlash: boolean;
  checkNow: () => Promise<void>;
  applyReload: () => Promise<void>;
  dismissUpdate: () => void;
  dismissUpgraded: () => void;
}

export function useAppVersionCheck(): VersionCheckState {
  const [availableUpdate, setAvailableUpdate] = useState<RemoteVersionInfo | null>(null);
  const [upgradedBanner, setUpgradedBanner] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [upToDateFlash, setUpToDateFlash] = useState(false);
  const reloadingRef = useRef(false);

  const checkRemote = useCallback(async (manual = false) => {
    if (manual) setChecking(true);
    try {
      const remote = await fetchRemoteVersion();
      const stamp = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setLastCheckedAt(stamp);
      if (remote && isNewerVersion(remote.version, APP_VERSION)) {
        setAvailableUpdate(remote);
        setUpToDateFlash(false);
        return true;
      }
      if (manual) {
        setUpToDateFlash(true);
        window.setTimeout(() => setUpToDateFlash(false), 3200);
      }
      return false;
    } finally {
      if (manual) setChecking(false);
    }
  }, []);

  const applyReload = useCallback(async () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    setUpdating(true);
    try {
      if (typeof window.__reApplyUpdate === 'function') {
        await window.__reApplyUpdate();
      }
      if ('serviceWorker' in navigator && !import.meta.env.DEV && navigator.onLine) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs
            .filter((r) => !(r.active?.scriptURL || r.waiting?.scriptURL || '').includes('dev-sw.js'))
            .map((r) => r.update().catch(() => undefined))
        );
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => undefined)));
      }
    } catch {
      // tetap lanjut muat ulang
    }
    window.location.reload();
  }, []);

  // Tampilkan notifikasi sekali saat perangkat baru saja pindah ke versi aplikasi terbaru
  useEffect(() => {
    try {
      const seen = localStorage.getItem(APP_VERSION_STORAGE_KEY);
      if (seen !== APP_VERSION) {
        localStorage.setItem(APP_VERSION_STORAGE_KEY, APP_VERSION);
        setUpgradedBanner(
          seen
            ? `Aplikasi berhasil diperbarui dari ${seen} ke ${APP_VERSION}.`
            : `MPOS Kasir ${APP_VERSION} aktif dengan pemeriksaan pembaruan otomatis.`
        );
        const timer = window.setTimeout(() => setUpgradedBanner(null), 6500);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // abaikan jika storage diblokir
    }
  }, []);

  // Dengarkan event Service Worker & polling version.json berkala
  useEffect(() => {
    const onSwUpdate = () => {
      void checkRemote(false).then((hasNewer) => {
        if (!hasNewer) {
          setAvailableUpdate((prev) =>
            prev ?? {
              version: 'PWA Baru',
              notes: 'Pembaruan aplikasi PWA baru terdeteksi dan siap diterapkan.',
            }
          );
        }
      });
    };

    const onSwUpdated = () => {
      if (!reloadingRef.current) {
        reloadingRef.current = true;
        window.location.reload();
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkRemote(false);
      }
    };

    const onOnline = () => {
      void checkRemote(false);
    };

    window.addEventListener('re:sw-update', onSwUpdate);
    window.addEventListener('re:sw-updated', onSwUpdated);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);

    void checkRemote(false);
    const interval = window.setInterval(() => {
      void checkRemote(false);
    }, CHECK_INTERVAL_MS);

    return () => {
      window.removeEventListener('re:sw-update', onSwUpdate);
      window.removeEventListener('re:sw-updated', onSwUpdated);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.clearInterval(interval);
    };
  }, [checkRemote]);

  return {
    currentVersion: APP_VERSION,
    availableUpdate,
    upgradedBanner,
    checking,
    updating,
    lastCheckedAt,
    upToDateFlash,
    checkNow: async () => {
      if ('serviceWorker' in navigator && !import.meta.env.DEV && navigator.onLine) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(
            regs
              .filter((r) => !(r.active?.scriptURL || r.waiting?.scriptURL || '').includes('dev-sw.js'))
              .map((r) => r.update().catch(() => undefined))
          );
        } catch {
          // abaikan
        }
      }
      await checkRemote(true);
    },
    applyReload,
    dismissUpdate: () => setAvailableUpdate(null),
    dismissUpgraded: () => setUpgradedBanner(null),
  };
}

/**
 * Tombol versi ringkas di footer AppShell (desktop, mobile & sidebar)
 * menampilkan versi aktif (mulai dari V1.0) dan status cek pembaruan otomatis.
 */
export function VersionHeaderBadge({
  state,
  variant = 'light',
}: {
  state: VersionCheckState;
  variant?: 'light' | 'mint';
}) {
  const hasUpdate = Boolean(state.availableUpdate);

  const cls =
    variant === 'mint'
      ? hasUpdate
        ? 'bg-amber-400 text-[#142B46] shadow-xs'
        : 'bg-white/20 hover:bg-white/30 text-white'
      : hasUpdate
      ? 'bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100'
      : 'bg-[#EFF5F1] border border-[#CBEAD5] text-[#0D9A3D] hover:bg-[#DFF3E6]';

  const titleText = hasUpdate
    ? `Pembaruan tersedia (${state.availableUpdate?.version})`
    : state.upToDateFlash
    ? `Sudah versi terbaru (${state.currentVersion})`
    : state.lastCheckedAt
    ? `Versi ${state.currentVersion} · Terakhir dicek ${state.lastCheckedAt} (klik untuk cek ulang)`
    : `Versi ${state.currentVersion} · Klik untuk cek pembaruan`;

  return (
    <button
      type="button"
      onClick={() => void state.checkNow()}
      disabled={state.checking}
      title={titleText}
      aria-label={`Versi aplikasi ${state.currentVersion}. Klik untuk memeriksa pembaruan.`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-70 ${cls}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
          hasUpdate
            ? variant === 'mint'
              ? 'bg-[#142B46] animate-ping'
              : 'bg-amber-500 animate-ping'
            : variant === 'mint'
            ? 'bg-white'
            : 'bg-[#0D9A3D]'
        }`}
      />
      <span>{state.currentVersion}</span>
      {state.checking && <RefreshCw className="w-3 h-3 animate-spin" />}
    </button>
  );
}

/**
 * Banner pemberitahuan pembaruan PWA otomatis yang terpasang di header AppShell.
 */
export function VersionUpdateBanner({ state }: { state: VersionCheckState }) {
  if (!state.availableUpdate && !state.upgradedBanner) return null;

  return (
    <div className="w-full no-print">
      {state.availableUpdate && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-[#0F2A1F] text-white px-4 lg:px-6 py-2.5 border-b border-emerald-500/40"
        >
          <div className="max-w-[1460px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[#0D9A3D] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold tracking-wide leading-tight">
                  Pembaruan Aplikasi Tersedia · {state.currentVersion} &rarr;{' '}
                  {state.availableUpdate.version}
                </div>
                <div className="text-[11px] text-emerald-100/90 truncate">
                  {state.availableUpdate.notes ||
                    'Versi PWA terbaru terdeteksi dan siap diterapkan.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void state.applyReload()}
                disabled={state.updating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0D9A3D] hover:bg-[#0b8333] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${state.updating ? 'animate-spin' : ''}`} />
                {state.updating ? 'Memperbarui...' : 'Perbarui Sekarang'}
              </button>
              <button
                type="button"
                onClick={state.dismissUpdate}
                className="p-1 rounded-full text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Tutup pemberitahuan pembaruan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {state.upgradedBanner && !state.availableUpdate && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#EFF9F2] text-[#0F2A1F] px-4 lg:px-6 py-2 border-b border-[#CBEAD5]"
        >
          <div className="max-w-[1460px] mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#0D9A3D] shrink-0" />
              <span className="truncate">{state.upgradedBanner}</span>
            </div>
            <button
              type="button"
              onClick={state.dismissUpgraded}
              className="p-1 rounded-full text-slate-500 hover:text-slate-800 hover:bg-black/5 cursor-pointer shrink-0"
              aria-label="Tutup notifikasi versi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Kompatibilitas mundur jika dipakai standalone */
export function UpdateNotifier() {
  const state = useAppVersionCheck();
  return <VersionUpdateBanner state={state} />;
}
