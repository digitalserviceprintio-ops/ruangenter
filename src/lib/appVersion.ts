/**
 * Sumber kebenaran tunggal versi aplikasi Ruang Enter.
 * Mulai dari V1.0 — naikkan nilai ini (beserta public/version.json)
 * setiap kali merilis pembaruan agar seluruh perangkat otomatis mendapat notifikasi.
 */
export const APP_VERSION = 'V1.0';

export const APP_VERSION_STORAGE_KEY = 're_app_version_seen';

export interface RemoteVersionInfo {
  version: string;
  releasedAt?: string;
  notes?: string;
}

/** Mengubah label seperti "V1.0", "v1.2", "V2.10" menjadi array angka [major, minor, patch] */
export function parseVersion(raw: string): number[] {
  const cleaned = raw.trim().replace(/^v/i, '');
  return cleaned
    .split('.')
    .map((part) => Number.parseInt(part.replace(/\D/g, ''), 10))
    .map((n) => (Number.isFinite(n) && n >= 0 ? n : 0));
}

/** Mengembalikan true jika `remote` lebih baru daripada `local` */
export function isNewerVersion(remote: string, local: string): boolean {
  const a = parseVersion(remote);
  const b = parseVersion(local);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export function incrementMinorVersion(raw: string): string {
  const parts = parseVersion(raw);
  const major = parts[0] ?? 1;
  const minor = parts[1] ?? 0;
  return `V${major}.${minor + 1}`;
}

export async function fetchRemoteVersion(): Promise<RemoteVersionInfo | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<RemoteVersionInfo>;
    if (!json || typeof json.version !== 'string' || !json.version.trim()) return null;
    return {
      version: json.version.trim().toUpperCase(),
      releasedAt: typeof json.releasedAt === 'string' ? json.releasedAt : undefined,
      notes: typeof json.notes === 'string' ? json.notes : undefined,
    };
  } catch {
    return null;
  }
}
