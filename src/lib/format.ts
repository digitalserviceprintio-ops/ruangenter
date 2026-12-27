export function formatNumber(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  const sign = num < 0 ? '-' : '';
  const absStr = String(Math.abs(num)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr}`;
}

export function formatIDR(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  const prefix = num < 0 ? '-Rp' : 'Rp';
  return `${prefix}${formatNumber(Math.abs(num))}`;
}

export function formatDigitsInput(raw: string | number): string {
  const s = String(raw ?? '');
  const digits = s.replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseDigitsInput(formatted: string): string {
  const digits = String(formatted ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '');
}

export function formatShortIDR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${Math.round(abs / 1_000)}rb`;
  }
  return formatIDR(value);
}

export function formatPct(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '0%';
  return `${value.toFixed(digits).replace('.', ',')}%`;
}

export function getJakartaToday(): string {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(now);
}

export function getJakartaNowISO(): string {
  return new Date().toISOString();
}

export function getPeriodKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function formatDateID(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const m = parseInt(parts[1], 10) - 1;
  return `${parts[2]} ${months[m] || parts[1]} ${parts[0]}`;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${ts}_${rand}`;
}

export function generateDocNumber(prefix: string, dateStr?: string): string {
  const d = (dateStr || getJakartaToday()).replace(/-/g, '').slice(2);
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${d}-${seq}`;
}

export function roundMoney(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function csvCellSafe(value: string | number): string {
  const s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

export function safeImageUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

export const UNIT_LABELS: Record<string, string> = {
  STORE: 'Enter Store',
  CASH: 'Tarik Tunai',
  LEGAL: 'Jasa',
  COSTUME: 'Sewa Baju',
  DIGITAL: 'Konter',
  GENERAL: 'Umum / Bersama',
};

const LEGACY_UNIT_NAMES: Record<string, string> = {
  'Enter Cash': 'Tarik Tunai',
  'Enter Legal': 'Jasa',
  'Enter Costume': 'Sewa Baju',
  'Enter Digital': 'Konter',
};

export function resolveUnitLabels(
  businessUnits?: ReadonlyArray<{ code: string; name: string }>
): Record<string, string> {
  const map: Record<string, string> = { ...UNIT_LABELS };
  if (!businessUnits) return map;
  for (const u of businessUnits) {
    const trimmed = (u.name || '').trim();
    if (!trimmed) continue;
    map[u.code] = LEGACY_UNIT_NAMES[trimmed] || trimmed;
  }
  return map;
}

export const CASH_ACCOUNT_OPTIONS = [
  { code: '1001', name: 'Kas Toko', method: 'TUNAI' as const },
  { code: '1002', name: 'Kas Tarik Tunai', method: 'TUNAI' as const },
  { code: '1003', name: 'Bank / QRIS', method: 'TRANSFER' as const },
];
