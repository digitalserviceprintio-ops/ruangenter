import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase.ts';
import { loadAllWorkspaceData, type WorkspaceSnapshot } from '../lib/dataStore.ts';
import {
  useRealtimeUnitSync,
  type RealtimeWorkspaceSyncState,
} from '../hooks/useRealtimeUnitSync.ts';
import { resolveUnitLabels } from '../lib/format.ts';
import type { BusinessUnit, NavRoute, ReceiptData } from '../types.ts';

interface ToastMsg {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

function mapAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau password tidak sesuai.';
    case 'auth/email-already-in-use':
      return 'Email tersebut sudah terdaftar. Silakan masuk atau reset password.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/weak-password':
      return 'Password terlalu lemah. Gunakan minimal 6–8 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Coba beberapa saat lagi.';
    case 'auth/operation-not-allowed':
      return 'Metode Email/Password belum diaktifkan di konsol Firebase. Gunakan tombol Masuk dengan Google atau aktifkan Email/Password terlebih dahulu.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah. Periksa jaringan Anda.';
    default:
      return 'Terjadi kendala saat autentikasi. Silakan coba lagi.';
  }
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  loadingData: boolean;
  dataError: string | null;
  data: WorkspaceSnapshot | null;
  route: NavRoute;
  setRoute: (r: NavRoute) => void;
  refreshData: () => Promise<void>;
  signIn: (rememberMe?: boolean) => Promise<void>;
  signInWithEmail: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<void>;
  checkEmailVerified: () => Promise<boolean>;
  logout: () => Promise<void>;
  toast: (text: string, type?: ToastMsg['type']) => void;
  activeReceipt: ReceiptData | null;
  setActiveReceipt: (r: ReceiptData | null) => void;
  unitLabels: Record<string, string>;
  getUnitLabel: (code: string) => string;
  applyBusinessUnitLocal: (unit: BusinessUnit) => void;
  realtimeSync: RealtimeWorkspaceSyncState;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [, setAuthTick] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [data, setData] = useState<WorkspaceSnapshot | null>(null);
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  const toast = useCallback((text: string, type: ToastMsg['type'] = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setData(null);
        setDataError(null);
      }
    });
    return unsub;
  }, []);

  const refreshData = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const snap = await loadAllWorkspaceData(current.uid, current.email, current.displayName);
      setData(snap);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      let friendly = msg;
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) friendly = parsed.error;
      } catch {
        // leave as-is
      }
      setDataError(friendly);
      toast(friendly, 'error');
    } finally {
      setLoadingData(false);
    }
  }, [toast]);

  useEffect(() => {
    if (authReady && user && user.emailVerified) {
      refreshData();
    }
  }, [authReady, user, refreshData]);

  const signIn = useCallback(
    async (rememberMe = true) => {
      setAuthBusy(true);
      try {
        await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        toast(mapAuthError(err), 'error');
      } finally {
        setAuthBusy(false);
      }
    },
    [toast]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      setAuthBusy(true);
      try {
        await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
        await signInWithEmailAndPassword(auth, email.trim(), password);
        return { ok: true };
      } catch (err) {
        const friendly = mapAuthError(err);
        return { ok: false, error: friendly };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      setAuthBusy(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
          setAuthTick((n) => n + 1);
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // User can resend verification email from the verification screen
        }
        toast('Akun berhasil dibuat. Silakan cek email untuk verifikasi akun Anda.', 'info');
        return { ok: true };
      } catch (err) {
        const friendly = mapAuthError(err);
        return { ok: false, error: friendly };
      } finally {
        setAuthBusy(false);
      }
    },
    [toast]
  );

  const resetPassword = useCallback(async (email: string) => {
    setAuthBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true };
    } catch (err) {
      const friendly = mapAuthError(err);
      return { ok: false, error: friendly };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    setAuthBusy(true);
    try {
      await sendEmailVerification(current);
      toast('Email verifikasi baru telah dikirim. Cek kotak masuk atau folder spam.');
    } catch (err) {
      toast(mapAuthError(err), 'error');
    } finally {
      setAuthBusy(false);
    }
  }, [toast]);

  const checkEmailVerified = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthBusy(true);
    try {
      await current.reload();
      await current.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      setAuthTick((n) => n + 1);
      if (refreshed?.emailVerified) {
        toast('Email terverifikasi! Selamat datang di MPOS Kasir.');
        await refreshData();
        return true;
      }
      toast('Email belum terverifikasi. Klik tautan di kotak masuk Anda lalu coba lagi.', 'info');
      return false;
    } catch (err) {
      toast(mapAuthError(err), 'error');
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [toast, refreshData]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setData(null);
    setRoute('dashboard');
  }, []);

  const unitLabels = useMemo(
    () => resolveUnitLabels(data?.businessUnits),
    [data?.businessUnits]
  );

  const getUnitLabel = useCallback(
    (code: string) => unitLabels[code] || code,
    [unitLabels]
  );

  const applyBusinessUnitLocal = useCallback((updated: BusinessUnit) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        businessUnits: prev.businessUnits.map((u) => (u.id === updated.id ? updated : u)),
      };
    });
  }, []);

  const realtimeSync = useRealtimeUnitSync({
    ownerId: user?.uid,
    enabled: Boolean(authReady && user?.emailVerified && data),
    setData,
  });

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        loadingData,
        dataError,
        data,
        route,
        setRoute,
        refreshData,
        signIn,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerificationEmail,
        checkEmailVerified,
        logout,
        toast,
        activeReceipt,
        setActiveReceipt,
        unitLabels,
        getUnitLabel,
        applyBusinessUnitLocal,
        realtimeSync,
      }}
    >
      {children}
      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`px-4 py-3 rounded-lg text-sm font-medium border shadow-sm transition-opacity ${
              t.type === 'error'
                ? 'bg-red-50 text-red-900 border-red-200'
                : t.type === 'info'
                ? 'bg-white text-slate-900 border-slate-200'
                : 'bg-[#142B46] text-white border-[#142B46]'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider.');
  return ctx;
}
