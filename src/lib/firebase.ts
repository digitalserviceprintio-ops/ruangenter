import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    authenticated: boolean;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    providerIds: string[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const safeCollectionPath = path ? path.split('/')[0] || null : null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      authenticated: Boolean(auth.currentUser),
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      providerIds:
        auth.currentUser?.providerData?.map((provider) => provider.providerId).filter(Boolean) || [],
    },
    operationType,
    path: safeCollectionPath,
  };
  console.error('Firestore Error:', errInfo.operationType, errInfo.path || 'root');
  throw new Error(JSON.stringify(errInfo));
}

export interface DatabaseProbeResult {
  connected: boolean;
  status: 'online' | 'slow' | 'offline' | 'error';
  latencyMs: number;
  checkedAt: string;
  message: string;
}

export async function probeDatabaseHealth(): Promise<DatabaseProbeResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const finish = (
    connected: boolean,
    status: DatabaseProbeResult['status'],
    message: string
  ): DatabaseProbeResult => {
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      connected,
      status,
      latencyMs: Math.max(1, Math.round(ended - started)),
      checkedAt: new Date().toISOString(),
      message,
    };
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return finish(false, 'offline', 'Perangkat sedang offline. Periksa koneksi internet.');
  }

  const isVerifiedUser = Boolean(auth.currentUser && auth.currentUser.emailVerified);

  try {
    const current = auth.currentUser;
    if (current && current.emailVerified) {
      try {
        await getDocFromServer(doc(db, 'settings', current.uid));
      } catch (firstErr) {
        const firstCode =
          firstErr && typeof firstErr === 'object' && 'code' in firstErr
            ? String((firstErr as { code?: unknown }).code)
            : '';
        if (firstCode === 'permission-denied') {
          // Ensure the Firestore JWT token reflects current email_verified status before failing
          const tokenRes = await current.getIdTokenResult(true);
          if (tokenRes.claims.email_verified !== true) {
            return finish(
              true,
              'online',
              'Server database dapat dijangkau (menunggu verifikasi email pada token sesi).'
            );
          }
          await getDocFromServer(doc(db, 'settings', current.uid));
        } else {
          throw firstErr;
        }
      }
    } else {
      await getDocFromServer(doc(db, 'test', 'connection'));
    }
    const elapsed = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started
    );
    return finish(
      true,
      elapsed > 1500 ? 'slow' : 'online',
      elapsed > 1500
        ? `Terhubung ke database cloud, respons agak lambat (${elapsed} ms).`
        : 'Koneksi database cloud aktif dan responsif.'
    );
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

    // Unauthenticated or unverified probe hits default-deny rule; permission-denied proves server round-trip succeeded.
    if (code === 'permission-denied' && !isVerifiedUser) {
      const elapsed = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started
      );
      return finish(
        true,
        elapsed > 1500 ? 'slow' : 'online',
        'Server database dapat dijangkau (menunggu sesi login terverifikasi).'
      );
    }

    if (
      code === 'unavailable' ||
      msg.includes('the client is offline') ||
      msg.includes('network')
    ) {
      return finish(false, 'offline', 'Database tidak dapat dijangkau atau jaringan sedang offline.');
    }

    if (code === 'permission-denied') {
      return finish(
        true,
        'online',
        'Server database dapat dijangkau. Muat ulang sesi jika akses data tertunda.'
      );
    }

    return finish(false, 'error', 'Gagal memverifikasi koneksi ke database cloud.');
  }
}

export async function testConnection(): Promise<boolean> {
  const result = await probeDatabaseHealth();
  if (!result.connected) {
    console.error('Koneksi database bermasalah:', result.message);
  }
  return result.connected;
}
